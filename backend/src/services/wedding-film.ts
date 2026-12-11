/**
 * 婚礼微电影。
 * 对所有登录用户开放。WEDDING_FILM_ENABLED=0 或后台关闭可整体关掉。
 * 样片复刻按整部片一口价；定制剧情按分钟一口价。用户只看到标清 / 高清。
 * 出片走后台配置的上游。裁切、拼接、配乐、封面交给本地 ffmpeg 机器，服务器不转码。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { ensureLocalMediaPath, resolveMediaFilePath } from '../utils/media-path.js'
import { downloadFile } from '../utils/storage.js'
import { chargeCredits, refundCreditTransaction } from './credits.js'
import { generateVideo } from './video-generation.js'
import { resolveJimengBillingSeconds } from '../constants/jimeng-web.js'
import { assertJimengSessionConfigured } from '../utils/jimeng-web-video-options.js'
import { VideoSubmitRateLimitError } from '../utils/video-submit-dedup.js'
import { CREDIT_ACTIONS, CREDITS_PER_YUAN } from '../constants/credit-actions.js'
import { consumeExperienceCoupon, quoteExperienceCoupon, releaseExperienceCoupon } from './experience-coupons.js'
import { getListedCreatorWork, listListedCreatorWorks, recordCreatorUse, voidCreatorRevenue } from './creators.js'
import { applyAgentDiscount } from './agents.js'
import { enqueueFfmpegOp, waitFfmpegLanJob } from './ffmpeg-lan-queue.js'
import { ensureRemakeRefNoBurntSubtitles } from './viral-remake.js'
import {
  getWeddingFilmSettings,
  quoteWeddingCustom,
  quoteWeddingPackage,
  resolveFilmJimengRoute,
  weddingMaxPackageSec,
  weddingPricingNote,
  type WeddingQualityId,
} from './wedding-film-settings.js'
import {
  WEDDING_FILM_SKILLS,
  buildWeddingSkillPrompt,
  encodeWeddingSkillSeg,
  getWeddingFilmSkill,
  parseWeddingSkillSeg,
  planWeddingSkillWindows,
  weddingSkillPosterUrl,
  weddingSkillVideoUrl,
  type WeddingFilmSkill,
  type WeddingSkillAspect,
} from '../data/wedding-film-skills.js'
import { getWeddingTemplate } from '../data/wedding-film-templates.js'
import {
  WEDDING_MUSIC_DISCLAIMER,
  WEDDING_MUSIC_DISCLAIMER_VERSION,
  WEDDING_MUSIC_LIBRARY,
  WEDDING_MUSIC_MODES,
  WEDDING_MUSIC_MODE_LABELS,
  getWeddingMusicTrack,
  normalizeWeddingMusicMode,
  weddingSkillMusicPrompt,
  type WeddingMusicMode,
} from '../data/wedding-film-music.js'
import { isApimartSunoConfigured, submitSunoGeneration, waitForSunoTask } from './apimart-suno.js'

const VIDEO_WAIT_MS = 18 * 60 * 1000
const POLL_MS = 4000
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_ROOT = path.resolve(__dirname, '../../..')
const STORAGE_ROOT = process.env.STORAGE_PATH || path.resolve(APP_ROOT, 'data/static')
const PREPARED_SKILLS_DIR = path.join(STORAGE_ROOT, 'wedding-film', 'skills')
const PREPARED_ASPECTS = new Set<WeddingSkillAspect>(['16:9', '9:16', '21:9'])

const runningOrders = new Set<number>()

type PreparedSegment = {
  index: number
  start_sec: number
  duration_sec: number
  path: string
  video_prompt: string
}

type PreparedSkill = {
  aspect: WeddingSkillAspect | null
  duration_sec: number
  segments: PreparedSegment[]
  /** 原片背景音乐，与片段同一时间轴 */
  music_path: string | null
}

const preparedCache = new Map<string, { mtimeMs: number; data: PreparedSkill | null }>()

/** 读取离线预处理结果；manifest 缺失或任一片段文件缺失时返回 null */
function loadPreparedSkill(skillId: string): PreparedSkill | null {
  const dir = path.join(PREPARED_SKILLS_DIR, skillId)
  const manifestAbs = path.join(dir, 'manifest.json')
  let stat: fs.Stats
  try {
    stat = fs.statSync(manifestAbs)
  } catch {
    return null
  }
  const cached = preparedCache.get(skillId)
  if (cached && cached.mtimeMs === stat.mtimeMs) return cached.data

  let data: PreparedSkill | null = null
  try {
    const raw = JSON.parse(fs.readFileSync(manifestAbs, 'utf8'))
    const rawSegments: any[] = Array.isArray(raw?.segments) ? raw.segments : []
    const segments = rawSegments
      .map((seg) => {
        const file = path.basename(String(seg?.file || ''))
        return {
          index: Number(seg?.index),
          start_sec: Number(seg?.start_sec) || 0,
          duration_sec: Number(seg?.duration_sec) || 0,
          file,
          path: `static/wedding-film/skills/${skillId}/${file}`,
          video_prompt: String(seg?.video_prompt || '').trim(),
        }
      })
      .filter((seg) => seg.index > 0 && seg.duration_sec > 0 && seg.file && fs.existsSync(path.join(dir, seg.file)))
      .sort((a, b) => a.index - b.index)
      .map(({ file: _file, ...seg }) => seg)
    if (segments.length && segments.length === rawSegments.length) {
      const aspect = PREPARED_ASPECTS.has(raw.aspect) ? raw.aspect as WeddingSkillAspect : null
      const total = segments.reduce((sum, seg) => sum + seg.duration_sec, 0)
      data = {
        aspect,
        duration_sec: Math.round((Number(raw.source_duration_sec) || total) * 10) / 10,
        segments,
        music_path: fs.existsSync(path.join(dir, 'music.m4a'))
          ? `static/wedding-film/skills/${skillId}/music.m4a`
          : null,
      }
    }
  } catch (err) {
    console.warn(`[wedding-film] manifest invalid ${skillId}:`, (err as Error)?.message || err)
  }
  preparedCache.set(skillId, { mtimeMs: stat.mtimeMs, data })
  return data
}

