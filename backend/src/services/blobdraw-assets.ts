import fs from 'fs'
import path from 'path'
import { createHash } from 'crypto'
import { getAbsolutePath } from '../utils/storage.js'
import { openMediaReadStream } from '../utils/media-download.js'
import { resolveStaticPathFromMediaUrl } from '../utils/oss-upload.js'
import { joinProviderUrl } from './adapters/url.js'
import {
  BLOBDRAW_ASSETS_PATH,
  BLOBDRAW_DEFAULT_BASE_URL,
  type BlobdrawVideoModel,
  blobdrawRefLimits,
  blobdrawVideoModes,
  normalizeBlobdrawVideoModel,
} from '../constants/blobdraw.js'
import type { AIConfig, VideoGenerationRecord } from './adapters/types.js'
import { parseVideoContentRefs, type VideoContentRef } from '../utils/seedance-content.js'

export interface BlobdrawPreparedAssets {
  image_asset_ids: number[]
  video_asset_ids: number[]
  audio_asset_ids: number[]
  mode: string
}

const preparedByGenerationId = new Map<number, BlobdrawPreparedAssets>()
const assetIdByDigest = new Map<string, number>()

type MediaKind = 'image' | 'video' | 'audio'

function mimeFromExt(ext: string, kind: MediaKind): string {
  const e = ext.toLowerCase()
  if (e === '.png') return 'image/png'
  if (e === '.webp') return 'image/webp'
  if (e === '.jpg' || e === '.jpeg') return 'image/jpeg'
  if (e === '.mp4') return 'video/mp4'
  if (e === '.webm') return 'video/webm'
  if (e === '.mov') return 'video/quicktime'
  if (e === '.mp3') return 'audio/mpeg'
  if (e === '.wav') return 'audio/wav'
  if (e === '.ogg') return 'audio/ogg'
  if (kind === 'video') return 'video/mp4'
  if (kind === 'audio') return 'audio/mpeg'
  return 'image/png'
}

function kindFromPath(filePath: string, fallback: MediaKind): MediaKind {
  const ext = path.extname(filePath).toLowerCase()
  if (['.mp4', '.webm', '.mov', '.m4v'].includes(ext)) return 'video'
  if (['.mp3', '.wav', '.ogg', '.m4a', '.aac'].includes(ext)) return 'audio'
  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) return 'image'
  return fallback
}

async function readMediaBuffer(ref: string, fallback: MediaKind): Promise<{ buffer: Buffer; filename: string; kind: MediaKind } | null> {
  const raw = String(ref || '').trim()
  if (!raw) return null

  if (raw.startsWith('data:')) {
    const match = raw.match(/^data:([^;]+);base64,(.+)$/i)
    if (!match) return null
    const mime = match[1].toLowerCase()
    let kind: MediaKind = fallback
    if (mime.startsWith('video/')) kind = 'video'
    else if (mime.startsWith('audio/')) kind = 'audio'
    else kind = 'image'
    const ext = kind === 'video' ? '.mp4' : kind === 'audio' ? '.mp3' : '.png'
    return { buffer: Buffer.from(match[2], 'base64'), filename: `reference${ext}`, kind }
  }

  const staticResolved = resolveStaticPathFromMediaUrl(raw) || (raw.replace(/^\/+/, '').startsWith('static/') ? raw.replace(/^\/+/, '') : '')
  if (staticResolved.startsWith('static/')) {
    const absPath = getAbsolutePath(staticResolved)
    if (fs.existsSync(absPath)) {
      const ext = path.extname(absPath).toLowerCase() || '.bin'
      return {
        buffer: fs.readFileSync(absPath),
        filename: `reference${ext}`,
        kind: kindFromPath(absPath, fallback),
      }
    }
    try {
      const { stream } = await openMediaReadStream(staticResolved)
      const chunks: Buffer[] = []
      await new Promise<void>((resolve, reject) => {
        stream.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
        stream.on('end', () => resolve())
        stream.on('error', reject)
      })
      const ext = path.extname(staticResolved).toLowerCase() || '.bin'
      return {
        buffer: Buffer.concat(chunks),
        filename: `reference${ext}`,
        kind: kindFromPath(staticResolved, fallback),
      }
    } catch {
      return null
    }
  }

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      const res = await fetch(raw)
      if (!res.ok) return null
      const buffer = Buffer.from(await res.arrayBuffer())
      let ext = '.bin'
      try {
        const pathname = new URL(raw).pathname
        ext = path.extname(pathname).toLowerCase() || ext
      } catch { /* ignore */ }
      return { buffer, filename: `reference${ext}`, kind: kindFromPath(ext, fallback) }
    } catch {
      return null
    }
  }

  return null
}

function authHeaders(apiKey: string): Record<string, string> {
  return {
    Accept: 'application/json',
    'X-API-Key': apiKey,
  }
}

function resolveBaseUrl(config: AIConfig) {
  return String(config.baseUrl || BLOBDRAW_DEFAULT_BASE_URL).trim().replace(/\/+$/, '')
}

