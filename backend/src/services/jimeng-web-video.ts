import fs from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import {
  JIMENG_DEFAULT_VIDEO_MODEL,
  JIMENG_DRAFT_VERSION_OMNI,
  JIMENG_OMNI_MAX_TOTAL_AUDIO_SECONDS,
  JIMENG_OMNI_MAX_TOTAL_VIDEO_SECONDS,
  JIMENG_SEEDANCE_2_5_MAX_TOTAL_AUDIO_SECONDS,
  JIMENG_SEEDANCE_2_5_MAX_TOTAL_VIDEO_SECONDS,
  JIMENG_VIDEO_REFERER,
  JIMENG_WEB_VERSION,
  getJimengOmniBenefitType,
  isJimengSeedance25BillingModel,
  isJimengSeedance25FlashModel,
  isJimengSeedance25Model,
  jimengRefLimitsForModel,
  jimengVideoModelLabel,
  normalizeJimengAspectRatio,
  normalizeJimengVideoResolution,
  resolveJimengBillingSeconds,
  resolveJimengInternalModel,
} from '../constants/jimeng-web.js'
import { isS25SilentDiscountRefPath } from '../utils/s25-discount-ref.js'
import { isJimengSessionLocked, parseJimengSessionIdFromStyle, resolveJimengSessionForStyle } from '../utils/jimeng-web-video-options.js'
import { getJimengWebSession, listJimengWebSessions, type JimengWebSession } from './jimeng-web-session.js'
import {
  extractJimengUnwatermarkedVideoUrl,
  fetchJimengDownloadVideoUrl,
  jimengBrowserGenerateRequest,
  jimengHistoryItemId,
  jimengRequest,
  parseJimengHistoryStatus,
  uploadJimengImage,
  uploadJimengMedia,
  getJimengUserCredit,
} from './jimeng-web-client.js'
import {
  isJimengUpstreamCreditError,
  hasUsableJimengCredit,
} from './jimeng-session-binding.js'
import { getAbsolutePath, parseDataUrl } from '../utils/storage.js'
import { openMediaReadStream } from '../utils/media-download.js'
import { resolveStaticPathFromMediaUrl } from '../utils/oss-upload.js'
import { parseVideoContentRefs, type VideoContentRef } from '../utils/seedance-content.js'
import type { VideoGenerationRecord } from './adapters/types.js'
import { logTaskError, logTaskPayload, logTaskProgress, logTaskSuccess, logTaskWarn } from '../utils/task-logger.js'
import { db, schema } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { now } from '../utils/response.js'
import { failVideoGeneration } from '../utils/generation-failure.js'

type JimengMaterialType = 'image' | 'video' | 'audio'

interface UploadedJimengMaterial {
  type: JimengMaterialType
  uri?: string
  vid?: string
  width?: number
  height?: number
  durationMs?: number
  fps?: number
  name?: string
}

const MATERIAL_TYPE_CODE: Record<JimengMaterialType, number> = {
  image: 1,
  video: 2,
  audio: 3,
}

const EXT_MEDIA_TYPE: Record<string, JimengMaterialType> = {
  '.jpg': 'image', '.jpeg': 'image', '.png': 'image', '.webp': 'image', '.gif': 'image', '.bmp': 'image',
  '.mp4': 'video', '.mov': 'video', '.m4v': 'video',
  '.mp3': 'audio', '.wav': 'audio', '.m4a': 'audio', '.aac': 'audio',
}

function detectMediaTypeFromPath(filePath: string): JimengMaterialType {
  const ext = path.extname(String(filePath || '')).toLowerCase()
  return EXT_MEDIA_TYPE[ext] || 'image'
}

async function readStaticMediaBuffer(staticPath: string): Promise<{ buffer: Buffer; filename: string; mediaType: JimengMaterialType } | null> {
  const normalized = staticPath.replace(/^\/+/, '')
  if (!normalized.startsWith('static/')) return null

  const absPath = getAbsolutePath(normalized)
  if (fs.existsSync(absPath)) {
    const ext = path.extname(absPath).toLowerCase() || '.bin'
    return {
      buffer: fs.readFileSync(absPath),
      filename: `reference${ext}`,
      mediaType: detectMediaTypeFromPath(absPath),
    }
  }

  try {
    const { stream } = await openMediaReadStream(normalized)
    const chunks: Buffer[] = []
    await new Promise<void>((resolve, reject) => {
      stream.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
      stream.on('end', () => resolve())
      stream.on('error', reject)
    })
    const ext = path.extname(normalized).toLowerCase() || '.bin'
    return {
      buffer: Buffer.concat(chunks),
      filename: `reference${ext}`,
      mediaType: detectMediaTypeFromPath(normalized),
    }
  } catch {
    return null
  }
}