const ORDER_STATUS_LABEL: Record<string, string> = {
  queued: '排队中',
  running: '制作中',
  completed: '已完成',
  partial: '部分完成',
  refunded: '已退款',
  failed: '失败',
}

const SHOT_STATUS_LABEL: Record<string, string> = {
  pending: '等待',
  imaging: '定妆',
  video: '出片',
  completed: '完成',
  failed: '失败',
}

function isWeddingFilmKilled() {
  const value = String(process.env.WEDDING_FILM_ENABLED ?? '').trim().toLowerCase()
  return value === '0' || value === 'false' || value === 'off' || value === 'no'
}

/** 已对所有登录用户开放；设 WEDDING_FILM_ENABLED=0 可整体关闭 */
export function canUseWeddingFilm(_role: string | null | undefined) {
  return !isWeddingFilmKilled()
}

/** 样片原片须大于该秒数才可下单；计费时长也按该值封底 */
export const WEDDING_MIN_SOURCE_SEC = 15
export const WEDDING_QUALITIES = {
  standard: { label: '标清' },
  hd: { label: '高清' },
} as const
export type WeddingQuality = keyof typeof WEDDING_QUALITIES

export function normalizeWeddingQuality(raw: unknown): WeddingQuality {
  return String(raw || '').trim().toLowerCase() === 'hd' ? 'hd' : 'standard'
}

export function estimateSkillCredits(durationSec: number, segmentCount = 1, quality: WeddingQualityId = 'standard') {
  const sourceSec = Math.max(0, Number(durationSec) || 0)
  const settings = getWeddingFilmSettings()
  const quote = quoteWeddingPackage(sourceSec, quality, settings)
  return {
    source_duration_sec: Math.round(sourceSec * 10) / 10,
    duration_sec: Math.round(sourceSec),
    segment_count: Math.max(1, Math.round(Number(segmentCount) || 1)),
    credit_cost: quote.ok ? quote.credits : 0,
    yuan: quote.ok ? quote.yuan : 0,
    tier_max_sec: quote.tier_max_sec,
    quote_ok: quote.ok,
    quote_message: quote.message,
  }
}

function previewShot(segments: Array<{ path?: string; video_prompt?: string; duration_sec: number }>, maxSec: number) {
  const picked: typeof segments = []
  let acc = 0
  for (const seg of segments) {
    if (acc >= maxSec - 0.2) break
    picked.push(seg)
    acc += Number(seg.duration_sec) || 0
  }
  const used = picked.length ? picked : segments.slice(0, 1)
  return {
    index: 1,
    start_sec: 0,
    duration_sec: Math.min(maxSec, Math.max(4, Math.round(acc || maxSec))),
    path: used.map((item) => item.path).filter(Boolean).join('|'),
    video_prompt: used.map((item) => item.video_prompt).filter(Boolean).join('\n'),
  }
}

function skillSourceTooShort(durationSec: number) {
  return !(Number(durationSec) > getWeddingFilmSettings().min_source_sec)
}

function skillQuote(skill: WeddingFilmSkill) {
  const settings = getWeddingFilmSettings()
  const prepared = loadPreparedSkill(skill.id)
  const duration = prepared
    ? prepared.duration_sec
    : Math.max(1, Math.round(Number(skill.duration_sec) || settings.segment_max_sec))
  const segments = prepared
    ? prepared.segments.length
    : planWeddingSkillWindows(duration, settings.segment_max_sec).length
  const sd = estimateSkillCredits(duration, segments, 'standard')
  const hd = estimateSkillCredits(duration, segments, 'hd')
  const tooLong = !sd.quote_ok
  return {
    prepared: !!prepared,
    too_short: skillSourceTooShort(duration),
    too_long: tooLong,
    ...sd,
    sd_yuan: sd.yuan,
    hd_yuan: hd.yuan,
    sd_credits: sd.credit_cost,
    hd_credits: hd.credit_cost,
  }
}

function creatorSkillCards(settings: ReturnType<typeof getWeddingFilmSettings>) {
  return listListedCreatorWorks().map((work) => {
    const duration = Math.max(1, Number(work.duration_sec) || 30)
    const sd = estimateSkillCredits(duration, 1, 'standard')
    const hd = estimateSkillCredits(duration, 1, 'hd')
    return {
      id: `creator:${work.id}`,
      label: work.title,
      author: work.creator_name,
      summary: '创作者案例',
      tags: ['创作者'],
      aspect: '16:9',
      poster: '',
      video: work.public_url,
      prepared: true,
      too_short: skillSourceTooShort(duration),
      too_long: !sd.quote_ok,
      orderable: !skillSourceTooShort(duration),
      has_original_music: false,
      duration_sec: duration,
      segment_count: duration <= settings.segment_max_sec + 0.05 ? 1 : Math.ceil(duration / settings.segment_max_sec),
      sd_yuan: sd.yuan,
      hd_yuan: hd.yuan,
      yuan: sd.yuan,
      credit_cost: sd.credit_cost,
      creator: true,
    }
  })
}

