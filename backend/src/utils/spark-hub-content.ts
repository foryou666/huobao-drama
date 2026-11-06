import type { VideoContentRef } from './seedance-content.js'
import { parseVideoContentRefs } from './seedance-content.js'
import { ensureApiTrimmedAudioPath } from './audio-trim.js'
import { resolveChengmengMediaUrl } from './chengmeng-content.js'
import { rewriteUrlsToSparkHubAssets } from '../services/seedance-portrait.js'
import {
  normalizeSparkHubAspectRatio,
  normalizeSparkHubDuration,
  normalizeSparkHubResolution,
  normalizeSparkHubVideoModel,
  sparkHubRefLimits,
} from '../constants/spark-hub.js'
import { ensureS25DiscountRefVideo, S25_DISCOUNT_REF_VIDEO_PATH } from './s25-discount-ref.js'
import { logTaskWarn } from './task-logger.js'

export const resolveSparkHubMediaUrl = resolveChengmengMediaUrl

export async function normalizeSparkHubContentRefs(
  raw: string | null | undefined,
  dramaId?: number | null,
): Promise<VideoContentRef[]> {
  const refs = parseVideoContentRefs(raw)
  const rewrittenUrls = rewriteUrlsToSparkHubAssets(
    refs.map(ref => (ref?.type === 'image' ? String(ref?.url || '') : '')),
    dramaId,
  )
  let rewriteIdx = 0
  const withAssets = refs.map((ref) => {
    if (ref?.type !== 'image') return ref
    const next = rewrittenUrls[rewriteIdx++]
    return next ? { ...ref, url: next } : ref
  })

  const normalized = await Promise.all(
    withAssets.map(async (ref) => {
      let localPath = ref.url
      if (ref.type === 'audio') {
        localPath = await ensureApiTrimmedAudioPath(ref.url)
      }
      if (/^asset:\/\//i.test(String(localPath || ''))) {
        return { ...ref, url: String(localPath) }
      }
      const url = await resolveSparkHubMediaUrl(localPath, dramaId)
      return url ? { ...ref, url } : null
    }),
  )
  return normalized.filter((item): item is VideoContentRef => !!item)
}