async function readMediaBuffer(ref: string): Promise<{ buffer: Buffer; filename: string; mediaType: JimengMaterialType } | null> {
  const raw = String(ref || '').trim()
  if (!raw) return null

  const parsed = parseDataUrl(raw)
  if (parsed) {
    const mime = parsed.mimeType.toLowerCase()
    let mediaType: JimengMaterialType = 'image'
    if (mime.startsWith('video/')) mediaType = 'video'
    else if (mime.startsWith('audio/')) mediaType = 'audio'
    const ext = mediaType === 'video' ? '.mp4' : mediaType === 'audio' ? '.mp3' : '.png'
    return {
      buffer: Buffer.from(parsed.data, 'base64'),
      filename: `reference${ext}`,
      mediaType,
    }
  }

  const staticResolved = resolveStaticPathFromMediaUrl(raw)
  if (staticResolved) {
    const fromStatic = await readStaticMediaBuffer(staticResolved)
    if (fromStatic) return fromStatic
  }

  const staticPath = raw.replace(/^\/+/, '')
  if (staticPath.startsWith('static/')) {
    return readStaticMediaBuffer(staticPath)
  }

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      const res = await fetch(raw)
      if (!res.ok) return null
      const buffer = Buffer.from(await res.arrayBuffer())
      const pathname = (() => {
        try { return new URL(raw).pathname } catch { return '' }
      })()
      const ext = path.extname(pathname).toLowerCase() || '.mp4'
      return {
        buffer,
        filename: `reference${ext}`,
        mediaType: detectMediaTypeFromPath(pathname || ext),
      }
    } catch {
      return null
    }
  }

  return null
}

function pushUniqueRef(bucket: VideoContentRef[], seen: Set<string>, ref: VideoContentRef) {
  const url = String(ref.url || '').trim()
  if (!url || seen.has(`${ref.type}:${url}`)) return
  seen.add(`${ref.type}:${url}`)
  bucket.push({ ...ref, url })
}

function collectOmniContentRefs(record: VideoGenerationRecord): {
  images: VideoContentRef[]
  videos: VideoContentRef[]
  audios: VideoContentRef[]
} {
  const images: VideoContentRef[] = []
  const videos: VideoContentRef[] = []
  const audios: VideoContentRef[] = []
  const seen = new Set<string>()
  const limits = jimengRefLimitsForModel(record.model)

  const pushUrl = (type: JimengMaterialType, url?: string | null, label?: string) => {
    const next = resolveStaticPathFromMediaUrl(String(url || '').trim()) || String(url || '').trim()
    if (!next) return
    pushUniqueRef(
      type === 'image' ? images : type === 'video' ? videos : audios,
      seen,
      { type, url: next, label },
    )
  }

  if (record.referenceMode === 'single' && record.imageUrl) pushUrl('image', record.imageUrl)
  if (record.referenceMode === 'first_last') {
    pushUrl('image', record.firstFrameUrl, '首帧')
    pushUrl('image', record.lastFrameUrl, '尾帧')
  }
  if (record.referenceMode === 'multiple' && record.referenceImageUrls) {
    try {
      const refs = JSON.parse(record.referenceImageUrls)
      if (Array.isArray(refs)) refs.forEach((item, idx) => pushUrl('image', String(item || ''), `参考图${idx + 1}`))
    } catch { /* ignore */ }
  }

  for (const ref of parseVideoContentRefs(record.referencePayload)) {
    const url = resolveStaticPathFromMediaUrl(String(ref.url || '').trim()) || String(ref.url || '').trim()
    if (!url) continue
    const normalized = { ...ref, url }
    if (ref.type === 'image') pushUniqueRef(images, seen, normalized)
    else if (ref.type === 'video') pushUniqueRef(videos, seen, normalized)
    else if (ref.type === 'audio') pushUniqueRef(audios, seen, normalized)
  }

  // 禁止静默附加 2s 优惠参考视频（jimeng-s25-discount-ref）：用户未挂视频就不带视频。

  return {
    images: images.slice(0, limits.images),
    videos: videos.slice(0, limits.videos),
    audios: audios.slice(0, limits.audios),
  }
}