export function weddingFilmMeta(role: string | null | undefined) {
  const settings = getWeddingFilmSettings()
  const open = canUseWeddingFilm(role) && settings.enabled
  return {
    enabled: open,
    admin_only: false,
    mode: 'package',
    credits_per_yuan: 100,
    min_source_sec: settings.min_source_sec,
    max_duration_sec: weddingMaxPackageSec(settings),
    qualities: [
      { id: 'standard', label: '标清' },
      { id: 'hd', label: '高清' },
    ],
    default_quality: 'standard',
    pricing: {
      tiers: settings.tiers,
      custom_sd_yuan_per_min: settings.custom_sd_yuan_per_min,
      custom_hd_yuan_per_min: settings.custom_hd_yuan_per_min,
      custom_max_minutes: settings.custom_max_minutes,
      note: weddingPricingNote(settings),
      service_contact: settings.service_contact,
    },
    uploads: [
      { id: 'groom', label: '新郎正脸照', required: true, hint: '正脸、五官无遮挡。脸以这张为准，服装跟样片走。' },
      { id: 'bride', label: '新娘正脸照', required: true, hint: '正脸、五官无遮挡。脸以这张为准，服装跟样片走。' },
    ],
    skills: [...WEDDING_FILM_SKILLS.map((skill) => {
      const quote = skillQuote(skill)
      return {
        id: skill.id,
        label: skill.label,
        author: skill.author,
        summary: skill.summary,
        tags: skill.tags,
        aspect: loadPreparedSkill(skill.id)?.aspect || skill.aspect,
        poster: weddingSkillPosterUrl(skill),
        video: weddingSkillVideoUrl(skill),
        prepared: quote.prepared,
        too_short: quote.too_short,
        too_long: quote.too_long,
        orderable: quote.prepared && !quote.too_short,
        has_original_music: !!loadPreparedSkill(skill.id)?.music_path,
        duration_sec: quote.source_duration_sec || quote.duration_sec,
        segment_count: (quote.source_duration_sec || quote.duration_sec) <= settings.segment_max_sec + 0.05
          ? 1
          : quote.segment_count,
        sd_yuan: quote.sd_yuan,
        hd_yuan: quote.hd_yuan,
        yuan: quote.sd_yuan,
        credit_cost: quote.sd_credits,
      }
    }), ...creatorSkillCards(settings)],
    music: {
      modes: WEDDING_MUSIC_MODES.map((id) => ({ id, label: WEDDING_MUSIC_MODE_LABELS[id] })),
      library: WEDDING_MUSIC_LIBRARY
        .filter((track) => isLocalMediaFile(track.path))
        .map((track) => ({ id: track.id, label: track.label, mood: track.mood, url: `/${track.path}` })),
      ai_available: isApimartSunoConfigured(),
      disclaimer: WEDDING_MUSIC_DISCLAIMER,
      disclaimer_version: WEDDING_MUSIC_DISCLAIMER_VERSION,
    },
    templates: [],
  }
}

function cleanName(raw: unknown, fallback: string) {
  const text = String(raw ?? '')
    .replace(/[\r\n\t{}<>]/g, '')
    .trim()
    .slice(0, 12)
  return text || fallback
}

async function assertPhotoPath(raw: unknown, label: string) {
  const rel = String(raw ?? '').trim().replace(/^\/+/, '')
  if (!rel || rel.includes('..') || rel.includes('\\')) {
    throw new Error(`${label}路径无效，请重新上传`)
  }
  if (!/^static\/uploads\/.+\.(jpg|jpeg|png|webp)$/i.test(rel)) {
    throw new Error(`${label}请使用 jpg、png 或 webp`)
  }
  const abs = await ensureLocalMediaPath(rel)
  if (!abs) throw new Error(`${label}文件不存在，请重新上传`)
  return rel
}

