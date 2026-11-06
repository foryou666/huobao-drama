/**
 * 婚礼微电影。
 * 管理员可测试。普通用户关闭。WEDDING_FILM_ENABLED=0 可整体关掉。
 * 流程：选样片 Skill → 两张正脸照 → 通道10 参考视频复刻。
 * 样片已离线切成 ≤15s 片段并写好逐段文字分镜，下单只引用预处理结果；全部成功后拼接。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import ffmpeg from 'fluent-ffmpeg'
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { resolveMediaFilePath } from '../utils/media-path.js'
import { ensureFfmpegConfigured } from '../utils/ffmpeg-path.js'
import { downloadFile } from '../utils/storage.js'
import { chargeCredits, refundCreditTransaction } from './credits.js'
import { generateVideo } from './video-generation.js'
import { SPARK_HUB_VIDEO_MODELS, normalizeSparkHubDuration } from '../constants/spark-hub.js'
import { assertSparkHubApiKey, findSparkHubVideoConfig } from '../utils/spark-hub-video-options.js'
import { VideoSubmitRateLimitError } from '../utils/video-submit-dedup.js'
import { CREDIT_ACTIONS, CREDITS_PER_YUAN } from '../constants/credit-actions.js'
import {
  remakeSurchargeCredits,
  remakeVideoCredits,
} from './viral-remake.js'
import {
  WEDDING_FILM_SKILLS,
  WEDDING_SKILL_SEGMENT_MAX_SEC,
  WEDDING_SKILL_TOTAL_MAX_SEC,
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

export function canUseWeddingFilm(role: string | null | undefined) {
  if (isWeddingFilmKilled()) return false
  return role === 'admin'
}

/** 按时长 + 段数计费：每秒 1 元 + 每段服务费 10 元 */
export function estimateSkillCredits(durationSec: number, segmentCount = 1) {
  const sec = Math.max(4, Math.round(Number(durationSec) || 4))
  const segments = Math.max(1, Math.round(Number(segmentCount) || 1))
  const video = remakeVideoCredits(sec)
  const surcharge = remakeSurchargeCredits() * segments
  return {
    duration_sec: sec,
    segment_count: segments,
    video_credits: video,
    surcharge_credits: surcharge,
    credit_cost: video + surcharge,
    yuan: Math.round((video + surcharge) / CREDITS_PER_YUAN),
  }
}

function skillQuote(skill: WeddingFilmSkill) {
  const prepared = loadPreparedSkill(skill.id)
  if (prepared) {
    return {
      prepared: true,
      ...estimateSkillCredits(prepared.duration_sec, prepared.segments.length),
    }
  }
  const duration = Math.max(1, Math.round(Number(skill.duration_sec) || WEDDING_SKILL_SEGMENT_MAX_SEC))
  const windows = planWeddingSkillWindows(duration, WEDDING_SKILL_SEGMENT_MAX_SEC)
  return {
    prepared: false,
    ...estimateSkillCredits(duration, windows.length),
  }
}