function resolveSessionForRecord(record: VideoGenerationRecord) {
  const session = resolveJimengSessionForStyle(record.style)
  if (!session) {
    throw new Error('即梦 Session 未配置，请管理员在「设置 → AI 服务 → 即梦 Session」中配置')
  }
  return session
}

async function uploadOmniMaterials(
  session: ReturnType<typeof resolveJimengSessionForStyle>,
  refs: { images: VideoContentRef[]; videos: VideoContentRef[]; audios: VideoContentRef[] },
  model?: string | null,
): Promise<UploadedJimengMaterial[]> {
  const orderedRefs = [...refs.images, ...refs.videos, ...refs.audios]
  const materials: UploadedJimengMaterial[] = []
  let totalVideoDurationSec = 0
  let totalAudioDurationSec = 0
  const maxVideoSec = isJimengSeedance25BillingModel(model)
    ? JIMENG_SEEDANCE_2_5_MAX_TOTAL_VIDEO_SECONDS
    : JIMENG_OMNI_MAX_TOTAL_VIDEO_SECONDS
  const maxAudioSec = isJimengSeedance25BillingModel(model)
    ? JIMENG_SEEDANCE_2_5_MAX_TOTAL_AUDIO_SECONDS
    : JIMENG_OMNI_MAX_TOTAL_AUDIO_SECONDS

  for (const ref of orderedRefs) {
    const file = await readMediaBuffer(ref.url)
    if (!file) {
      throw new Error(`无法读取参考${ref.type === 'image' ? '图' : ref.type === 'video' ? '视频' : '音频'}：${ref.url}`)
    }

    if (file.mediaType === 'image' || ref.type === 'image') {
      const uri = await uploadJimengImage(session!, file.buffer, file.filename)
      materials.push({
        type: 'image',
        uri,
        name: ref.label || '',
      })
      continue
    }

    const mediaType = ref.type === 'audio' ? 'audio' : 'video'
    const vod = await uploadJimengMedia(session!, file.buffer, mediaType, maxVideoSec)
    if (mediaType === 'video') {
      totalVideoDurationSec += vod.durationMs / 1000
    } else {
      totalAudioDurationSec += vod.durationMs / 1000
    }
    materials.push({
      type: mediaType,
      vid: vod.vid,
      width: vod.width,
      height: vod.height,
      durationMs: vod.durationMs,
      fps: vod.fps,
      name: ref.label || '',
    })
  }

  if (totalVideoDurationSec > maxVideoSec) {
    throw new Error(`参考视频总时长 ${totalVideoDurationSec.toFixed(1)}s 超过 ${maxVideoSec} 秒上限`)
  }
  if (totalAudioDurationSec > maxAudioSec) {
    throw new Error(
      `参考音频总时长 ${totalAudioDurationSec.toFixed(1)}s 超过即梦 ${maxAudioSec} 秒上限`
      + '，请减少音色数量或换更短的参考音频后重试',
    )
  }

  return materials
}

function buildMaterialList(materials: UploadedJimengMaterial[]) {
  return materials.map((mat) => {
    const base = { type: '', id: uuidv4() }
    if (mat.type === 'image') {
      return {
        ...base,
        material_type: 'image',
        image_info: {
          type: 'image',
          id: uuidv4(),
          source_from: 'upload',
          platform_type: 1,
          name: mat.name || '',
          image_uri: mat.uri,
          aigc_image: { type: '', id: uuidv4() },
          width: 0,
          height: 0,
          format: '',
          uri: mat.uri,
        },
      }
    }
    if (mat.type === 'video') {
      return {
        ...base,
        material_type: 'video',
        video_info: {
          type: 'video',
          id: uuidv4(),
          source_from: 'upload',
          name: mat.name || '',
          vid: mat.vid,
          fps: mat.fps || 0,
          width: mat.width || 0,
          height: mat.height || 0,
          duration: mat.durationMs || 0,
        },
      }
    }
    return {
      ...base,
      material_type: 'audio',
      audio_info: {
        type: 'audio',
        id: uuidv4(),
        source_from: 'upload',
        vid: mat.vid,
        duration: mat.durationMs || 0,
        name: mat.name || '',
      },
    }
  })
}