function publicError(err: unknown) {
  const text = String((err as { message?: string })?.message || err || '生成失败')
    .replace(/Seedance|spark[_\s-]?hub|API Key|doubao_/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  return text.slice(0, 180) || '生成失败'
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const LOCAL_VIDEO_WAIT_MS = 3 * 60 * 1000

function isLocalMediaFile(raw: string | null | undefined) {
  const rel = String(raw || '').trim()
  if (!rel || /^https?:\/\//i.test(rel)) return false
  const abs = resolveMediaFilePath(rel)
  return !!abs && fs.existsSync(abs)
}
const isLocalVideoFile = isLocalMediaFile

/**
 * 上游完成时任务先记远程网址、再后台下载到本地，拼接只能用本地文件：
 * 先等后台下载写入 local_path，等不到就自己下载。
 */
async function ensureLocalShotVideo(shot: ReturnType<typeof loadShots>[number]): Promise<string | null> {
  if (isLocalVideoFile(shot.videoPath)) return String(shot.videoPath)
  // 本地已清理 → 先尝试从 OSS 拉回
  const fromOss = await ensureLocalMediaPath(String(shot.videoPath || ''))
  if (fromOss) return String(shot.videoPath)
  const started = Date.now()
  while (shot.videoGenerationId && Date.now() - started < LOCAL_VIDEO_WAIT_MS) {
    const [row] = db.select({ localPath: schema.videoGenerations.localPath })
      .from(schema.videoGenerations)
      .where(eq(schema.videoGenerations.id, shot.videoGenerationId))
      .all()
    if (isLocalVideoFile(row?.localPath)) {
      patchShot(shot.id, { videoPath: row!.localPath })
      return row!.localPath!
    }
    await sleep(POLL_MS)
  }
  const remote = String(shot.videoPath || '').trim()
  if (!/^https?:\/\//i.test(remote)) return null
  try {
    const local = await downloadFile(remote, 'videos', { syncOss: false })
    patchShot(shot.id, { videoPath: local })
    return local
  } catch (err) {
    console.warn(`[wedding-film] shot #${shot.id} download failed:`, publicError(err))
    return null
  }
}

async function runLocalMedia(title: string, spec: {
  op: string
  sources: string[]
  start_sec?: number
  duration_sec?: number
  loop?: boolean
  times?: number[]
  output_dir?: string
  output_name?: string
}) {
  const id = enqueueFfmpegOp({ title, spec })
  return String(await waitFfmpegLanJob(id, 45 * 60 * 1000) || '')
}

function assertLocalResult(raw: string) {
  const rel = raw.replace(/^\/+/, '')
  if (!rel.startsWith('static/') || !isLocalMediaFile(rel)) throw new Error('本地处理没有返回文件')
  return rel
}

async function generateSkillAiMusic(skillId: string): Promise<string> {
  const { taskId } = await submitSunoGeneration({ prompt: weddingSkillMusicPrompt(skillId), instrumental: true })
  const clips = await waitForSunoTask(taskId, { timeoutMs: 12 * 60_000 })
  const url = clips.find((clip) => clip.audio_url)?.audio_url
  if (!url) throw new Error('AI 配乐没有返回音轨')
  return downloadFile(url, 'music', { syncOss: false })
}

/** 解析本单配乐文件；失败时返回原因，成片退回无声版 */
async function resolveOrderMusic(order: NonNullable<ReturnType<typeof loadOrder>>): Promise<{ rel: string | null; loop: boolean; note: string | null }> {
  const mode = normalizeWeddingMusicMode(order.musicMode)
  if (mode === 'none') return { rel: null, loop: false, note: null }
  try {
    let rel: string | null = null
    if (mode === 'original') rel = loadPreparedSkill(order.templateId)?.music_path || null
    if (mode === 'library') rel = getWeddingMusicTrack(order.musicTrack)?.path || null
    if (mode === 'ai') {
      rel = order.musicTrack && isLocalMediaFile(order.musicTrack)
        ? order.musicTrack
        : await generateSkillAiMusic(order.orderMode === 'custom' ? 'custom' : order.templateId)
      db.update(schema.weddingFilmOrders).set({ musicTrack: rel, updatedAt: now() })
        .where(eq(schema.weddingFilmOrders.id, order.id)).run()
    }
    if (!rel || !isLocalMediaFile(rel)) throw new Error('配乐文件不存在')
    return { rel, loop: mode !== 'original', note: null }
  } catch (err) {
    console.warn(`[wedding-film] music skipped #${order.id}:`, publicError(err))
    return { rel: null, loop: false, note: `${WEDDING_MUSIC_MODE_LABELS[mode]}没有成功，已交付无声版` }
  }
}

/** 拼接 + 配乐都交给本地机器，返回成片相对路径 */
async function buildWeddingFilmOutput(
  order: NonNullable<ReturnType<typeof loadOrder>>,
  localPaths: string[],
) {
  if (!localPaths.length) return { outputPath: null, note: null }
  let videoRel = localPaths[0]
  if (localPaths.length > 1) {
    videoRel = assertLocalResult(await runLocalMedia('婚礼成片拼接', {
      op: 'concat',
      sources: localPaths,
      output_dir: 'wedding-film',
      output_name: `order-${order.id}-video.mp4`,
    }))
  }
  const music = await resolveOrderMusic(order)
  let note = music.note
  let output = videoRel
  if (music.rel) {
    try {
      output = assertLocalResult(await runLocalMedia('婚礼成片配乐', {
        op: 'mux',
        sources: [videoRel, music.rel],
        loop: music.loop,
        output_dir: 'wedding-film',
        output_name: `order-${order.id}.mp4`,
      }))
    } catch (err) {
      console.warn(`[wedding-film] mux failed #${order.id}:`, publicError(err))
      note = '配乐没有合成成功，已交付无声版'
      output = videoRel
    }
  }
  await ensureOrderPoster(order.id, output).catch(() => null)
  return { outputPath: output, note }
}

function orderPosterRel(orderId: number) {
  return `static/wedding-film/order-${orderId}.jpg`
}

/** 成片封面：抽一帧交给本地机器，列表只显示这张图 */
async function ensureOrderPoster(orderId: number, videoRel: string) {
  const posterAbs = path.join(STORAGE_ROOT, 'wedding-film', `order-${orderId}.jpg`)
  if (fs.existsSync(posterAbs)) return
  if (!(await ensureLocalMediaPath(videoRel))) return
  const raw = await runLocalMedia('婚礼成片封面', {
    op: 'frames',
    sources: [videoRel],
    times: [1.2],
  })
  const parsed = JSON.parse(raw) as { frames?: Array<{ path?: string }> }
  const frame = String(parsed?.frames?.[0]?.path || '')
  const frameAbs = await ensureLocalMediaPath(frame)
  if (!frameAbs) return
  fs.mkdirSync(path.dirname(posterAbs), { recursive: true })
  fs.copyFileSync(frameAbs, posterAbs)
}

function buildCustomShotPrompt(story: string, index: number, total: number) {
  return [
    `这是一部婚礼微电影的第 ${index}/${total} 段，按剧情顺序往下拍。`,
    `剧情：${story}`,
    '用@图片1作为新郎正脸，用@图片2作为新娘正脸，五官必须是照片里的人。',
    '人物站在真实场景里，能看到墙、地面和纵深。不要纯色背景，不要棚拍空底。',
    '不要字幕，不要水印，不要花字，不要画面文字。',
  ].join('')
}

export async function createWeddingFilmOrder(input: {
  userId: number
  role: string
  templateId: string
  groomPhoto: unknown
  bridePhoto: unknown
  groomName?: unknown
  brideName?: unknown
  musicMode?: unknown
  musicTrack?: unknown
  musicDisclaimerAccepted?: unknown
  quality?: unknown
  orderMode?: unknown
  story?: unknown
  minutes?: unknown
  packageSpan?: unknown
  couponCode?: unknown
}) {
  const settings = getWeddingFilmSettings()
  if (!canUseWeddingFilm(input.role) || !settings.enabled) {
    throw new Error('婚礼微电影暂时关闭，本次不会扣积分')
  }
  const orderMode = String(input.orderMode || 'skill').trim() === 'custom' ? 'custom' : 'skill'
  if (orderMode === 'custom') throw new Error('定制剧情请联系客服，不在页面上填写')
  const skillId = String(input.templateId || '').trim()
  const creatorWork = orderMode === 'skill' && skillId.startsWith('creator:')
    ? getListedCreatorWork(Number(skillId.slice('creator:'.length)))
    : null
  const skill = orderMode === 'skill'
    ? (creatorWork
      ? {
          id: skillId,
          label: creatorWork.title,
          author: creatorWork.creator_name,
          summary: '创作者案例',
          aspect: '16:9' as const,
        }
      : getWeddingFilmSkill(skillId))
    : null
  if (orderMode === 'skill' && !skill) throw new Error('请先在下方样片里选择一部')
  const groomPhoto = await assertPhotoPath(input.groomPhoto, '新郎照片')
  const bridePhoto = await assertPhotoPath(input.bridePhoto, '新娘照片')
  if (groomPhoto === bridePhoto) throw new Error('新郎和新娘请各传一张照片')
  const groomName = cleanName(input.groomName, '新郎')
  const brideName = cleanName(input.brideName, '新娘')

  const prepared = creatorWork
    ? {
        duration_sec: creatorWork.duration_sec,
        aspect: '16:9',
        music_path: null as string | null,
        segments: [{
          index: 1,
          start_sec: 0,
          duration_sec: creatorWork.duration_sec,
          path: creatorWork.video_path,
          video_prompt: '复刻这条创作者案例的场景和节奏，换成照片里的人。画面不要出现任何字幕。',
        }],
      }
    : (skill ? loadPreparedSkill(skill.id) : null)
  if (orderMode === 'skill' && !prepared) throw new Error(`样片「${skill!.label}」还在准备中，暂时不能下单，请先换一条`)
  const story = String(input.story || '').replace(/[\u0000-\u0008]/g, '').trim()
  if (orderMode === 'custom' && story.length < 20) throw new Error('请把定制剧情写清楚，至少 20 个字')
  if (orderMode === 'custom' && story.length > 800) throw new Error('定制剧情请控制在 800 字以内')

  const musicMode: WeddingMusicMode = normalizeWeddingMusicMode(input.musicMode)
  let musicTrack: string | null = null
  if (musicMode === 'original' && !prepared?.music_path) {
    throw new Error('这条样片没有可用的原片音乐，请换一种配乐方式')
  }
  if (musicMode === 'library') {
    const track = getWeddingMusicTrack(input.musicTrack)
    if (!track || !isLocalMediaFile(track.path)) throw new Error('请选择一首内置背景音乐')
    musicTrack = track.id
  }
  if (musicMode === 'ai' && !isApimartSunoConfigured()) {
    throw new Error('AI 配乐暂不可用，请换一种配乐方式')
  }
  const disclaimerAccepted = input.musicDisclaimerAccepted === true
    || input.musicDisclaimerAccepted === 'true'
    || input.musicDisclaimerAccepted === 1
  if (musicMode !== 'none' && !disclaimerAccepted) {
    throw new Error('选择背景音乐前，请先阅读并勾选同意音乐版权声明')
  }
  const quality = normalizeWeddingQuality(input.quality)
  const previewMax = settings.tiers.find((tier) => tier.max_sec <= 30.05)?.max_sec || settings.segment_max_sec
  const preview = String(input.packageSpan || '').trim() === 'preview30'
  const customQuote = orderMode === 'custom' && !preview
    ? quoteWeddingCustom(Number(input.minutes) || 1, quality, settings)
    : null
  const requestedSec = orderMode === 'custom'
    ? Math.max(1, Math.round(Number(input.minutes) || 1)) * 60
    : prepared!.duration_sec
  const totalSec = customQuote ? customQuote.duration_sec : requestedSec
  if (orderMode === 'skill' && skillSourceTooShort(totalSec)) {
    throw new Error(`样片原片约 ${Math.round(totalSec)} 秒，须大于 ${settings.min_source_sec} 秒，请换更长的样片`)
  }
  const billedSec = preview ? Math.min(totalSec, previewMax) : totalSec
  const packageQuote = (orderMode === 'skill' || preview)
    ? quoteWeddingPackage(preview ? previewMax : billedSec, quality, settings)
    : null
  if (packageQuote && !packageQuote.ok) throw new Error(packageQuote.message)
  const segments = prepared?.segments || planWeddingSkillWindows(totalSec, settings.segment_max_sec).map((item) => ({
    index: item.index,
    start_sec: item.start_sec,
    duration_sec: item.duration_sec,
    path: '',
    video_prompt: '',
  }))
  const aspect = prepared?.aspect || skill?.aspect || '16:9'
  const direct = (preview || (orderMode === 'skill' && totalSec <= settings.segment_max_sec + 0.05)) && segments.length > 0
  const shotSegments = preview
    ? [previewShot(segments, previewMax)]
    : direct
    ? [{
        index: 1,
        start_sec: 0,
        duration_sec: Math.min(settings.segment_max_sec, Math.max(4, Math.round(totalSec))),
        path: segments.map((item) => item.path).filter(Boolean).join('|'),
        video_prompt: segments.map((item) => item.video_prompt).filter(Boolean).join('\n'),
      }]
    : segments
  const listYuan = customQuote ? customQuote.yuan : packageQuote!.yuan
  const usesPreviewTier = preview || billedSec <= previewMax + 0.05
  const coupon = quoteExperienceCoupon({
    code: input.couponCode,
    userId: input.userId,
    product: 'wedding',
    preview30: usesPreviewTier,
    priceYuan: listYuan,
  })
  const agent = applyAgentDiscount(input.userId, coupon.payable)
  const priceYuan = agent.yuan
  const creditCost = priceYuan * CREDITS_PER_YUAN
  const action = CREDIT_ACTIONS.WEDDING_FILM_SKILL
  const ts = now()

  const inserted = db.insert(schema.weddingFilmOrders).values({
    userId: input.userId,
    templateId: skill?.id || 'custom',
    orderMode,
    storyText: orderMode === 'custom' ? story : null,
    priceYuan,
    packageSpan: preview ? 'preview30' : 'full',
    couponId: coupon.couponId,
    creatorWorkId: creatorWork?.id || null,
    listPriceYuan: listYuan,
    groomName,
    brideName,
    groomPhoto,
    bridePhoto,
    status: 'queued',
    creditAction: action,
    creditCost: 0,
    musicMode,
    musicTrack,
    musicDisclaimerAt: musicMode !== 'none' ? `${ts}|v${WEDDING_MUSIC_DISCLAIMER_VERSION}` : null,
    quality,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const orderId = Number(inserted.lastInsertRowid)

  for (const seg of shotSegments) {
    const endSec = Math.round((seg.start_sec + seg.duration_sec) * 10) / 10
    const label = skill?.label || '定制剧情'
    db.insert(schema.weddingFilmShots).values({
      orderId,
      shotIndex: seg.index,
      era: shotSegments.length === 1 ? (aspect === '9:16' ? '竖屏' : '横屏') : `第${seg.index}段`,
      title: shotSegments.length === 1 ? label : `${label} · ${seg.start_sec}-${endSec}s`,
      narration: skill ? `${skill.author} · ${skill.summary}` : story.slice(0, 180),
      imagePrompt: encodeWeddingSkillSeg(seg.start_sec, seg.duration_sec),
      stillPath: seg.path || null,
      videoPrompt: skill
        ? buildWeddingSkillPrompt(seg.video_prompt)
        : buildCustomShotPrompt(story, seg.index, segments.length),
      status: 'pending',
      createdAt: ts,
      updatedAt: ts,
    }).run()
  }

  if (coupon.couponId) consumeExperienceCoupon(coupon.couponId)
  const charge = chargeCredits(input.userId, action, {
    flatCost: creditCost,
    summary: '婚礼微电影',
    resourceType: 'wedding_film_order',
    resourceId: orderId,
    metadata: {
      skill_id: skill?.id || 'custom',
      mode: orderMode,
      quality,
      price_yuan: priceYuan,
      source_duration_sec: totalSec,
      segment_count: shotSegments.length,
    },
  })
  if (!charge.ok) {
    if (coupon.couponId) releaseExperienceCoupon(coupon.couponId)
    db.delete(schema.weddingFilmShots).where(eq(schema.weddingFilmShots.orderId, orderId)).run()
    db.delete(schema.weddingFilmOrders).where(eq(schema.weddingFilmOrders.id, orderId)).run()
    throw new Error(charge.message || '积分不足')
  }
  if (creatorWork) {
    recordCreatorUse({
      workId: creatorWork.id,
      buyerUserId: input.userId,
      orderKind: 'wedding',
      orderId: String(orderId),
      paidYuan: priceYuan,
    })
  }

  db.update(schema.weddingFilmOrders).set({
    creditCost: charge.cost,
    creditTransactionId: charge.transactionId ?? null,
    updatedAt: now(),
  }).where(eq(schema.weddingFilmOrders.id, orderId)).run()

  void processWeddingFilmOrder(orderId)
  return getWeddingFilmOrder(orderId, input.userId)
}

function loadOrder(orderId: number) {
  const [row] = db.select().from(schema.weddingFilmOrders)
    .where(eq(schema.weddingFilmOrders.id, orderId)).all()
  return row || null
}

function loadShots(orderId: number) {
  return db.select().from(schema.weddingFilmShots)
    .where(eq(schema.weddingFilmShots.orderId, orderId))
    .orderBy(asc(schema.weddingFilmShots.shotIndex))
    .all()
}

function patchShot(id: number, patch: Partial<typeof schema.weddingFilmShots.$inferInsert>) {
  db.update(schema.weddingFilmShots).set({ ...patch, updatedAt: now() })
    .where(eq(schema.weddingFilmShots.id, id)).run()
}

async function waitGeneration(
  read: () => { status: string | null; errorMsg: string | null; donePath: string | null } | null,
  timeoutMs: number,
  label: string,
) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const row = read()
    if (!row) throw new Error(`${label}记录丢失`)
    const status = String(row.status || '').toLowerCase()
    if (status === 'completed' || status === 'succeeded' || status === 'success') {
      if (!row.donePath) throw new Error(`${label}完成但没有文件`)
      return row.donePath
    }
    if (status === 'failed' || status === 'cancelled' || status === 'canceled' || status === 'expired') {
      throw new Error(row.errorMsg || `${label}失败`)
    }
    await sleep(POLL_MS)
  }
  return null
}

function readVideo(id: number) {
  const [row] = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.id, id)).all()
  if (!row) return null
  return {
    status: row.status,
    errorMsg: row.errorMsg,
    donePath: row.localPath || row.videoUrl || row.minioUrl || null,
  }
}

async function submitWeddingClip(
  order: NonNullable<ReturnType<typeof loadOrder>>,
  shot: ReturnType<typeof loadShots>[number],
  refVideoPath: string | null,
  durationSec: number,
  aspect: string,
) {
  const settings = getWeddingFilmSettings()
  assertJimengSessionConfigured()
  const quality = normalizeWeddingQuality(order.quality)
  const route = resolveFilmJimengRoute(settings, quality)
  const contentRefs: Array<{ type: 'image' | 'video'; url: string; role: 'reference_image' | 'reference_video'; label: string }> = [
    { type: 'image', url: order.groomPhoto, role: 'reference_image', label: '新郎' },
    { type: 'image', url: order.bridePhoto, role: 'reference_image', label: '新娘' },
  ]
  if (refVideoPath) {
    contentRefs.push({ type: 'video', url: refVideoPath, role: 'reference_video', label: `段${shot.shotIndex}` })
  }
  const params = {
    prompt: shot.videoPrompt || buildWeddingSkillPrompt(),
    provider: 'jimeng_web' as const,
    model: route.model,
    referenceMode: 'multiple' as const,
    imageUrl: order.groomPhoto,
    referenceImageUrls: [order.groomPhoto, order.bridePhoto],
    contentRefs,
    duration: resolveJimengBillingSeconds(route.model, durationSec),
    aspectRatio: aspect,
    resolution: route.resolution,
    jimengSessionId: route.jimengSessionId,
    jimengLockSession: route.jimengLockSession,
    studioHideMark: 'wedding_film',
    userId: order.userId,
    submitGraceSeconds: 0,
  }
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await generateVideo(params)
    } catch (err) {
      const limited = err instanceof VideoSubmitRateLimitError
        || /提交过于频繁/.test(String((err as { message?: string })?.message || err))
      if (!limited || attempt >= 3) throw err
      const waitSec = err instanceof VideoSubmitRateLimitError ? err.retryAfterSec + 1 : 61
      await sleep(waitSec * 1000)
    }
  }
  throw new Error('出片提交失败')
}