export function weddingFilmMeta(role: string | null | undefined) {
  return {
    enabled: canUseWeddingFilm(role),
    admin_only: true,
    mode: 'skill_remake_segments',
    credits_per_yuan: CREDITS_PER_YUAN,
    segment_max_sec: WEDDING_SKILL_SEGMENT_MAX_SEC,
    max_duration_sec: WEDDING_SKILL_TOTAL_MAX_SEC,
    model: SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST,
    resolution: '480p',
    pricing: {
      yuan_per_sec: 1,
      surcharge_yuan_per_segment: 10,
      note: '超过 15 秒会自动切段复刻再拼接；按样片全长计费，每段另加 10 元服务费。',
    },
    uploads: [
      { id: 'groom', label: '新郎正脸照', required: true, hint: '正脸、五官无遮挡。脸以这张为准，服装跟样片走。' },
      { id: 'bride', label: '新娘正脸照', required: true, hint: '正脸、五官无遮挡。脸以这张为准，服装跟样片走。' },
    ],
    skills: WEDDING_FILM_SKILLS.map((skill) => {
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
        has_original_music: !!loadPreparedSkill(skill.id)?.music_path,
        duration_sec: quote.duration_sec,
        segment_count: quote.segment_count,
        credit_cost: quote.credit_cost,
        yuan: quote.yuan,
      }
    }),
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

function assertPhotoPath(raw: unknown, label: string) {
  const rel = String(raw ?? '').trim().replace(/^\/+/, '')
  if (!rel || rel.includes('..') || rel.includes('\\')) {
    throw new Error(`${label}路径无效，请重新上传`)
  }
  if (!/^static\/uploads\/.+\.(jpg|jpeg|png|webp)$/i.test(rel)) {
    throw new Error(`${label}请使用 jpg、png 或 webp`)
  }
  const abs = resolveMediaFilePath(rel)
  if (!abs || !fs.existsSync(abs)) throw new Error(`${label}文件不存在，请重新上传`)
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

function runFfmpeg(build: (cmd: ffmpeg.FfmpegCommand) => ffmpeg.FfmpegCommand) {
  ensureFfmpegConfigured()
  return new Promise<void>((resolve, reject) => {
    build(ffmpeg())
      .on('end', () => resolve())
      .on('error', (err) => reject(err))
      .run()
  })
}

function probeMediaDuration(abs: string): Promise<number> {
  ensureFfmpegConfigured()
  return new Promise((resolve) => {
    ffmpeg.ffprobe(abs, (err, metadata) => {
      if (err) return resolve(0)
      resolve(Number(metadata.format?.duration || 0))
    })
  })
}

/**
 * 拼接静音画面。每段裁到原片段时长（上游按整秒出片，会比原片段略长），
 * 这样整条与原片同一时间轴，原片音乐才对得上。
 */
async function concatLocalVideos(orderId: number, relativePaths: string[], outpoints: Array<number | null>) {
  const abs = relativePaths.map((item) => resolveMediaFilePath(item))
  const missing = abs.findIndex((item) => !item || !fs.existsSync(item))
  if (missing >= 0) {
    console.warn(`[wedding-film] concat skipped #${orderId}: segment ${missing + 1} has no local file`)
    return null
  }
  const outDir = path.join(STORAGE_ROOT, 'wedding-film')
  fs.mkdirSync(outDir, { recursive: true })
  const outputPath = path.join(outDir, `order-${orderId}-video.mp4`)
  const listPath = path.join(outDir, `order-${orderId}.txt`)
  const list = abs.map((item, index) => {
    const normalized = String(item).replace(/\\/g, '/')
    const line = `file '${normalized.replace(/'/g, `'\\''`)}'`
    const outpoint = outpoints[index]
    return outpoint && outpoint > 0 ? `${line}\noutpoint ${outpoint.toFixed(3)}` : line
  }).join('\n')
  fs.writeFileSync(listPath, list, 'utf8')
  try {
    await runFfmpeg((cmd) => cmd
      .input(listPath)
      .inputOptions(['-f', 'concat', '-safe', '0'])
      // 重编码：各段来自独立任务，时间戳/编码参数可能不一致，直接 copy 会卡顿或报错
      .outputOptions(['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart'])
      .output(outputPath))
  } finally {
    fs.rmSync(listPath, { force: true })
  }
  return fs.existsSync(outputPath) ? outputPath : null
}

/** 给静音画面配乐。original 与画面同一时间轴不循环；其它音乐不够长就循环 */
async function muxWeddingMusic(videoAbs: string, audioAbs: string, outAbs: string, loop: boolean) {
  const duration = await probeMediaDuration(videoAbs)
  if (!(duration > 0)) throw new Error('无法读取成片时长')
  const fadeOut = Math.min(2, duration / 4)
  const fades = [
    loop ? 'afade=t=in:st=0:d=0.5' : '',
    `afade=t=out:st=${Math.max(0, duration - fadeOut).toFixed(2)}:d=${fadeOut.toFixed(2)}`,
  ].filter(Boolean).join(',')
  await runFfmpeg((cmd) => {
    cmd.input(videoAbs).input(audioAbs)
    if (loop) cmd.inputOptions(['-stream_loop', '-1'])
    return cmd
      .outputOptions([
        '-map', '0:v:0', '-map', '1:a:0',
        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
        '-af', fades,
        '-t', duration.toFixed(3),
        '-movflags', '+faststart',
      ])
      .output(outAbs)
  })
}

async function generateSkillAiMusic(skillId: string): Promise<string> {
  const { taskId } = await submitSunoGeneration({ prompt: weddingSkillMusicPrompt(skillId), instrumental: true })
  const clips = await waitForSunoTask(taskId, { timeoutMs: 12 * 60_000 })
  const url = clips.find((clip) => clip.audio_url)?.audio_url
  if (!url) throw new Error('AI 配乐没有返回音轨')
  return downloadFile(url, 'music', { syncOss: false })
}

/** 解析本单配乐文件；失败时返回原因，成片退回无声版 */
async function resolveOrderMusic(order: NonNullable<ReturnType<typeof loadOrder>>): Promise<{ abs: string | null; loop: boolean; note: string | null }> {
  const mode = normalizeWeddingMusicMode(order.musicMode)
  if (mode === 'none') return { abs: null, loop: false, note: null }
  try {
    let rel: string | null = null
    if (mode === 'original') rel = loadPreparedSkill(order.templateId)?.music_path || null
    if (mode === 'library') rel = getWeddingMusicTrack(order.musicTrack)?.path || null
    if (mode === 'ai') {
      rel = order.musicTrack && isLocalMediaFile(order.musicTrack)
        ? order.musicTrack
        : await generateSkillAiMusic(order.templateId)
      db.update(schema.weddingFilmOrders).set({ musicTrack: rel, updatedAt: now() })
        .where(eq(schema.weddingFilmOrders.id, order.id)).run()
    }
    const abs = rel ? resolveMediaFilePath(rel) : null
    if (!abs || !fs.existsSync(abs)) throw new Error('配乐文件不存在')
    return { abs, loop: mode !== 'original', note: null }
  } catch (err) {
    console.warn(`[wedding-film] music skipped #${order.id}:`, publicError(err))
    return { abs: null, loop: false, note: `${WEDDING_MUSIC_MODE_LABELS[mode]}没有成功，已交付无声版` }
  }
}

/** 拼接 + 配乐，返回成片相对路径 */
async function buildWeddingFilmOutput(
  order: NonNullable<ReturnType<typeof loadOrder>>,
  localPaths: string[],
  outpoints: Array<number | null>,
) {
  const silentAbs = await concatLocalVideos(order.id, localPaths, outpoints)
  if (!silentAbs) return { outputPath: null, note: null }
  const finalName = `order-${order.id}.mp4`
  const finalAbs = path.join(STORAGE_ROOT, 'wedding-film', finalName)
  const music = await resolveOrderMusic(order)
  let note = music.note
  if (music.abs) {
    try {
      await muxWeddingMusic(silentAbs, music.abs, finalAbs, music.loop)
    } catch (err) {
      console.warn(`[wedding-film] mux failed #${order.id}:`, publicError(err))
      note = '配乐合成失败，已交付无声版'
    }
  }
  if (!music.abs || note) fs.renameSync(silentAbs, finalAbs)
  else fs.rmSync(silentAbs, { force: true })
  await ensureOrderPoster(order.id).catch(() => null)
  return { outputPath: `static/wedding-film/${finalName}`, note }
}

function orderPosterRel(orderId: number) {
  return `static/wedding-film/order-${orderId}.jpg`
}

/** 成片封面：列表只显示这张图，点开才加载视频 */
async function ensureOrderPoster(orderId: number) {
  const videoAbs = path.join(STORAGE_ROOT, 'wedding-film', `order-${orderId}.mp4`)
  const posterAbs = path.join(STORAGE_ROOT, 'wedding-film', `order-${orderId}.jpg`)
  if (fs.existsSync(posterAbs) && fs.statSync(posterAbs).mtimeMs >= fs.statSync(videoAbs).mtimeMs) return
  if (!fs.existsSync(videoAbs)) return
  const duration = await probeMediaDuration(videoAbs)
  await runFfmpeg((cmd) => cmd
    .input(videoAbs)
    .inputOptions(['-ss', Math.min(2, Math.max(0, duration / 3)).toFixed(2)])
    .outputOptions(['-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', '-update', '1'])
    .output(posterAbs))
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
}) {
  if (!canUseWeddingFilm(input.role)) {
    throw new Error('婚礼微电影目前仅管理员可测试，本次不会扣积分')
  }
  const skillId = String(input.templateId || '').trim()
  const skill = getWeddingFilmSkill(skillId)
  if (!skill) throw new Error('请先在下方样片里选择一条 Skill')
  const groomPhoto = assertPhotoPath(input.groomPhoto, '新郎照片')
  const bridePhoto = assertPhotoPath(input.bridePhoto, '新娘照片')
  if (groomPhoto === bridePhoto) throw new Error('新郎和新娘请各传一张照片')
  const groomName = cleanName(input.groomName, '新郎')
  const brideName = cleanName(input.brideName, '新娘')

  const prepared = loadPreparedSkill(skill.id)
  if (!prepared) throw new Error(`样片「${skill.label}」还在准备中，暂时不能下单，请先换一条`)

  const musicMode: WeddingMusicMode = normalizeWeddingMusicMode(input.musicMode)
  let musicTrack: string | null = null
  if (musicMode === 'original' && !prepared.music_path) {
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
  const totalSec = prepared.duration_sec
  if (totalSec > WEDDING_SKILL_TOTAL_MAX_SEC + 0.5) {
    throw new Error(`该样片约 ${Math.round(totalSec)} 秒，目前最长支持 ${WEDDING_SKILL_TOTAL_MAX_SEC} 秒，请换更短的 Skill`)
  }
  const segments = prepared.segments
  const aspect = prepared.aspect || skill.aspect
  const pricing = estimateSkillCredits(totalSec, segments.length)
  const action = CREDIT_ACTIONS.WEDDING_FILM_SKILL
  const ts = now()

  const inserted = db.insert(schema.weddingFilmOrders).values({
    userId: input.userId,
    templateId: skill.id,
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
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const orderId = Number(inserted.lastInsertRowid)

  for (const seg of segments) {
    const endSec = Math.round((seg.start_sec + seg.duration_sec) * 10) / 10
    db.insert(schema.weddingFilmShots).values({
      orderId,
      shotIndex: seg.index,
      era: segments.length === 1 ? (aspect === '9:16' ? '竖屏' : '横屏') : `第${seg.index}段`,
      title: segments.length === 1 ? skill.label : `${skill.label} · ${seg.start_sec}-${endSec}s`,
      narration: `${skill.author} · ${skill.summary}`,
      imagePrompt: encodeWeddingSkillSeg(seg.start_sec, seg.duration_sec),
      stillPath: seg.path,
      videoPrompt: buildWeddingSkillPrompt(seg.video_prompt),
      status: 'pending',
      createdAt: ts,
      updatedAt: ts,
    }).run()
  }

  const charge = chargeCredits(input.userId, action, {
    flatCost: pricing.credit_cost,
    summary: `婚礼微电影 · ${skill.label}${segments.length > 1 ? `（${segments.length} 段）` : ''}`,
    resourceType: 'wedding_film_order',
    resourceId: orderId,
    metadata: {
      skill_id: skill.id,
      mode: 'skill_remake_segments',
      source_duration_sec: totalSec,
      billed_seconds: pricing.duration_sec,
      segment_count: segments.length,
      yuan_per_sec: 1,
      surcharge_yuan_per_segment: 10,
    },
  })
  if (!charge.ok) {
    db.delete(schema.weddingFilmShots).where(eq(schema.weddingFilmShots.orderId, orderId)).run()
    db.delete(schema.weddingFilmOrders).where(eq(schema.weddingFilmOrders.id, orderId)).run()
    throw new Error(charge.message || '积分不足')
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

function weddingVideoTarget() {
  const config = findSparkHubVideoConfig()
  if (!config?.id) throw new Error('通道10未配置，婚礼微电影无法出片')
  assertSparkHubApiKey(config)
  return config
}

async function submitSkillRemake(
  order: NonNullable<ReturnType<typeof loadOrder>>,
  shot: ReturnType<typeof loadShots>[number],
  skill: WeddingFilmSkill,
  refVideoPath: string,
  durationSec: number,
) {
  const config = weddingVideoTarget()
  const params = {
    prompt: shot.videoPrompt || buildWeddingSkillPrompt(),
    model: SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST,
    referenceMode: 'multiple' as const,
    imageUrl: order.groomPhoto,
    referenceImageUrls: [order.groomPhoto, order.bridePhoto],
    contentRefs: [
      { type: 'image' as const, url: order.groomPhoto, role: 'reference_image' as const, label: '新郎' },
      { type: 'image' as const, url: order.bridePhoto, role: 'reference_image' as const, label: '新娘' },
      { type: 'video' as const, url: refVideoPath, role: 'reference_video' as const, label: `${skill.label}#${shot.shotIndex}` },
    ],
    duration: durationSec,
    aspectRatio: loadPreparedSkill(skill.id)?.aspect || skill.aspect,
    resolution: '480p' as const,
    configId: config.id,
    userId: order.userId,
    submitGraceSeconds: 0,
    style: 'wedding_film',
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
  throw new Error('通道10提交失败')
}

async function runSkillShot(
  order: NonNullable<ReturnType<typeof loadOrder>>,
  shot: ReturnType<typeof loadShots>[number],
) {
  if (shot.status === 'completed' && shot.videoPath) return 'completed' as const
  const skill = getWeddingFilmSkill(order.templateId)
  if (!skill) throw new Error('订单对应的 Skill 已下线')

  let videoId = shot.videoGenerationId
  if (!videoId) {
    patchShot(shot.id, { status: 'video', errorMsg: null })
    const seg = parseWeddingSkillSeg(shot.imagePrompt) || {
      start_sec: 0,
      duration_sec: WEDDING_SKILL_SEGMENT_MAX_SEC,
    }
    let refPath = shot.stillPath
    const durationSec = normalizeSparkHubDuration(
      Math.max(4, Math.round(seg.duration_sec)),
      SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST,
    )
    if (!refPath) {
      const prepared = loadPreparedSkill(skill.id)?.segments.find((item) => item.index === shot.shotIndex)
      if (!prepared) throw new Error('样片片段缺失，请联系管理员重新预处理')
      refPath = prepared.path
      patchShot(shot.id, { stillPath: refPath })
    }
    videoId = await submitSkillRemake(order, shot, skill, refPath, durationSec)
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
        summary: '婚礼微电影未生成成功，全额退回',
        resourceType: 'wedding_film_order',
        resourceId: orderId,
      })
    }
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
  if (completed.length === shots.length) {
    if (!outputPath) {
      const ordered = [...completed].sort((a, b) => a.shotIndex - b.shotIndex)
      const preparedSegments = loadPreparedSkill(order.templateId)?.segments || []
      const locals: string[] = []
      for (const shot of ordered) {
        const local = await ensureLocalShotVideo(shot)
        if (local) locals.push(local)
      }
      try {
        if (locals.length === ordered.length) {
          const outpoints = ordered.map((shot) => {
            const seg = preparedSegments.find((item) => item.index === shot.shotIndex)
              || parseWeddingSkillSeg(shot.imagePrompt)
            return seg?.duration_sec || null
          })
          const built = await buildWeddingFilmOutput(order, locals, outpoints)
          outputPath = built.outputPath
          musicNote = built.note
        } else {
          console.warn(`[wedding-film] concat skipped #${orderId}: only ${locals.length}/${ordered.length} segments local`)
        }
      } catch (err) {
        console.warn(`[wedding-film] concat failed #${orderId}:`, publicError(err))
        outputPath = null
      }
      if (!outputPath && ordered.length === 1) outputPath = String(ordered[0].videoPath || '') || null
    }
  } else {
    outputPath = outputPath || String(completed[0].videoPath || '') || null
  }

  db.update(schema.weddingFilmOrders).set({
    status: completed.length === shots.length ? 'completed' : 'partial',
    outputPath,
    musicNote,
    errorMsg: completed.length === shots.length
      ? null
      : `有 ${shots.length - completed.length} 段失败，成功的段已保留，本次不退差额`,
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
    const isSkill = !!getWeddingFilmSkill(order.templateId)
    for (const shot of shots) {
      if (shot.status === 'completed' && shot.videoPath) continue
      if (shot.status === 'failed') continue
      try {
        if (!isSkill) {
          patchShot(shot.id, {
            status: 'failed',
            errorMsg: '旧版多镜模板已停用，请用下方样片 Skill 重新提交',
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
      db.update(schema.weddingFilmOrders).set({
        status: 'failed',
        errorMsg: publicError(err),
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

  const merged = db.select({ id: schema.weddingFilmOrders.id }).from(schema.weddingFilmOrders)
    .where(eq(schema.weddingFilmOrders.status, 'completed'))
    .all()
  for (const row of merged) void ensureOrderPoster(row.id).catch(() => {})
}

function serializeOrder(order: NonNullable<ReturnType<typeof loadOrder>>) {
  const skill = getWeddingFilmSkill(order.templateId)
  const legacy = getWeddingTemplate(order.templateId)
  const shots = loadShots(order.id)
  return {
    id: order.id,
    template_id: order.templateId,
    skill_id: skill?.id || null,
    template_label: skill?.label || legacy?.label || order.templateId,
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