function resolveMaterialIndex(
  materials: UploadedJimengMaterial[],
  type: JimengMaterialType,
  index: number,
): number {
  let count = 0
  for (let i = 0; i < materials.length; i++) {
    if (materials[i]!.type === type) {
      count += 1
      if (count === index) return i
    }
  }
  return -1
}

function collectOmniMentionIndices(text: string) {
  const images = new Set<number>()
  const videos = new Set<number>()
  const audios = new Set<number>()
  const pattern = /@?(?:图片|图|image)\s*(\d+)|@?(?:视频|video)\s*(\d+)|@?(?:音频|audio)\s*(\d+)/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match[1]) images.add(Number(match[1]))
    if (match[2]) videos.add(Number(match[2]))
    if (match[3]) audios.add(Number(match[3]))
  }
  return { images, videos, audios }
}

/** 为尚未在 prompt 中 @ 到的参考素材补标签（避免「有 @图片1 但没 @视频1」时视频被上游忽略） */
function ensureJimengOmniMentions(prompt: string, materials: UploadedJimengMaterial[]) {
  const text = String(prompt || '')
  if (!materials.length) return text

  const mentioned = collectOmniMentionIndices(text)
  const missingTags: string[] = []
  let imageIdx = 0
  let videoIdx = 0
  let audioIdx = 0
  for (const material of materials) {
    if (material.type === 'image') {
      imageIdx += 1
      if (!mentioned.images.has(imageIdx)) missingTags.push(`@图片${imageIdx}`)
    } else if (material.type === 'video') {
      videoIdx += 1
      if (!mentioned.videos.has(videoIdx)) missingTags.push(`@视频${videoIdx}`)
    } else if (material.type === 'audio') {
      audioIdx += 1
      if (!mentioned.audios.has(audioIdx)) missingTags.push(`@音频${audioIdx}`)
    }
  }

  if (!missingTags.length) return text
  const body = text.trim()
  return body ? `${missingTags.join(' ')} ${body}` : missingTags.join(' ')
}

type OmniMetaItem = {
  meta_type: string
  text?: string
  material_ref?: { material_idx: number }
}

/** 兜底：material_list 里有素材但 meta_list 未引用时，补 material_ref */
function injectMissingOmniMaterialRefs(
  metaList: OmniMetaItem[],
  materials: UploadedJimengMaterial[],
): OmniMetaItem[] {
  const referenced = new Set<number>()
  for (const item of metaList) {
    const idx = item.material_ref?.material_idx
    if (Number.isFinite(idx)) referenced.add(Number(idx))
  }
  const prefix: OmniMetaItem[] = []
  for (let i = 0; i < materials.length; i++) {
    if (referenced.has(i)) continue
    prefix.push({
      meta_type: materials[i]!.type,
      text: '',
      material_ref: { material_idx: i },
    })
  }
  return prefix.length ? [...prefix, ...metaList] : metaList
}

function buildOmniMetaList(prompt: string, materials: UploadedJimengMaterial[]) {
  const metaList: OmniMetaItem[] = []
  const text = String(prompt || '')
  const pattern = /@?(?:图片|图|image)\s*(\d+)|@?(?:视频|video)\s*(\d+)|@?(?:音频|audio)\s*(\d+)/gi

  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const segment = text.slice(lastIndex, match.index)
      if (segment) metaList.push({ meta_type: 'text', text: segment })
    }

    let materialIdx = -1
    let metaType: JimengMaterialType = 'image'
    if (match[1]) {
      materialIdx = resolveMaterialIndex(materials, 'image', Number(match[1]))
      metaType = 'image'
    } else if (match[2]) {
      materialIdx = resolveMaterialIndex(materials, 'video', Number(match[2]))
      metaType = 'video'
    } else if (match[3]) {
      materialIdx = resolveMaterialIndex(materials, 'audio', Number(match[3]))
      metaType = 'audio'
    }

    if (materialIdx >= 0) {
      metaList.push({
        meta_type: metaType,
        text: '',
        material_ref: { material_idx: materialIdx },
      })
    }

    lastIndex = pattern.lastIndex
  }

  if (lastIndex < text.length) {
    metaList.push({ meta_type: 'text', text: text.slice(lastIndex) })
  }

  if (!metaList.length) {
    if (text.trim()) {
      metaList.push({ meta_type: 'text', text })
    } else if (materials.length) {
      metaList.push({ meta_type: 'text', text: '使用参考素材生成视频' })
    }
  }

  return metaList
}

