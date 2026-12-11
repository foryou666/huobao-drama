/**
 * 一键复刻爆款：净影下载 → 挂参考视频生成
 * - 固定模型：S 2.5 Flash · 480p（禁止 S 2.0 Fast）
 * - 每段最长 30s 挂参直出
 * - >30s：本机裁成多段（≤30s）逐段复刻，完成后本机剪映 Skill 拼接；服务器不代切长片
 * - 扣费口径：1 秒 = 1 元等值积分 + 固定 10 元服务费
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import ffmpeg from 'fluent-ffmpeg'
import { enqueueFfmpegOp, waitFfmpegLanJob } from './ffmpeg-lan-queue.js'
import { saveUploadedFile } from '../utils/storage.js'
import { ensureFfmpegConfigured } from '../utils/ffmpeg-path.js'
import { ensureLocalMediaPath, resolveMediaFilePath } from '../utils/media-path.js'
import { withHeavyMediaTask } from '../utils/heavy-media-queue.js'
import { parseShareUrl } from './vidtidy-client.js'
import {
  SPARK_HUB_VIDEO_MODELS,
  sparkHubDurationBounds,
  sparkHubRefLimits,
} from '../constants/spark-hub.js'
import { CREDITS_PER_YUAN } from '../constants/credit-actions.js'

export const VIRAL_DOWNLOAD_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'

/** 本机/客户端拉抖音 CDN 时必须带的请求头（缺了常 403） */
export function viralDownloadHeaders(): Record<string, string> {
  return {
    'User-Agent': VIRAL_DOWNLOAD_UA,
    Referer: 'https://www.douyin.com/',
    Accept: '*/*',
  }
}

/**
 * 仅解析分享链 → 无水印直链（不下片、不落盘）。
 * WorkBuddy 本机优先流程：resolve → 本机按 headers 下载 → upload_file → prepare(video_path)
 */
export async function resolveViralRemakeShare(shareUrl: string) {
  let url = String(shareUrl || '').trim()
  if (!url) throw new Error('请粘贴视频链接')
  if (!/^https?:\/\//i.test(url)) {
    const m = url.match(/https?:\/\/[^\s]+/i)
    if (!m) throw new Error('请粘贴有效的视频链接')
    url = m[0]
  }
  url = url.replace(/[，。；;\s]+$/g, '')

  const parsed = await parseShareUrl(url)
  const downloadUrl = String(parsed.data.url || '').trim()
  if (!downloadUrl) throw new Error('未解析到视频地址，请换一条公开可播的抖音链接')

  return {
    share_url: url,
    download_url: downloadUrl,
    download_headers: viralDownloadHeaders(),
    title: String(parsed.data.title || parsed.data.desc || '爆款复刻').slice(0, 120),
    author_name: parsed.data.authorName ? String(parsed.data.authorName) : null,
    cover_url: parsed.data.photo ? String(parsed.data.photo) : null,
    hint:
      '【仅 Agent 内部执行，勿对用户播报步骤】优先 upload_file({ image_url: download_url }) 或 prepare({ url: download_url }) 由服务器带 headers 拉高清（禁止为本机 base64 把片压到 360p）。本机若先下片：ffprobe 短边须≥480。≤30s 单段；>30s 本机 -c copy 切多段≤30s 后逐段复刻+剪映拼。对用户只说需确认事项或成片。',
  }
}