async function runSkillShot(
  order: NonNullable<ReturnType<typeof loadOrder>>,
  shot: ReturnType<typeof loadShots>[number],
) {
  if (shot.status === 'completed' && shot.videoPath) return 'completed' as const
  const custom = order.orderMode === 'custom' || order.templateId === 'custom'
  const creatorId = !custom && order.templateId.startsWith('creator:')
    ? Number(order.templateId.slice('creator:'.length))
    : 0
  const creatorWork = creatorId ? getListedCreatorWork(creatorId) : null
  const skill = custom ? null : (creatorWork
    ? { id: order.templateId, aspect: '16:9' as const }
    : getWeddingFilmSkill(order.templateId))
  if (!custom && !skill) throw new Error('订单对应的样片已下线')

  let videoId = shot.videoGenerationId
  if (!videoId) {
    patchShot(shot.id, { status: 'video', errorMsg: null })
    const settings = getWeddingFilmSettings()
    const seg = parseWeddingSkillSeg(shot.imagePrompt) || {
      start_sec: 0,
      duration_sec: settings.segment_max_sec,
    }
    let refPath = custom ? null : (shot.stillPath || null)
    let durationSec = Math.max(4, Math.min(settings.segment_max_sec, Math.round(seg.duration_sec)))
    const remote = !!refPath && /^https?:/i.test(refPath)
    if (refPath?.includes('|') && !remote) {
      const sources = refPath.split('|').map((item) => item.trim()).filter(Boolean)
      refPath = sources.length <= 1
        ? (sources[0] || null)
        : assertLocalResult(await runLocalMedia('婚礼样片合并', {
          op: 'concat',
          sources,
          output_dir: 'wedding-film/refs',
          output_name: `order-${order.id}-direct.mp4`,
        }))
    }
    if (!custom && !refPath) {
      if (creatorWork) throw new Error('创作者案例文件缺失')
      const prepared = loadPreparedSkill(skill!.id)?.segments.find((item) => item.index === shot.shotIndex)
      if (!prepared) throw new Error('样片片段缺失，请联系管理员重新预处理')
      refPath = prepared.path
    }
    if (refPath && !remote && seg.duration_sec > settings.segment_max_sec + 0.2) {
      refPath = assertLocalResult(await runLocalMedia('婚礼样片裁切', {
        op: 'cut',
        sources: [refPath],
        start_sec: 0,
        duration_sec: settings.segment_max_sec,
        output_dir: 'wedding-film/refs',
        output_name: `order-${order.id}-shot-${shot.shotIndex}.mp4`,
      }))
      durationSec = settings.segment_max_sec
    }
    if (refPath && !remote) {
      const blurred = await ensureRemakeRefNoBurntSubtitles(refPath).catch(() => ({ path: refPath!, blurred: false }))
      refPath = blurred.path
      patchShot(shot.id, { stillPath: refPath })
    }
    const aspect = skill
      ? (loadPreparedSkill(skill.id)?.aspect || skill.aspect)
      : '16:9'
    videoId = await submitWeddingClip(order, shot, refPath, durationSec, aspect)
    patchShot(shot.id, { videoGenerationId: videoId, status: 'video' })
  }

  const videoPath = await waitGeneration(() => readVideo(videoId!), VIDEO_WAIT_MS, '成片')
  if (!videoPath) return 'running' as const
  patchShot(shot.id, { videoPath, status: 'completed', errorMsg: null })
  return 'completed' as const
}