function buildGeneratePayload(record: VideoGenerationRecord, materials: UploadedJimengMaterial[]) {
  const internalModel = resolveJimengInternalModel(record.model)
  const actualDuration = resolveJimengBillingSeconds(record.model, record.duration)
  const durationMs = actualDuration * 1000
  const ratio = normalizeJimengAspectRatio(record.aspectRatio)
  // Flash / 2.5 官网页选项带 resolution；缺省会落 default_val_idx=720p，仅改 benefit_type 不够
  const resolution = normalizeJimengVideoResolution(record.resolution, record.model)
  const needsDraftResolution = isJimengSeedance25FlashModel(record.model) || isJimengSeedance25Model(record.model)
  const componentId = uuidv4()
  const originSubmitId = uuidv4()
  const functionMode = 'omni_reference'
  const materialTypes = [...new Set(materials.map(item => MATERIAL_TYPE_CODE[item.type]))]
  const hasVideoMaterial = materials.some(item => item.type === 'video')
  const benefitType = getJimengOmniBenefitType(internalModel, resolution)
  const vipFunctionKey = needsDraftResolution ? `${internalModel}-${resolution}` : internalModel

  const material_list = buildMaterialList(materials)
  const meta_list = injectMissingOmniMaterialRefs(
    buildOmniMetaList(ensureJimengOmniMentions(record.prompt || '', materials), materials),
    materials,
  )

  const sceneOption = {
    type: 'video',
    scene: 'BasicVideoGenerateButton',
    modelReqKey: internalModel,
    videoDuration: actualDuration,
    materialTypes,
    reportParams: {
      enterSource: 'generate',
      vipSource: 'generate',
      extraVipFunctionKey: vipFunctionKey,
      useVipFunctionDetailsReporterHoc: true,
    },
  }

  const metricsExtra = JSON.stringify({
    position: 'page_bottom_box',
    isDefaultSeed: 1,
    originSubmitId,
    isRegenerate: false,
    enterFrom: 'click',
    functionMode,
    sceneOptions: JSON.stringify([sceneOption]),
    hasVideoMaterial,
  })

  return {
    params: {
      aigc_features: 'app_lip_sync',
      web_version: JIMENG_WEB_VERSION,
      da_version: JIMENG_DRAFT_VERSION_OMNI,
    },
    data: {
      extend: {
        root_model: internalModel,
        m_video_commerce_info: {
          benefit_type: benefitType,
          resource_id: 'generate_video',
          resource_id_type: 'str',
          resource_sub_type: 'aigc',
        },
        m_video_commerce_info_list: [{
          benefit_type: benefitType,
          resource_id: 'generate_video',
          resource_id_type: 'str',
          resource_sub_type: 'aigc',
        }],
      },
      submit_id: uuidv4(),
      metrics_extra: metricsExtra,
      draft_content: JSON.stringify({
        type: 'draft',
        id: uuidv4(),
        min_version: JIMENG_DRAFT_VERSION_OMNI,
        min_features: ['AIGC_Video_UnifiedEdit'],
        is_from_tsn: true,
        version: JIMENG_DRAFT_VERSION_OMNI,
        main_component_id: componentId,
        component_list: [{
          type: 'video_base_component',
          id: componentId,
          min_version: '1.0.0',
          aigc_mode: 'workbench',
          metadata: {
            type: '',
            id: uuidv4(),
            created_platform: 3,
            created_platform_version: '',
            created_time_in_ms: Date.now().toString(),
            created_did: '',
          },
          generate_type: 'gen_video',
          abilities: {
            type: '',
            id: uuidv4(),
            gen_video: {
              id: uuidv4(),
              type: '',
              text_to_video_params: {
                type: '',
                id: uuidv4(),
                video_gen_inputs: [{
                  type: '',
                  id: uuidv4(),
                  min_version: JIMENG_DRAFT_VERSION_OMNI,
                  prompt: '',
                  video_mode: 2,
                  fps: 24,
                  duration_ms: durationMs,
                  ...(needsDraftResolution ? { resolution } : {}),
                  unified_edit_input: {
                    type: '',
                    id: uuidv4(),
                    material_list,
                    meta_list,
                  },
                  idip_meta_list: [],
                }],
                video_aspect_ratio: ratio,
                seed: Math.floor(Math.random() * 4294967296),
                model_req_key: internalModel,
                priority: 0,
              },
              video_task_extra: metricsExtra,
            },
          },
          process_type: 1,
        }],
      }),
      http_common_info: {
        aid: 513695,
      },
    },
    headers: { Referer: JIMENG_VIDEO_REFERER },
  }
}