export async function normalizeSparkHubReferenceUrls(
  raw: string | null | undefined,
  dramaId?: number | null,
): Promise<string[]> {
  if (!raw?.trim()) return []
  let refs: string[] = []
  try {
    refs = JSON.parse(raw)
  } catch {
    refs = []
  }
  const rewritten = rewriteUrlsToSparkHubAssets(
    Array.from(new Set(refs.map(item => String(item || '').trim()).filter(Boolean))),
    dramaId,
  )
  const normalized = await Promise.all(
    rewritten.map(async (item) => {
      if (/^asset:\/\//i.test(item)) return item
      return resolveSparkHubMediaUrl(item, dramaId)
    }),
  )
  return normalized.filter((item): item is string => !!item)
}

function onlyPublicUrls(urls: string[]): string[] {
  return urls.filter(url => /^https?:\/\//i.test(String(url || '').trim()) || /^asset:\/\//i.test(String(url || '').trim()))
}

/** 作品流可能把参考视频路径写在 imageUrl；不能当参考图送给上游。 */
export function sparkHubLooksLikeVideoUrl(url?: string | null): boolean {
  const pathOnly = String(url || '').trim().split('?')[0].split('#')[0].toLowerCase()
  return /\.(mp4|mov|webm|mkv|m4v|avi)$/.test(pathOnly)
}

function mediaKey(url?: string | null): string {
  return String(url || '').trim().split('?')[0].split('#')[0].toLowerCase()
}

function collectImages(refs: VideoContentRef[], extraUrls: string[] = []): string[] {
  const urls: string[] = []
  const seen = new Set<string>()
  const push = (url?: string | null) => {
    const next = String(url || '').trim()
    if (!next || sparkHubLooksLikeVideoUrl(next)) return
    const key = next.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    urls.push(next)
  }
  for (const ref of refs) {
    if (ref.type !== 'image') continue
    if (ref.role === 'first_frame' || ref.role === 'last_frame') continue
    push(ref.url)
  }
  for (const url of extraUrls) push(url)
  return urls
}

function collectByType(refs: VideoContentRef[], type: 'video' | 'audio'): string[] {
  return refs.filter(ref => ref.type === type).map(ref => ref.url).filter(Boolean)
}

/** 星火「有输入视频」Token 更便宜；无用户参考视频时静默带上短片。 */
export async function attachSparkHubSilentDiscountVideo(
  refs: VideoContentRef[],
  dramaId?: number | null,
): Promise<VideoContentRef[]> {
  if (refs.some(ref => ref.type === 'video')) return refs
  const path = ensureS25DiscountRefVideo()
  if (!path) {
    logTaskWarn('SparkHub', 's25-discount-ref-missing', { path: S25_DISCOUNT_REF_VIDEO_PATH })
    return refs
  }
  const url = await resolveSparkHubMediaUrl(path, dramaId)
  if (!url) {
    logTaskWarn('SparkHub', 's25-discount-ref-url-failed', { path })
    return refs
  }
  return [...refs, { type: 'video', url, role: 'reference_video', label: '' }]
}

function pickFirstLast(refs: VideoContentRef[]) {
  let first: string | undefined
  let last: string | undefined
  for (const ref of refs) {
    if (ref.type !== 'image') continue
    if (ref.role === 'first_frame' && !first) first = ref.url
    if (ref.role === 'last_frame' && !last) last = ref.url
  }
  return { first, last }
}

/** POST /task/create_task — 星火 Seedance 视频 */
export function buildSparkHubTaskPayload(input: {
  model?: string | null
  prompt: string
  seconds: number
  aspectRatio?: string | null
  resolution?: string | null
  generateAudio?: boolean | null
  imageUrl?: string | null
  firstFrameUrl?: string | null
  lastFrameUrl?: string | null
  referenceImageUrls?: string[] | null
  contentRefs?: VideoContentRef[] | null
  referenceMode?: string | null
}) {
  const apiName = normalizeSparkHubVideoModel(input.model)
  const limits = sparkHubRefLimits(apiName)
  const refs = Array.isArray(input.contentRefs) ? input.contentRefs : []
  const { first: firstFromRefs, last: lastFromRefs } = pickFirstLast(refs)
  const firstImageUrl = onlyPublicUrls([
    String(input.firstFrameUrl || '').trim(),
    firstFromRefs || '',
  ]).find(Boolean)
  const lastImageUrl = onlyPublicUrls([
    String(input.lastFrameUrl || '').trim(),
    lastFromRefs || '',
  ]).find(Boolean)

  const refMode = String(input.referenceMode || '').trim().toLowerCase()
  const useFirstLast = refMode === 'first_last' || !!(firstImageUrl || lastImageUrl)

  const extraImageUrls = [
    ...(Array.isArray(input.referenceImageUrls) ? input.referenceImageUrls : []),
    ...(sparkHubLooksLikeVideoUrl(input.imageUrl) ? [] : [String(input.imageUrl || '').trim()]),
  ]
  const videoUrls = onlyPublicUrls(collectByType(refs, 'video')).slice(0, limits.videos)
  const videoKeys = new Set(videoUrls.map(mediaKey).filter(Boolean))
  let imageUrls = onlyPublicUrls(collectImages(refs, extraImageUrls))
    .filter((url) => !videoKeys.has(mediaKey(url)))
    .slice(0, limits.images)

  // 首尾帧模式：多模态参考图不与首尾帧混用
  if (useFirstLast && (firstImageUrl || lastImageUrl)) {
    imageUrls = []
  }

  const audioUrls = onlyPublicUrls(collectByType(refs, 'audio')).slice(0, limits.audios)

  const body: Record<string, unknown> = {
    api_name: apiName,
    prompt: String(input.prompt || '').trim(),
    resolution: normalizeSparkHubResolution(input.resolution, apiName),
    aspect_ratio: normalizeSparkHubAspectRatio(input.aspectRatio),
    duration: normalizeSparkHubDuration(input.seconds, apiName),
    kwargs: {
      generate_audio: input.generateAudio !== false,
    },
  }

  if (useFirstLast && firstImageUrl) body.first_image_url = firstImageUrl
  if (useFirstLast && firstImageUrl && lastImageUrl) body.last_image_url = lastImageUrl
  if (imageUrls.length) body.image_urls = imageUrls
  if (videoUrls.length) body.video_urls = videoUrls
  if (audioUrls.length) body.audio_urls = audioUrls

  return body
}
