/**
 * 一键复刻爆款：净影下载 → 挂参考视频生成
 * - 挂参考视频时上游最长约 15s：超过则自动截取前 15 秒再出片
 * - 扣费口径（与上游通道价无关）：1 秒 = 1 元等值积分 + 固定 10 元服务费
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { v4 as uuid } from 'uuid'
import ffmpeg from 'fluent-ffmpeg'
import { saveUploadedFile } from '../utils/storage.js'
import { ensureFfmpegConfigured } from '../utils/ffmpeg-path.js'
import { resolveMediaFilePath } from '../utils/media-path.js'
import { parseShareUrl } from './vidtidy-client.js'
import {
  SPARK_HUB_VIDEO_MODELS,
  sparkHubDurationBounds,
  sparkHubRefLimits,
} from '../constants/spark-hub.js'
import { CREDITS_PER_YUAN } from '../constants/credit-actions.js'

const DOWNLOAD_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'

/** 转存短视频直链（抖音 CDN 常需 UA/Referer） */
export async function downloadViralSource(remoteUrl: string): Promise<string> {
  const resp = await fetch(remoteUrl, {
    method: 'GET',
    headers: {
      'User-Agent': DOWNLOAD_UA,
      Referer: 'https://www.douyin.com/',
      Accept: '*/*',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(120_000),
  })
  if (!resp.ok) {
    throw new Error(`原片下载失败（HTTP ${resp.status}），请换一条公开可播链接重试`)
  }
  const ab = await resp.arrayBuffer()
  if (ab.byteLength < 1024) {
    throw new Error('原片下载内容过短，链接可能已失效，请重新解析')
  }
  const ct = String(resp.headers.get('content-type') || '').toLowerCase()
  const ext = ct.includes('webm')
    ? '.webm'
    : ct.includes('quicktime') || ct.includes('mov')
      ? '.mov'
      : '.mp4'
  return saveUploadedFile(ab, 'viral-remake/sources', `source${ext}`)
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_ROOT = process.env.STORAGE_PATH || path.resolve(__dirname, '../../../data/static')

/**
 * 挂参考视频时上游上限 15s。
 * 原片更长时 prepare/generate 都会自动截前 15 秒。
 * 上游改走通道10 Seedance 2.0 Fast（支持参考视频）。
 */
export const SHORT_REMAKE_MAX_SEC = 15
export const SEGMENT_MAX_SEC = SHORT_REMAKE_MAX_SEC
export const WAN30_MODEL_MAX_SEC = sparkHubDurationBounds(SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST).max

export const DEFAULT_REMAKE_PROMPT =
  '严格跟随@视频1的镜头运动、节奏、构图与人物动作；按用户说明用参考图替换画面中对应的人物/产品/道具，未说明时默认@图片1替换主角；运镜与动作节奏必须与参考视频一致，不要改变原片分镜顺序。'

/** 通道10 · Seedance 2.0 Fast */
export const REMAKE_MODEL = SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST
export const REMAKE_RESOLUTION = '480p'
export const REMAKE_ASPECT = '9:16'
export const REMAKE_MAX_IMAGES = Math.min(9, sparkHubRefLimits(REMAKE_MODEL).images)
/** 入库标记，供作品流筛选（不对用户展示） */
export const REMAKE_STYLE = 'viral_remake'
/** 视频费：1 秒 = 1 元等值积分 */
export const REMAKE_YUAN_PER_SEC = 1
/** 复刻服务费：另加（元） */
export const REMAKE_SURCHARGE_YUAN = 10

export function remakeVideoCredits(durationSec: number) {
  const sec = Math.max(1, Math.round(Number(durationSec) || 1))
  return Math.max(1, Math.round(sec * REMAKE_YUAN_PER_SEC * CREDITS_PER_YUAN))
}

export function remakeSurchargeCredits() {
  return Math.max(0, Math.round(REMAKE_SURCHARGE_YUAN * CREDITS_PER_YUAN))
}

/** 扣费 = 时长×1元/秒 + 10元服务费（固定，不走通道折扣） */
export function resolveViralRemakeCreditCost(durationSec: number) {
  const videoCredits = remakeVideoCredits(durationSec)
  const surchargeCredits = remakeSurchargeCredits()
  return {
    yuan_per_sec: REMAKE_YUAN_PER_SEC,
    billed_seconds: Math.max(1, Math.round(Number(durationSec) || 1)),
    video_credits: videoCredits,
    surcharge_yuan: REMAKE_SURCHARGE_YUAN,
    surcharge_credits: surchargeCredits,
    total_credits: Math.max(1, videoCredits + surchargeCredits),
  }
}

/** 服务端拼提示词（不对前端返回完整模板；用户补充说明会并入） */
export function buildRemakePrompt(
  imageCount: number,
  userNote?: string | null,
  imageLabels?: string[] | null,
): string {
  const n = Math.max(1, Math.floor(Number(imageCount) || 1))
  const tags = Array.from({ length: n }, (_, i) => `@图片${i + 1}`).join('、')
  let prompt = `${DEFAULT_REMAKE_PROMPT}参考图：${tags}。`
  const labels = Array.isArray(imageLabels) ? imageLabels : []
  const named = labels
    .map((lab, i) => {
      const t = String(lab || '').trim()
      return t ? `@图片${i + 1}对应「${t}」` : ''
    })
    .filter(Boolean)
  if (named.length) {
    prompt += `图注：${named.join('；')}。`
  }
  const note = String(userNote || '').trim().slice(0, 800)
  if (note) {
    prompt += `用户补充说明（务必遵守）：${note}`
  }
  return prompt
}

export function buildRemakeContentRefs(
  videoPath: string,
  imagePaths: string[],
  opts?: { userNote?: string | null; imageLabels?: string[] },
) {
  const video = String(videoPath || '').replace(/^\/+/, '')
  const images = (imagePaths || [])
    .map((p) => String(p || '').replace(/^\/+/, ''))
    .filter(Boolean)
    .slice(0, REMAKE_MAX_IMAGES)
  if (!video) throw new Error('缺少参考视频')
  if (!images.length) throw new Error('请至少上传一张参考图')
  const labels = Array.isArray(opts?.imageLabels) ? opts!.imageLabels! : []
  const contentRefs: Array<Record<string, string>> = [
    ...images.map((url, i) => ({
      type: 'image',
      url,
      role: 'reference_image',
      label: String(labels[i] || '').trim() || `参考图${i + 1}`,
    })),
    {
      type: 'video',
      url: video,
      role: 'reference_video',
      label: '参考视频',
    },
  ]
  return {
    prompt: buildRemakePrompt(images.length, opts?.userNote, labels),
    contentRefs,
    referenceImageUrls: images,
  }
}

export type RemakeMode = 'short' | 'long_segment'

export type RemakeSegment = {
  index: number
  path: string
  url: string
  start_sec: number
  duration_sec: number
}

export type RemakePrepareResult = {
  title: string
  author_name: string | null
  cover_url: string | null
  source_url: string
  source_path: string
  duration_sec: number
  mode: RemakeMode
  /** 用户可见说明，禁止出现 Hypit 等第三方名 */
  mode_label: string
  mode_hint: string
  recommended_model: string
  default_prompt: string
  segments: RemakeSegment[]
  studio: {
    path: string
    draft_scope: string
    fixed_model: string
  }
}

function probeDuration(absPath: string): Promise<number> {
  ensureFfmpegConfigured()
  return new Promise((resolve) => {
    ffmpeg.ffprobe(absPath, (err, metadata) => {
      if (err) {
        resolve(0)
        return
      }
      const duration = Number(metadata.format?.duration || 0)
      resolve(duration > 0 ? Math.round(duration * 10) / 10 : 0)
    })
  })
}

function cutSegment(absIn: string, absOut: string, startSec: number, durationSec: number): Promise<void> {
  ensureFfmpegConfigured()
  fs.mkdirSync(path.dirname(absOut), { recursive: true })
  return new Promise((resolve, reject) => {
    ffmpeg(absIn)
      .setStartTime(Math.max(0, startSec))
      .duration(durationSec)
      .videoCodec('libx264')
      .audioCodec('aac')
      .outputOptions(['-preset', 'fast', '-crf', '23', '-movflags', '+faststart'])
      .on('end', () => resolve())
      .on('error', (err) => reject(err))
      .save(absOut)
  })
}

/**
 * 只取一段用于生成：≤15s 用原片；>15s 只切前 15 秒（挂参考视频上游上限）
 */
async function buildSingleClip(sourceRelative: string, totalSec: number): Promise<{
  segments: RemakeSegment[]
  trimmed: boolean
  clip_duration_sec: number
}> {
  const abs = resolveMediaFilePath(sourceRelative)
  if (!abs || !fs.existsSync(abs)) throw new Error('源视频文件不存在')

  if (totalSec <= SHORT_REMAKE_MAX_SEC + 0.05) {
    return {
      trimmed: false,
      clip_duration_sec: Math.min(totalSec, SHORT_REMAKE_MAX_SEC),
      segments: [{
        index: 0,
        path: sourceRelative,
        url: `/${sourceRelative}`,
        start_sec: 0,
        duration_sec: Math.min(totalSec, SHORT_REMAKE_MAX_SEC),
      }],
    }
  }

  const clipDur = SHORT_REMAKE_MAX_SEC
  const batchId = uuid().slice(0, 8)
  const rel = `static/viral-remake/segments/${batchId}_head15.mp4`
  const outAbs = path.join(STORAGE_ROOT, rel.replace(/^static\//, ''))
  await cutSegment(abs, outAbs, 0, clipDur)
  return {
    trimmed: true,
    clip_duration_sec: clipDur,
    segments: [{
      index: 0,
      path: rel,
      url: `/${rel}`,
      start_sec: 0,
      duration_sec: clipDur,
    }],
  }
}

/** generate 入口兜底：保证参考视频文件本身 ≤15s */
export async function ensureRemakeClipWithinLimit(videoPath: string): Promise<{
  path: string
  duration_sec: number
  trimmed: boolean
  source_path: string
}> {
  const sourcePath = String(videoPath || '').replace(/^\/+/, '')
  if (!sourcePath.startsWith('static/')) throw new Error('无效的视频文件')
  const abs = resolveMediaFilePath(sourcePath)
  if (!abs || !fs.existsSync(abs)) throw new Error('视频文件不存在')
  const durationSec = await probeDuration(abs)
  if (!(durationSec > 0)) throw new Error('无法读取视频时长')
  const { segments, trimmed, clip_duration_sec } = await buildSingleClip(sourcePath, durationSec)
  const seg = segments[0]
  return {
    path: seg.path,
    duration_sec: clip_duration_sec,
    trimmed,
    source_path: sourcePath,
  }
}

async function finalizePreparedSource(opts: {
  sourcePath: string
  title: string
  author_name?: string | null
  cover_url?: string | null
}): Promise<RemakePrepareResult> {
  const sourcePath = String(opts.sourcePath || '').replace(/^\/+/, '')
  const abs = resolveMediaFilePath(sourcePath)
  if (!abs || !fs.existsSync(abs)) throw new Error('视频文件不存在')
  const durationSec = await probeDuration(abs)
  if (!(durationSec > 0)) throw new Error('无法读取视频时长，请换一条链接或上传本地文件')

  const { segments, trimmed, clip_duration_sec } = await buildSingleClip(sourcePath, durationSec)
  const mode: RemakeMode = trimmed ? 'long_segment' : 'short'

  return {
    title: String(opts.title || '爆款复刻').slice(0, 120),
    author_name: opts.author_name ?? null,
    cover_url: opts.cover_url ?? null,
    source_url: `/${sourcePath}`,
    source_path: sourcePath,
    duration_sec: durationSec,
    mode,
    mode_label: '一键复刻',
    mode_hint: trimmed
      ? `原片约 ${Math.round(durationSec)} 秒，已自动截取前 ${clip_duration_sec} 秒用于生成`
      : '',
    recommended_model: REMAKE_MODEL,
    default_prompt: '',
    segments,
    studio: {
      path: '',
      draft_scope: '',
      fixed_model: REMAKE_MODEL,
    },
  }
}

/** 抖音等分享链接 */
export async function prepareViralRemake(shareUrl: string): Promise<RemakePrepareResult> {
  const parsed = await parseShareUrl(shareUrl)
  const remoteUrl = String(parsed.data.url || '').trim()
  const title = String(parsed.data.title || parsed.data.desc || '爆款复刻').slice(0, 120)
  const author = parsed.data.authorName ? String(parsed.data.authorName) : null
  const cover = parsed.data.photo ? String(parsed.data.photo) : null
  const sourcePath = await downloadViralSource(remoteUrl)
  return finalizePreparedSource({ sourcePath, title, author_name: author, cover_url: cover })
}

/** 已上传到本站的视频（static/...） */
export async function prepareViralRemakeFromLocal(
  videoPath: string,
  title?: string,
): Promise<RemakePrepareResult> {
  const sourcePath = String(videoPath || '').replace(/^\/+/, '')
  if (!sourcePath.startsWith('static/')) throw new Error('无效的视频文件')
  return finalizePreparedSource({
    sourcePath,
    title: title || '本地视频',
  })
}

/** 直链 / 示例片（非分享页链接） */
export async function prepareViralRemakeFromMediaUrl(
  mediaUrl: string,
  title?: string,
): Promise<RemakePrepareResult> {
  const url = String(mediaUrl || '').trim()
  if (!/^https?:\/\//i.test(url)) throw new Error('请提供有效的视频地址')
  const sourcePath = await downloadViralSource(url)
  return finalizePreparedSource({
    sourcePath,
    title: title || '示例视频',
  })
}