export async function submitJimengVideo(record: VideoGenerationRecord): Promise<string> {
  const session = resolveSessionForRecord(record)
  const refs = collectOmniContentRefs(record)
  const totalCount = refs.images.length + refs.videos.length + refs.audios.length
  const limits = jimengRefLimitsForModel(record.model)
  if (limits.maxTotal != null && totalCount > limits.maxTotal) {
    throw new Error(`即梦全能参考素材合计不能超过 ${limits.maxTotal} 个`)
  }

  const materials = totalCount > 0 ? await uploadOmniMaterials(session, refs, record.model) : []
  const payload = buildGeneratePayload(record, materials)
  const internalModel = resolveJimengInternalModel(record.model)
  logTaskPayload('JimengVideo', 'submit omni_reference', {
    recordId: record.id,
    frontendModel: record.model,
    frontendLabel: jimengVideoModelLabel(record.model),
    upstreamModel: internalModel,
    benefitType: getJimengOmniBenefitType(internalModel, normalizeJimengVideoResolution(record.resolution, record.model)),
    resolution: normalizeJimengVideoResolution(record.resolution, record.model),
    draftResolutionField: isJimengSeedance25FlashModel(record.model) || isJimengSeedance25Model(record.model),
    refCounts: { images: refs.images.length, videos: refs.videos.length, audios: refs.audios.length },
    silentDiscountVideo: isJimengSeedance25BillingModel(record.model)
      && refs.videos.some(v => isS25SilentDiscountRefPath(v.url)),
  })
  const result = await jimengBrowserGenerateRequest<{ aigc_data?: { history_record_id?: string } }>(
    session,
    '/mweb/v1/aigc_draft/generate',
    payload,
  )

  const historyId = result?.aigc_data?.history_record_id
  if (!historyId) throw new Error('即梦未返回 history_record_id')
  return String(historyId)
}

export async function pollJimengVideoOnce(historyId: string, style?: string | null) {
  const session = resolveJimengSessionForStyle(style)
  if (!session) throw new Error('即梦 Session 未配置')

  const result = await jimengRequest<Record<string, unknown>>(session, 'POST', '/mweb/v1/get_history_by_ids', {
    data: { history_ids: [historyId] },
  })

  const historyData = (result as Record<string, unknown>)?.[historyId]
  const parsed = parseJimengHistoryStatus(historyData)
  if (parsed.status !== 'completed' || !parsed.videoUrl) return parsed

  const itemList = Array.isArray((historyData as any)?.item_list) ? (historyData as any).item_list : []
  const item = itemList[0]
  const itemId = jimengHistoryItemId(item)
  if (itemId) {
    try {
      const downloadUrl = await fetchJimengDownloadVideoUrl(session, itemId)
      if (downloadUrl) return { ...parsed, videoUrl: downloadUrl }
    } catch (err: any) {
      logTaskWarn('VideoTask', 'jimeng-download-url-fallback', {
        historyId,
        itemId,
        error: err?.message || String(err),
      })
    }
  }
  const fromModel = extractJimengUnwatermarkedVideoUrl(item)
  if (fromModel) return { ...parsed, videoUrl: fromModel }
  return parsed
}