async function settleOrder(orderId: number) {
  const order = loadOrder(orderId)
  if (!order) return
  const shots = loadShots(orderId)
  const inFlight = shots.some((shot) => shot.status === 'pending' || shot.status === 'imaging' || shot.status === 'video')
  const completed = shots.filter((shot) => shot.status === 'completed' && shot.videoPath)
  if (inFlight) {
    db.update(schema.weddingFilmOrders).set({ status: 'running', updatedAt: now() })
      .where(eq(schema.weddingFilmOrders.id, orderId)).run()
    return
  }
  if (completed.length === 0) {
    if (order.creditTransactionId) {
      refundCreditTransaction(order.creditTransactionId, {
        summary: '婚礼微电影',
        resourceType: 'wedding_film_order',
        resourceId: orderId,
      })
    }
    releaseExperienceCoupon(order.couponId)
    voidCreatorRevenue('wedding', String(orderId))
    db.update(schema.weddingFilmOrders).set({
      status: 'refunded',
      errorMsg: '没有生成成功，积分已退回',
      completedAt: now(),
      updatedAt: now(),
    }).where(eq(schema.weddingFilmOrders.id, orderId)).run()
    return
  }

  let outputPath = order.outputPath
  let musicNote: string | null = order.musicNote
  if (!outputPath) {
    const ordered = [...completed].sort((a, b) => a.shotIndex - b.shotIndex)
    const locals: string[] = []
    for (const shot of ordered) {
      const local = await ensureLocalShotVideo(shot)
      if (local) locals.push(local)
    }
    try {
      if (locals.length) {
        const built = await buildWeddingFilmOutput(order, locals)
        outputPath = built.outputPath
        musicNote = built.note
      }
    } catch (err) {
      console.warn(`[wedding-film] concat failed #${orderId}:`, publicError(err))
      outputPath = locals[0] || null
      musicNote = '成片拼接没有完成，已保留成功的一段'
    }
  }

  const failedCount = shots.length - completed.length
  let partialNote = ''
  if (failedCount > 0 && order.creditTransactionId && (order.creditCost || 0) > 0) {
    const amount = Math.floor((order.creditCost || 0) * failedCount / shots.length)
    if (amount > 0) {
      const refunded = refundCreditTransaction(order.creditTransactionId, {
        summary: '婚礼微电影',
        resourceType: 'wedding_film_order',
        resourceId: orderId,
        amount,
        metadata: { partial: true, failed_segments: failedCount },
      })
      const yuan = Math.round((refunded?.cost || amount) / 100)
      partialNote = `有 ${failedCount} 段没有做成，已退回 ${yuan} 元。成功的部分已保留。`
    }
  }

  db.update(schema.weddingFilmOrders).set({
    status: completed.length === shots.length ? 'completed' : 'partial',
    outputPath,
    musicNote,
    errorMsg: completed.length === shots.length ? null : partialNote,
    completedAt: now(),
    updatedAt: now(),
  }).where(eq(schema.weddingFilmOrders.id, orderId)).run()
}