async function uploadAsset(config: AIConfig, file: { buffer: Buffer; filename: string; kind: MediaKind }): Promise<number> {
  const digest = createHash('sha256').update(file.buffer).digest('hex')
  const cached = assetIdByDigest.get(digest)
  if (cached) return cached

  const form = new FormData()
  const mime = mimeFromExt(path.extname(file.filename), file.kind)
  form.append('file', new Blob([new Uint8Array(file.buffer)], { type: mime }), file.filename)

  const url = joinProviderUrl(resolveBaseUrl(config), '', BLOBDRAW_ASSETS_PATH)
  const resp = await fetch(url, {
    method: 'POST',
    headers: authHeaders(String(config.apiKey || '')),
    body: form,
    signal: AbortSignal.timeout(180_000),
  })
  const text = await resp.text()
  let json: any = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  if (!resp.ok || (json?.code != null && Number(json.code) !== 0)) {
    throw new Error(String(json?.message || json?.error || text || `上传参考素材失败 (${resp.status})`))
  }
  const id = Number(json?.data?.id ?? json?.id)
  if (!Number.isFinite(id) || id <= 0) {
    throw new Error('上游未返回素材 ID')
  }
  assetIdByDigest.set(digest, id)
  return id
}

function collectRefs(record: VideoGenerationRecord): VideoContentRef[] {
  const fromPayload = parseVideoContentRefs(record.referencePayload)
  if (fromPayload.length) return fromPayload

  const out: VideoContentRef[] = []
  const first = String(record.firstFrameUrl || '').trim()
  const last = String(record.lastFrameUrl || '').trim()
  const image = String(record.imageUrl || '').trim()
  if (first) out.push({ type: 'image', url: first, role: 'first_frame' })
  if (last) out.push({ type: 'image', url: last, role: 'last_frame' })
  if (image && image !== first && image !== last) out.push({ type: 'image', url: image, role: 'reference_image' })
  if (record.referenceImageUrls) {
    try {
      const parsed = JSON.parse(record.referenceImageUrls)
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const url = String(item || '').trim()
          if (url) out.push({ type: 'image', url, role: 'reference_image' })
        }
      }
    } catch { /* ignore */ }
  }
  return out
}

function pickMode(refs: VideoContentRef[], model?: BlobdrawVideoModel | string | null): string {
  const allowed = blobdrawVideoModes(model)
  const images = refs.filter(r => r.type === 'image')
  const hasFirst = images.some(r => r.role === 'first_frame')
  const hasLast = images.some(r => r.role === 'last_frame')
  if (hasFirst && hasLast && allowed.includes('首尾帧')) return '首尾帧'
  if (hasFirst && !hasLast && allowed.includes('首帧')) return '首帧'
  if (!hasFirst && hasLast && allowed.includes('尾帧')) return '尾帧'
  if (refs.length && allowed.includes('多模态')) return '多模态'
  if (images.length && allowed.includes('图生视频')) return '图生视频'
  if (allowed.includes('文生视频')) return '文生视频'
  return allowed[0] || '文生视频'
}

export async function prepareBlobdrawAssets(
  config: AIConfig,
  record: VideoGenerationRecord,
): Promise<BlobdrawPreparedAssets> {
  const model = normalizeBlobdrawVideoModel(record.model) as BlobdrawVideoModel
  const limits = blobdrawRefLimits(model)
  const refs = collectRefs(record)
  const imageIds: number[] = []
  const videoIds: number[] = []
  const audioIds: number[] = []
  const seen = new Set<string>()

  for (const ref of refs) {
    const url = String(ref.url || '').trim()
    if (!url || seen.has(url)) continue
    seen.add(url)
    const kind = (ref.type === 'video' || ref.type === 'audio' || ref.type === 'image') ? ref.type : 'image'
    if (kind === 'image' && imageIds.length >= limits.images) continue
    if (kind === 'video' && videoIds.length >= limits.videos) continue
    if (kind === 'audio' && audioIds.length >= limits.audios) continue
    const file = await readMediaBuffer(url, kind)
    if (!file) {
      throw new Error(`参考${kind === 'video' ? '视频' : kind === 'audio' ? '音频' : '图'}读取失败`)
    }
    const assetId = await uploadAsset(config, file)
    if (file.kind === 'video') videoIds.push(assetId)
    else if (file.kind === 'audio') audioIds.push(assetId)
    else imageIds.push(assetId)
  }

  const prepared: BlobdrawPreparedAssets = {
    image_asset_ids: imageIds,
    video_asset_ids: videoIds,
    audio_asset_ids: audioIds,
    mode: pickMode(refs, model),
  }
  if (record.id) preparedByGenerationId.set(record.id, prepared)
  return prepared
}

export function takeBlobdrawPreparedAssets(generationId?: number | null): BlobdrawPreparedAssets | null {
  const id = Number(generationId)
  if (!Number.isFinite(id)) return null
  const prepared = preparedByGenerationId.get(id) || null
  if (prepared) preparedByGenerationId.delete(id)
  return prepared
}