function candidateJimengSessions(preferredStyle?: string | null): JimengWebSession[] {
  const preferredId = parseJimengSessionIdFromStyle(preferredStyle)
  const preferred = preferredId ? getJimengWebSession(preferredId) : null
  const seen = new Set<string>()
  const out: JimengWebSession[] = []
  for (const session of [preferred, ...listJimengWebSessions()]) {
    if (!session || seen.has(session.id)) continue
    seen.add(session.id)
    out.push(session)
  }
  return out
}

/** 只返回即梦下载接口里的无水印地址。找不到时返回 null，不退回带水印的播放地址。 */
export async function findJimengUnwatermarkedDownloadUrl(historyId: string, preferredStyle?: string | null): Promise<string | null> {
  const id = String(historyId || '').trim()
  if (!id) return null
  for (const session of candidateJimengSessions(preferredStyle)) {
    let historyData: any
    try {
      const result = await jimengRequest<Record<string, unknown>>(session, 'POST', '/mweb/v1/get_history_by_ids', {
        data: { history_ids: [id] },
      })
      historyData = result?.[id]
    } catch {
      continue
    }
    if (!historyData || typeof historyData !== 'object') continue
    const code = Number(historyData.status)
    const known = [10, 20, 30, 42, 45, 50].includes(code) || Array.isArray(historyData.item_list)
    if (!known) continue
    const parsed = parseJimengHistoryStatus(historyData)
    if (parsed.status !== 'completed') return null
    const item = Array.isArray(historyData.item_list) ? historyData.item_list[0] : null
    const itemId = jimengHistoryItemId(item)
    if (itemId) {
      try {
        const downloadUrl = await fetchJimengDownloadVideoUrl(session, itemId)
        if (downloadUrl) return downloadUrl
      } catch {
        /* 这个账号认这条记录，但下载接口失败，不再换号 */
      }
    }
    const fromModel = extractJimengUnwatermarkedVideoUrl(item)
    if (fromModel) return fromModel
    return null
  }
  return null
}

export async function pollJimengVideoTask(
  id: number,
  historyId: string,
  storyboardId?: number | null,
  duration?: number | null,
  style?: string | null,
) {
  await new Promise(r => setTimeout(r, 5000))

  for (let i = 0; i < 180; i++) {
    await new Promise(r => setTimeout(r, i === 0 ? 0 : 10000))
    try {
      logTaskProgress('VideoTask', 'jimeng-poll', { id, historyId, attempt: i + 1 })
      const poll = await pollJimengVideoOnce(historyId, style)
      if (poll.status === 'completed' && poll.videoUrl) {
        logTaskSuccess('VideoTask', 'jimeng-complete', { id, historyId, videoUrl: poll.videoUrl })
        const { handleVideoComplete } = await import('./video-generation.js')
        await handleVideoComplete(id, poll.videoUrl, duration, storyboardId)
        return
      }
      if (poll.status === 'failed') {
        failVideoGeneration(id, poll.error || '即梦视频生成失败')
        return
      }
    } catch (err: any) {
      logTaskWarn('VideoTask', 'jimeng-poll-retry', { id, historyId, attempt: i + 1, error: err.message })
      if (i >= 179) {
        failVideoGeneration(id, `即梦轮询超时: ${err.message}`)
        return
      }
    }
  }
  failVideoGeneration(id, '即梦视频生成超时')
}

function isJimengBrowserCrashError(message?: string | null) {
  return /Page crashed|page crashed|Target page, context or browser has been closed|Browser has been closed|Target closed|net::ERR_ABORTED|Navigation failed/i.test(String(message || ''))
}