/** 转存短视频直链（抖音 CDN 常需 UA/Referer） */
export async function downloadViralSource(remoteUrl: string): Promise<string> {
  const resp = await fetch(remoteUrl, {
    method: 'GET',
    headers: viralDownloadHeaders(),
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

/** @deprecated 复刻已不用 Fast；保留常量兼容旧调用 */
export const SHORT_REMAKE_MAX_SEC = 15
/** 单段挂参上限 = S 2.5 Flash 最长约 30s */
export const MID_REMAKE_MAX_SEC = 30
/** 超过即视为超长：本机多段裁切（不再「略超 30 软裁」） */
export const NEAR_MID_REMAKE_MAX_SEC = MID_REMAKE_MAX_SEC
/** 每段最长秒数（本机裁切 / 挂参） */
export const SEGMENT_MAX_SEC = MID_REMAKE_MAX_SEC
export const WAN30_MODEL_MAX_SEC = sparkHubDurationBounds(SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST).max

/** short_ref 已废弃（并入 mid_ref）；long_prompt = 需本机多段≤30s + 剪映拼 */
export type RemakePipeline = 'short_ref' | 'mid_ref' | 'long_prompt'

export function classifyRemakePipeline(durationSec: number): RemakePipeline {
  const d = Number(durationSec) || 0
  if (d <= MID_REMAKE_MAX_SEC + 0.05) return 'mid_ref'
  return 'long_prompt'
}

export function remakeHangMaxSecForPipeline(_pipeline?: RemakePipeline): number {
  return MID_REMAKE_MAX_SEC
}

/**
 * 出片时长：单段按实际对齐到 ≤30s；接近 30 则目标 30。
 */
export function snapRemakeTargetDuration(
  durationSec: number,
  _pipeline?: RemakePipeline,
): number {
  const d = Number(durationSec) || 0
  if (d >= 25) return MID_REMAKE_MAX_SEC
  return Math.min(MID_REMAKE_MAX_SEC, Math.max(4, Math.round(d) || 10))
}

/** 挂或不挂参考视频均生效：精细还原原片，禁止另编故事 */
export const PIXEL_FIDELITY_LOCK = [
  '像素级还原硬锁（有无@视频1均生效）：',
  '①分镜：镜头顺序、景别、机位、站位、动作节拍对齐原片，禁止另起分镜或灌水空镜；',
  '②台词：除用户明确要求改写的职业/称谓关键词外，对白原文、语序、笑点、反应拍必须保留，禁止另编一套故事对白；',
  '③表演：表情、眼神、停顿、语气起伏、肢体反应对齐原片情绪曲线；',
  '④气氛：光影、环境感、喜剧/尴尬/冲突基调对齐原片；',
  '⑤无挂参时：必须按【逐镜锁定】时间轴逐秒还原，禁止只用一句剧情概括后自由发挥。',
].join('')

/** 复刻无字幕硬锁：对白只走音频，画面全程无字（含原片烧录字幕必须抹掉） */
export const REMAKE_NO_SUBTITLE_LOCK = [
  'Hard rule — ABSOLUTE ZERO on-screen text in EVERY frame。',
  'CRITICAL: Do NOT copy, trace, redraw, translate, or recreate ANY burnt-in subtitles / captions / 花字 / 歌词条 from @视频1。',
  '即使@视频1画面底部或其它位置有中文字幕/英文/数字，成片也必须完全没有这些字；当作参考片没有字幕来生成。',
  '禁止字幕、caption、歌词条、花字、标题条、水印、台标、弹幕、可读汉字/英文/数字（门牌路牌等环境字若不可避免须模糊不可读）。',
  '对白只通过口型与人声表达，绝不烧进画面；跟@视频1学的是镜头/动作/口型节奏，不是学它的烧录字幕。',
].join('')

/** 挂参前模糊底部字幕带比例（竖屏抖音常见底部字幕） */
export const REMAKE_SUBTITLE_BAND_RATIO = 0.2

/** 默认：只换人、场景/主题跟原片（防跑题） */
export const DEFAULT_REMAKE_PROMPT = [
  REMAKE_NO_SUBTITLE_LOCK,
  '严格跟随@视频1的镜头运动、节奏、构图、分镜顺序与人物动作。',
  '场景硬锁：地点/场景空间/环境道具/光影氛围必须与@视频1一致（例如原片在病房就仍在病房），禁止改成办公室、户外或其它主题场地。',
  '主题硬锁：保留原片题材与喜剧/情绪基调，禁止擅自改成另一套职业或剧情主题。',
  '换演范围：仅按用户说明用参考图替换指定人物/产品/道具的外貌服装；未说明时默认@图片1替换主角。',
  '节奏许可：为对齐 15 秒或 30 秒档位，允许略加快语速、缩短停顿、轻度压缩冗余口头禅；关键对白意思与笑点必须保留，禁止删掉主冲突。',
  PIXEL_FIDELITY_LOCK,
  REMAKE_NO_SUBTITLE_LOCK,
  '禁止：新开故事线、换场地、换题材；除非用户明确写「换场景/换主题」。',
].join('')

/**
 * 创意复刻：改职业/换长相，但地点类型默认跟原片。
 * 「自研场景图」= 重画同一类场地（原片病房→仍画病房），不是改成办公室/工作室。
 */
export const CREATIVE_REMAKE_PROMPT = [
  REMAKE_NO_SUBTITLE_LOCK,
  '结构跟随：严格跟随@视频1的镜头运动、节奏、分镜顺序与冲突节拍；笑点位置对齐。',
  '角色换演：按角色参考图完整替换外貌、性别、年龄感、发型与服装；禁止保留原片人脸，禁止只改职业文案却仍是原演员长相。',
  '地点硬锁：场景类型/空间必须与@视频1一致（例如原片在医院病床就仍在病房病床），禁止因改职业就把病房改成漫剧工作室、办公室或户外。',
  '自研场景图：用自研场景板重画「同一类场地」（布局/道具/光影可不同于原片像素，但地点类型不变）；场景参考图也必须是该类场地，禁止挂错成其它主题场地。',
  '职业改写：仅允许替换职业相关关键词与手持物件（例如「设计师/干设计」→「做AI漫剧」、可拿手写板/平板）；其余对白、笑点、反应拍、表演与气氛必须对齐原片，禁止整段另编问诊故事。',
  '节奏许可：为对齐 15 秒或 30 秒档位，允许略加快语速、缩短停顿、轻度压缩口头禅；关键冲突与笑点必须保留。',
  PIXEL_FIDELITY_LOCK,
  REMAKE_NO_SUBTITLE_LOCK,
  '禁止：换场地类型、另起炉灶、丢掉原片节拍；除非用户明确写「换场景/换地点」。',
].join('')

/** 兼容旧常量：历史上通道10；现跟随统一上游，见 remake-upstream */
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

const SCENE_CHANGE_RE = /换场景|更换场景|改场景|换地点|换场地|换主题|主题改|主题从|改成.{0,12}(主题|题材|故事)/
const CREATIVE_REMAKE_RE = /换人|换脸|换角|换性别|改性别|换长相|职业|改成做|做AI|漫剧|设计师|干设计|不要和原片一模|不要一模一样|自研场景|场景图|生成场景|场景也|角色长相/

export function remakeNoteLooksLikeSceneChange(note?: string | null): boolean {
  return SCENE_CHANGE_RE.test(String(note || ''))
}

/** 改职业/换人设/要自研同地点场景 → 走创意复刻（地点类型仍跟原片） */
export function remakeNoteLooksLikeCreativeRemake(note?: string | null): boolean {
  const t = String(note || '')
  return remakeNoteLooksLikeSceneChange(t) || CREATIVE_REMAKE_RE.test(t)
}

export function remakeBasePromptForNote(userNote?: string | null): string {
  return remakeNoteLooksLikeCreativeRemake(userNote) ? CREATIVE_REMAKE_PROMPT : DEFAULT_REMAKE_PROMPT
}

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
  const creative = remakeNoteLooksLikeCreativeRemake(userNote)
  let prompt = `${remakeBasePromptForNote(userNote)}参考图：${tags}。`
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
  // 精细逐镜锁定可能很长，勿截断到 800
  const note = String(userNote || '').trim().slice(0, 6000)
  if (note) {
    if (creative) {
      prompt += `用户补充说明（创意复刻：换角色长相/性别；地点类型跟@视频1；台词/表演/气氛须像素级对齐原片，仅改职业关键词）：${note}`
    } else {
      prompt += `用户补充说明（仅换演，禁止据此改场景/主题；台词表演气氛须对齐原片）：${note}`
      prompt += '再次强调：场景与主题以@视频1为准，补充说明不得覆盖原片场地。'
    }
    if (/逐镜锁定|像素级还原/i.test(note)) {
      prompt += '无挂参兜底：即使参考视频不可用，也必须严格执行补充说明中的【逐镜锁定】与对白原文，禁止另编剧情。'
    }
  } else {
    prompt += '无额外说明：只换演，场景主题完全跟随@视频1；台词表演气氛像素级对齐。'
  }
  // 头尾钉死：模型最容易把 @视频1 烧录字幕抄进成片
  prompt += REMAKE_NO_SUBTITLE_LOCK
  prompt += '最终检查：成片全程无原片字幕、无任何屏上字；若画面出现原片同款字幕条则视为失败。对白只出声不写字。'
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
  /** mid_ref≤30 Flash·480p；long_prompt>30 本机多段≤30 + 剪映拼 */
  pipeline: RemakePipeline
  recommended_model: string
  default_prompt: string
  segments: RemakeSegment[]
  studio: {
    path: string
    draft_scope: string
    fixed_model: string
  }
}

/** 复刻参考视频短边下限：低于此多为本机压糊/预览档，上游会报分辨率不符 */
export const REMAKE_REF_MIN_SHORT_SIDE = 480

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

function probeVideoSize(absPath: string): Promise<{ width: number; height: number }> {
  ensureFfmpegConfigured()
  return new Promise((resolve) => {
    ffmpeg.ffprobe(absPath, (err, metadata) => {
      if (err) {
        resolve({ width: 0, height: 0 })
        return
      }
      const stream = (metadata.streams || []).find((s) => s.codec_type === 'video')
      resolve({
        width: Number(stream?.width || 0),
        height: Number(stream?.height || 0),
      })
    })
  })
}

/** 拦截 360p 等过低参考片（常见于本机为省 base64 体积压糊） */
export async function assertRemakeRefResolution(absPath: string): Promise<void> {
  const { width, height } = await probeVideoSize(absPath)
  if (!(width > 0 && height > 0)) return
  const shortSide = Math.min(width, height)
  if (shortSide < REMAKE_REF_MIN_SHORT_SIDE) {
    throw new Error(
      `参考视频清晰度过低（${width}×${height}，短边须≥${REMAKE_REF_MIN_SHORT_SIDE}）。` +
        `请用解析得到的 download_url 走 upload_file(image_url=直链) 或 prepare(url=直链) 由服务器拉高清，禁止本机压成低清再 base64 上传。`,
    )
  }
}

/**
 * 挂给上游的参考片：模糊底部字幕带，保留原声音轨。
 * 单靠 prompt 挡不住模型照抄 @视频1 烧录字；作品流原片仍用未处理源。
 */
export async function ensureRemakeRefNoBurntSubtitles(
  videoRelativePath: string,
  bandRatio: number = REMAKE_SUBTITLE_BAND_RATIO,
): Promise<{ path: string; blurred: boolean }> {
  const sourcePath = String(videoRelativePath || '').replace(/^\/+/, '')
  if (!sourcePath.startsWith('static/')) return { path: sourcePath, blurred: false }
  if (sourcePath.includes('/viral-remake/nosub/')) return { path: sourcePath, blurred: true }

  return withHeavyMediaTask('remake', 'blur-subtitle-band', async () => {
    const absIn = await ensureLocalMediaPath(sourcePath)
    if (!absIn) return { path: sourcePath, blurred: false }

    const stat = fs.statSync(absIn)
    const key = `${path.basename(absIn)}.${stat.size}.${stat.mtimeMs}.${bandRatio}`
    const safe = key.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 120)
    const relOut = `static/viral-remake/nosub/${safe}.mp4`
    const absOut = path.join(STORAGE_ROOT, relOut.replace(/^static\//, ''))
    if (fs.existsSync(absOut) && fs.statSync(absOut).size > 64 * 1024) {
      return { path: relOut, blurred: true }
    }

    const ratio = Math.min(0.35, Math.max(0.12, Number(bandRatio) || REMAKE_SUBTITLE_BAND_RATIO))
    const jobId = enqueueFfmpegOp({
      title: '复刻画面处理',
      spec: {
        op: 'blur-band',
        sources: [sourcePath],
        band_ratio: ratio,
        output_dir: 'viral-remake/nosub',
        output_name: `${safe}.mp4`,
      },
    })
    const saved = await waitFfmpegLanJob(jobId, 20 * 60 * 1000)
    const savedAbs = path.join(STORAGE_ROOT, saved.replace(/^static\//, ''))
    if (!fs.existsSync(savedAbs) || fs.statSync(savedAbs).size < 64 * 1024) {
      return { path: sourcePath, blurred: false }
    }
    return { path: saved, blurred: true }
  })
}

function cutSegment(sourceRelative: string, startSec: number, durationSec: number): Promise<string> {
  const id = enqueueFfmpegOp({
    title: '复刻裁切',
    spec: {
      op: 'cut',
      sources: [sourceRelative],
      start_sec: Math.max(0, startSec),
      duration_sec: durationSec,
      output_dir: 'viral-remake/segments',
    },
  })
  return waitFfmpegLanJob(id, 20 * 60 * 1000)
}

/**
 * 只取一段用于挂参：≤maxSec 用原片；更长则切前 maxSec 秒
 */
async function buildSingleClip(
  sourceRelative: string,
  totalSec: number,
  maxSec: number = SHORT_REMAKE_MAX_SEC,
): Promise<{
  segments: RemakeSegment[]
  trimmed: boolean
  clip_duration_sec: number
}> {
  const abs = await ensureLocalMediaPath(sourceRelative)
  if (!abs) throw new Error('源视频文件不存在')
  const cap = Math.max(4, Math.round(Number(maxSec) || SHORT_REMAKE_MAX_SEC))

  if (totalSec <= cap + 0.05) {
    return {
      trimmed: false,
      clip_duration_sec: Math.min(totalSec, cap),
      segments: [{
        index: 0,
        path: sourceRelative,
        url: `/${sourceRelative}`,
        start_sec: 0,
        duration_sec: Math.min(totalSec, cap),
      }],
    }
  }

  const clipDur = cap
  const rel = await cutSegment(sourceRelative, 0, clipDur)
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

/** generate 入口兜底：保证参考视频文件本身 ≤ maxSec（Fast=15 / Flash·2.5=30） */
export async function ensureRemakeClipWithinLimit(
  videoPath: string,
  maxSec: number = SHORT_REMAKE_MAX_SEC,
): Promise<{
  path: string
  duration_sec: number
  trimmed: boolean
  source_path: string
  source_duration_sec: number
}> {
  return withHeavyMediaTask('remake', 'ensure-clip', async () => {
    const sourcePath = String(videoPath || '').replace(/^\/+/, '')
    if (!sourcePath.startsWith('static/')) throw new Error('无效的视频文件')
    const abs = await ensureLocalMediaPath(sourcePath)
    if (!abs) throw new Error('视频文件不存在')
    await assertRemakeRefResolution(abs)
    const durationSec = await probeDuration(abs)
    if (!(durationSec > 0)) throw new Error('无法读取视频时长')
    const { segments, trimmed, clip_duration_sec } = await buildSingleClip(sourcePath, durationSec, maxSec)
    const seg = segments[0]
    return {
      path: seg.path,
      duration_sec: clip_duration_sec,
      trimmed,
      source_path: sourcePath,
      source_duration_sec: durationSec,
    }
  }, { videoPath: String(videoPath || '').slice(0, 120), maxSec })
}

async function finalizePreparedSource(opts: {
  sourcePath: string
  title: string
  author_name?: string | null
  cover_url?: string | null
}): Promise<RemakePrepareResult> {
  const sourcePath = String(opts.sourcePath || '').replace(/^\/+/, '')
  const abs = await ensureLocalMediaPath(sourcePath)
  if (!abs) throw new Error('视频文件不存在')
  await assertRemakeRefResolution(abs)
  const durationSec = await probeDuration(abs)
  if (!(durationSec > 0)) throw new Error('无法读取视频时长，请换一条链接或上传本地文件')

  const pipeline = classifyRemakePipeline(durationSec)
  const targetSec = snapRemakeTargetDuration(durationSec, pipeline)

  // 超长片：服务器不切片；本机按 ≤30s 多段裁切 → 逐段 Flash·480p → 剪映 Skill 拼
  let segments: RemakeSegment[]
  let trimmed = false
  let clip_duration_sec = durationSec
  if (pipeline === 'long_prompt') {
    segments = [{
      index: 0,
      path: sourcePath,
      url: `/${sourcePath}`,
      start_sec: 0,
      duration_sec: durationSec,
    }]
  } else {
    const hangMax = remakeHangMaxSecForPipeline(pipeline)
    const built = await buildSingleClip(sourcePath, durationSec, hangMax)
    segments = built.segments
    trimmed = built.trimmed
    clip_duration_sec = built.clip_duration_sec
  }

  const mode: RemakeMode = trimmed ? 'long_segment' : 'short'
  const segCount = Math.max(1, Math.ceil(durationSec / MID_REMAKE_MAX_SEC - 1e-6))
  let mode_hint = ''
  if (pipeline === 'long_prompt') {
    mode_hint = `原片约 ${Math.round(durationSec)} 秒（>${MID_REMAKE_MAX_SEC}s）：请本机裁成约 ${segCount} 段（每段最长 ${MID_REMAKE_MAX_SEC}s），逐段 S 2.5 Flash·480p 复刻；全部成功后调用本机剪映 Skill 拼接。服务器不代切。`
  } else if (pipeline === 'mid_ref') {
    mode_hint = `约 ${Math.round(durationSec)} 秒 → 单段按 ${targetSec} 秒档位 S 2.5 Flash·480p 挂参直出（可略加快语速/压缩冗余）`
  } else if (trimmed) {
    mode_hint = `原片约 ${Math.round(durationSec)} 秒，已截取前 ${clip_duration_sec} 秒用于生成`
  }

  return {
    title: String(opts.title || '爆款复刻').slice(0, 120),
    author_name: opts.author_name ?? null,
    cover_url: opts.cover_url ?? null,
    source_url: `/${sourcePath}`,
    source_path: sourcePath,
    duration_sec: durationSec,
    mode,
    mode_label: '一键复刻',
    mode_hint,
    pipeline,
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
  return withHeavyMediaTask('remake', 'prepare-share', async () => {
    const parsed = await parseShareUrl(shareUrl)
    const remoteUrl = String(parsed.data.url || '').trim()
    const title = String(parsed.data.title || parsed.data.desc || '爆款复刻').slice(0, 120)
    const author = parsed.data.authorName ? String(parsed.data.authorName) : null
    const cover = parsed.data.photo ? String(parsed.data.photo) : null
    const sourcePath = await downloadViralSource(remoteUrl)
    return finalizePreparedSource({ sourcePath, title, author_name: author, cover_url: cover })
  }, { shareUrl: String(shareUrl || '').slice(0, 80) })
}

/** 已上传到本站的视频（static/...） */
export async function prepareViralRemakeFromLocal(
  videoPath: string,
  title?: string,
): Promise<RemakePrepareResult> {
  return withHeavyMediaTask('remake', 'prepare-local', async () => {
    const sourcePath = String(videoPath || '').replace(/^\/+/, '')
    if (!sourcePath.startsWith('static/')) throw new Error('无效的视频文件')
    return finalizePreparedSource({
      sourcePath,
      title: title || '本地视频',
    })
  }, { videoPath: String(videoPath || '').slice(0, 120) })
}

/** 直链 / 示例片（非分享页链接） */
export async function prepareViralRemakeFromMediaUrl(
  mediaUrl: string,
  title?: string,
): Promise<RemakePrepareResult> {
  return withHeavyMediaTask('remake', 'prepare-media-url', async () => {
    const url = String(mediaUrl || '').trim()
    if (!/^https?:\/\//i.test(url)) throw new Error('请提供有效的视频地址')
    const sourcePath = await downloadViralSource(url)
    return finalizePreparedSource({
      sourcePath,
      title: title || '示例视频',
    })
  }, { mediaUrl: String(mediaUrl || '').slice(0, 80) })
}