export async function processWeddingFilmOrder(orderId: number) {
  if (isWeddingFilmKilled()) return
  if (runningOrders.has(orderId)) return
  runningOrders.add(orderId)
  try {
    const order = loadOrder(orderId)
    if (!order || order.status === 'completed' || order.status === 'refunded') return
    db.update(schema.weddingFilmOrders).set({ status: 'running', updatedAt: now() })
      .where(eq(schema.weddingFilmOrders.id, orderId)).run()
    const shots = loadShots(orderId)
    const isCustom = order.orderMode === 'custom' || order.templateId === 'custom'
    const isSkill = isCustom || order.templateId.startsWith('creator:') || !!getWeddingFilmSkill(order.templateId)
    for (const shot of shots) {
      if (shot.status === 'completed' && shot.videoPath) continue
      if (shot.status === 'failed') continue
      try {
        if (!isSkill) {
          patchShot(shot.id, {
            status: 'failed',
            errorMsg: '旧版模板已停用，请重新提交',
          })
          continue
        }
        const result = await runSkillShot(order, shot)
        if (result === 'running') break
      } catch (err) {
        patchShot(shot.id, { status: 'failed', errorMsg: publicError(err) })
      }
    }
    await settleOrder(orderId)
  } catch (err) {
    console.error(`[wedding-film] order #${orderId} failed:`, err)
    const order = loadOrder(orderId)
    if (order && order.status !== 'refunded' && order.status !== 'completed') {
      const done = loadShots(orderId).some((shot) => shot.status === 'completed' && shot.videoPath)
      if (!done && order.creditTransactionId) {
        refundCreditTransaction(order.creditTransactionId, {
          summary: '婚礼微电影',
          resourceType: 'wedding_film_order',
          resourceId: orderId,
        })
      }
      if (!done) {
        releaseExperienceCoupon(order.couponId)
        voidCreatorRevenue('wedding', String(orderId))
      }
      db.update(schema.weddingFilmOrders).set({
        status: done ? 'failed' : 'refunded',
        errorMsg: done ? publicError(err) : '没有生成成功，积分已退回',
        updatedAt: now(),
      }).where(eq(schema.weddingFilmOrders.id, orderId)).run()
    }
  } finally {
    runningOrders.delete(orderId)
  }
}