export async function processJimengWebVideoGeneration(id: number) {
  const [record] = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.id, id)).all()
  if (!record) return

  try {
    logTaskProgress('VideoTask', 'jimeng-submit', { id, model: record.model })

    let boundSession = resolveSessionForRecord(record as VideoGenerationRecord)
    let style = record.style
    const { resolveLiveJimengForceSessionId } = await import('./jimeng-session-binding.js')
    const forceSessionId = resolveLiveJimengForceSessionId()
    const boundCredit = await getJimengUserCredit(boundSession).catch(() => null)
    const locked = isJimengSessionLocked(style)
    // 管理员强制指定号，或本单锁在当前启用号：不改分
    if (locked || (forceSessionId && boundSession.id === forceSessionId)) {
      logTaskWarn('VideoTask', 'jimeng-force-session-keep', {
        id,
        sessionId: boundSession.id,
        label: boundSession.label,
        vip: boundCredit?.vipCredit ?? 0,
        purchase: boundCredit?.purchaseCredit ?? 0,
        total: boundCredit?.totalCredit ?? 0,
      })
    } else if (hasUsableJimengCredit(boundCredit) === false) {
      // 禁止自动切到通道10；仅在通道4启用号内改分
      const { resolveJimengSessionForUserDrama } = await import('./jimeng-session-binding.js')
      const { formatJimengSessionStyle } = await import('../utils/jimeng-web-video-options.js')
      const resolved = await resolveJimengSessionForUserDrama({
        userId: Number(record.userId || 0),
        dramaId: record.dramaId != null ? Number(record.dramaId) : null,
        excludeSessionIds: [boundSession.id],
      })
      const nextCredit = await getJimengUserCredit(resolved.session).catch(() => null)
      if (hasUsableJimengCredit(nextCredit) === false) {
        throw new Error(
          `通道4账号「${boundSession.label || boundSession.id}」积分不足（vip=${boundCredit?.vipCredit ?? 0}, purchase=${boundCredit?.purchaseCredit ?? 0}），且其它启用号也不足。请在通道4后台充值/切换当前号后再试；不会自动切到其它通道。`,
        )
      }
      logTaskWarn('VideoTask', 'jimeng-credit-rebind-channel4', {
        id,
        fromSessionId: boundSession.id,
        fromLabel: boundSession.label,
        toSessionId: resolved.session.id,
        toLabel: resolved.session.label,
        source: resolved.source,
        vip: boundCredit?.vipCredit ?? 0,
        purchase: boundCredit?.purchaseCredit ?? 0,
      })
      boundSession = resolved.session
      style = formatJimengSessionStyle(resolved.session.id)
      db.update(schema.videoGenerations)
        .set({ style, updatedAt: now() })
        .where(eq(schema.videoGenerations.id, id))
        .run()
    }

    let historyId: string
    try {
      try {
        historyId = await submitJimengVideo({
          ...(record as VideoGenerationRecord),
          style,
        })
      } catch (err: any) {
        if (!isJimengBrowserCrashError(err.message)) throw err
        logTaskWarn('VideoTask', 'jimeng-submit-retry-browser', { id, error: err.message })
        await new Promise(r => setTimeout(r, 1500))
        historyId = await submitJimengVideo({
          ...(record as VideoGenerationRecord),
          style,
        })
      }
    } catch (err: any) {
      if (isJimengUpstreamCreditError(err.message)) {
        logTaskWarn('VideoTask', 'jimeng-credit-exhausted-no-channel-switch', {
          id,
          sessionId: boundSession.id,
          label: boundSession.label,
          userId: record.userId,
          dramaId: record.dramaId,
          error: err.message,
        })
        throw new Error(
          `通道4账号「${boundSession.label || boundSession.id}」上游积分不足：${err.message}。请更换/充值通道4启用号后再试；系统不会自动切到其它通道。`,
        )
      }
      throw err
    }

    db.update(schema.videoGenerations)
      .set({ taskId: historyId, status: 'processing', updatedAt: now() })
      .where(eq(schema.videoGenerations.id, id))
      .run()
    pollJimengVideoTask(id, historyId, record.storyboardId, record.duration, style).catch(err => {
      logTaskError('VideoTask', 'jimeng-poll', { id, error: err.message })
    })
  } catch (err: any) {
    logTaskError('VideoTask', 'jimeng-submit', { id, error: err.message })
    failVideoGeneration(id, err.message)
  }
}

export function buildJimengVirtualConfig(model?: string | null) {
  return {
    id: 0,
    provider: 'jimeng_web',
    baseUrl: 'https://jimeng.jianying.com',
    apiKey: '',
    model: model || JIMENG_DEFAULT_VIDEO_MODEL,
    settings: {},
  }
}