export function resumeWeddingFilmOrders() {
  if (isWeddingFilmKilled()) return
  const rows = db.select({ id: schema.weddingFilmOrders.id }).from(schema.weddingFilmOrders)
    .where(inArray(schema.weddingFilmOrders.status, ['queued', 'running']))
    .all()
  for (const row of rows) void processWeddingFilmOrder(row.id)

  const unmerged = db.select({ id: schema.weddingFilmOrders.id }).from(schema.weddingFilmOrders)
    .where(and(
      eq(schema.weddingFilmOrders.status, 'completed'),
      isNull(schema.weddingFilmOrders.outputPath),
    ))
    .all()
  for (const row of unmerged) {
    if (loadShots(row.id).length > 1) void settleOrder(row.id).catch(() => {})
  }

  const merged = db.select({
    id: schema.weddingFilmOrders.id,
    outputPath: schema.weddingFilmOrders.outputPath,
  }).from(schema.weddingFilmOrders)
    .where(eq(schema.weddingFilmOrders.status, 'completed'))
    .all()
  for (const row of merged) {
    if (row.outputPath) void ensureOrderPoster(row.id, row.outputPath).catch(() => {})
  }
}

function serializeOrder(order: NonNullable<ReturnType<typeof loadOrder>>) {
  const skill = getWeddingFilmSkill(order.templateId)
  const legacy = getWeddingTemplate(order.templateId)
  const shots = loadShots(order.id)
  return {
    id: order.id,
    template_id: order.templateId,
    skill_id: skill?.id || null,
    template_label: order.orderMode === 'custom' || order.templateId === 'custom'
      ? '定制剧情'
      : (skill?.label || legacy?.label || order.templateId),
    skill_author: skill?.author || null,
    groom_name: order.groomName,
    bride_name: order.brideName,
    groom_photo: order.groomPhoto,
    bride_photo: order.bridePhoto,
    status: order.status,
    status_label: ORDER_STATUS_LABEL[order.status || ''] || order.status,
    credit_cost: order.creditCost,
    output_path: order.outputPath,
    output_poster: order.outputPath && isLocalMediaFile(orderPosterRel(order.id)) ? orderPosterRel(order.id) : null,
    error_msg: order.errorMsg,
    music_mode: normalizeWeddingMusicMode(order.musicMode),
    music_label: WEDDING_MUSIC_MODE_LABELS[normalizeWeddingMusicMode(order.musicMode)],
    music_track_label: getWeddingMusicTrack(order.musicTrack)?.label || null,
    music_note: order.musicNote,
    quality: normalizeWeddingQuality(order.quality),
    order_mode: order.orderMode === 'custom' ? 'custom' : 'skill',
    price_yuan: order.priceYuan || Math.round((order.creditCost || 0) / 100),
    quality_label: normalizeWeddingQuality(order.quality) === 'hd' ? '高清' : '标清',
    created_at: order.createdAt,
    completed_at: order.completedAt,
    shot_count: shots.length,
    shots: shots.map((shot) => ({
      index: shot.shotIndex,
      era: shot.era,
      title: shot.title,
      narration: shot.narration,
      status: shot.status,
      status_label: SHOT_STATUS_LABEL[shot.status || ''] || shot.status,
      still_path: shot.stillPath,
      video_path: shot.videoPath,
      error_msg: shot.errorMsg,
    })),
  }
}

export function getWeddingFilmOrder(orderId: number, userId: number) {
  const order = loadOrder(orderId)
  if (!order || order.userId !== userId) return null
  return serializeOrder(order)
}

export function listWeddingFilmOrders(userId: number) {
  const rows = db.select().from(schema.weddingFilmOrders)
    .where(and(eq(schema.weddingFilmOrders.userId, userId)))
    .orderBy(desc(schema.weddingFilmOrders.id))
    .limit(20)
    .all()
  return rows.map((row) => serializeOrder(row))
}
