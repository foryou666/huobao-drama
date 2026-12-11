/**
 * 一键出片：剧本 → 分镜 → 批量视频 → 合成拼接
 */
import { randomUUID } from 'crypto'
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import type { Context } from 'hono'
import { createAgent } from '../agents/index.js'
import { db, schema } from '../db/index.js'
import { getAuthUser, type AuthUser } from '../middleware/auth.js'
import { buildAgentChatMessages, runAgentGenerate } from './agent-chat.js'
import {
  commitScriptImport,
  getScriptImportStatus,
  startScriptImportExtract,
} from './script-import.js'
import { generateVideo } from './video-generation.js'
import { enqueueFfmpegConcat, waitFfmpegLanJob } from './ffmpeg-lan-queue.js'
import { buildOrderedStoryboardContentRefs } from '../utils/video-content-refs.js'
import { logTaskError, logTaskStart, logTaskSuccess } from '../utils/task-logger.js'
import { refundCreditTransaction } from './credits.js'
import { now } from '../utils/response.js'
import { releaseExperienceCoupon } from './experience-coupons.js'
import { voidCreatorRevenue } from './creators.js'
import { getEnterprisePromoSettings, resolveFilmJimengRoute } from './wedding-film-settings.js'
import { fillEnterpriseIndustryScript } from '../constants/enterprise-industry-scripts.js'
import { resolveJimengBillingSeconds } from '../constants/jimeng-web.js'
import { sanitizeUserFacingProviderError } from '../utils/provider-error-sanitize.js'
import { sanitizeUserFacingLocalPath, sanitizeUserFacingMediaUrl } from '../utils/user-facing-media-url.js'

export type AutoProduceStepKey =
  | 'import'
  | 'extract'
  | 'storyboard'
  | 'videos'
  | 'compose'
  | 'merge'

export type StepStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped'

export interface AutoProduceStepState {
  key: AutoProduceStepKey
  label: string
  status: StepStatus
  detail?: string | null
}

export interface AutoProduceOptions {
  clipCount: number
  durationSec: number
  aspectRatio: '16:9' | '9:16'
  dialogueLock: boolean
  generateImages: boolean
  directorStyle?: string
  quality?: 'standard' | 'hd'
  /** 用户上传的门头，static/uploads 下的图片 */
  storefrontUrl?: string
  /** 用户上传的产品图 */
  productImageUrl?: string
}

export interface AutoProduceBilling {
  transactionId: number
  yuan: number
  couponId?: number | null
  creatorWorkId?: number | null
}

export interface AutoProduceJob {
  id: string
  userId: number
  title: string
  scriptText: string
  status: 'queued' | 'running' | 'completed' | 'failed'
  steps: AutoProduceStepState[]
  options: AutoProduceOptions
  dramaId: number | null
  episodeId: number | null
  episodeNumber: number | null
  error: string | null
  billing: AutoProduceBilling | null
  result: {
    mergedUrl?: string | null
    storyboardCount?: number
    videoCount?: number
    dramaId?: number
    episodeId?: number
  } | null
  createdAt: string
  updatedAt: string
}

const jobs = new Map<string, AutoProduceJob>()
const running = new Set<string>()

const STEP_DEFS: Array<{ key: AutoProduceStepKey; label: string }> = [
  { key: 'import', label: '导入剧本' },
  { key: 'extract', label: '提取资产' },
  { key: 'storyboard', label: '拆解分镜' },
  { key: 'videos', label: '生成视频' },
  { key: 'compose', label: '合成镜头' },
  { key: 'merge', label: '拼接成片' },
]

function stamp(job: AutoProduceJob) {
  job.updatedAt = new Date().toISOString()
  jobs.set(job.id, job)
  return job
}

function setStep(job: AutoProduceJob, key: AutoProduceStepKey, status: StepStatus, detail?: string | null) {
  const step = job.steps.find((s) => s.key === key)
  if (step) {
    step.status = status
    step.detail = detail ?? step.detail ?? null
  }
  stamp(job)
}

function ensureEpisodeMarker(scriptText: string) {
  const text = String(scriptText || '').trim()
  if (!text) return text
  if (/第\s*\d+\s*集/.test(text)) return text
  return `第1集\n${text}`
}

function spokenBeats(scriptText: string) {
  const raw = String(scriptText || '')
  const pitch = cleanSpokenPitch(raw.match(/^原句[:：]\s*(.+)$/m)?.[1]?.trim() || '')
  const beats = [...raw.matchAll(/^\d+\.\s*(.+)$/gm)].map((item) => item[1].trim()).filter(Boolean)
  return { pitch, beats }
}

/** 时长、生成视频、做一条片子是制作要求，不能进人物台词。 */
function cleanSpokenPitch(text: string) {
  let raw = String(text || '').trim()
  if (!raw) return ''
  const colon = raw.match(/^([\s\S]{0,48})[:：]\s*(.+)$/)
  if (colon && /片子|视频|短剧|成片|时长|生成|秒|\ds\b|做一/i.test(colon[1])) {
    raw = colon[2].trim()
  }
  raw = raw
    .replace(/(?:请|帮我|给我)?(?:的店)?(?:做|生成|出)(?:一个|一条|个)?(?:\d+\s*(?:s|秒)\s*(?:的)?)?(?:视频|片子|短剧|成片|微短剧)/gi, '')
    .replace(/时长\s*\d+\s*(?:s|秒)/gi, '')
    .replace(/(?:生成|做|出)?\s*\d+\s*(?:s|秒)\s*的?\s*(?:视频|片子|短剧|成片|微短剧)?/gi, '')
    .replace(/竖屏|横屏|9\s*[:：]\s*16|16\s*[:：]\s*9|标清|高清/g, '')
  for (let i = 0; i < 3; i += 1) {
    const next = raw
      .replace(/^[，,、：:\s]+|[，,、：:\s]+$/g, '')
      .replace(/^(?:说|讲|口播|内容是|卖点是|关于)\s*/, '')
      .trim()
    if (next === raw) break
    raw = next
  }
  return raw.replace(/[，,、]{2,}/g, '，')
}

function groupLines(lines: string[], count: number) {
  const size = Math.min(Math.max(1, count), Math.max(1, lines.length))
  const groups: string[][] = Array.from({ length: size }, () => [])
  lines.forEach((line, index) => {
    groups[Math.min(size - 1, Math.floor((index * size) / lines.length))].push(line)
  })
  return groups.filter((group) => group.length)
}

function scriptStore(scriptText: string) {
  const raw = String(scriptText || '')
  const company = raw.match(/^【(.+?)】/m)?.[1]?.trim() || ''
  const industry = raw.match(/^行业[:：]\s*([^·\n]+)/m)?.[1]?.trim() || ''
  return { company, industry }
}

const FOREIGN_FOOD = /拉面|牛肉面|面馆|面条|螺蛳粉|螺狮粉|后厨|蒸笼|面碗/

function userStore(scriptText: string) {
  let spoken = cleanSpokenPitch(String(scriptText || '').match(/^原句[:：]\s*(.+)$/m)?.[1]?.trim() || '')
  const header = String(scriptText || '').match(/^【(.+?)】\s*([^\n]*)/m)
  const headerShop = header?.[1]?.trim() || ''
  const headerGoods = (header?.[2] || '').trim()
  if (headerShop && spoken && !spoken.includes(headerShop)) spoken = `${headerShop}，${spoken}`
  if (!spoken && headerShop) spoken = headerShop
  if (!spoken) return null
  const head = spoken.split(/[，,、]/).map((part) => part.trim()).filter(Boolean)[0] || spoken
  const of = head.match(/^(.{2,18})的(.{1,18})$/)
  let company = head
  let product = ''
  if (of) {
    company = of[1].trim()
    product = of[2].trim()
  }
  let industry = ''
  let ban = ''
  if (/女装|时装|服装|衣服|童装|婚纱|男装/.test(spoken)) {
    industry = '服装门店'
    if (!product) product = /男装/.test(spoken) && !/女装/.test(spoken) ? '男装' : '衣服'
    ban = '禁止出现面条、拉面、牛肉面、面碗、后厨、蒸笼、餐厅、面馆。不要在服装店里拍吃的。'
  } else if (/面馆|拉面|牛肉面|螺蛳粉|螺狮粉|饭店|餐厅|奶茶|咖啡|火锅|烧烤|小吃|餐饮/.test(spoken)) {
    industry = '餐饮门店'
    if (!product) product = company
  } else if (/工厂|制造|车间|产线/.test(spoken)) {
    industry = '工厂制造'
  } else if (/农产品|果园|蔬菜|农场|葡萄|水果|生鲜/.test(spoken)) {
    industry = '农产品'
  } else if (/家居|建材|家具|定制柜|整装/.test(spoken)) {
    industry = '家居建材'
  } else if (/培训|课程|学校|课堂|教育/.test(spoken)) {
    industry = '教育培训'
  } else if (/顾问|财税|企业服务|合规/.test(spoken)) {
    industry = '企业服务'
  } else if (/洗车|美甲|理发|同城/.test(spoken)) {
    industry = '本地生活'
  } else if (/电商|网店|收纳/.test(spoken)) {
    industry = '电商零售'
  }
  if (!industry) {
    const header = scriptText.match(/^行业[:：]\s*([^·\n]+)/m)?.[1]?.trim() || ''
    if (header && header !== '这家店') industry = header
  }
  if (!product) product = company
  const genericGoods = new Set(['衣服', '男装', '鞋', '这个', '店里的货'])
  if (headerGoods && !genericGoods.has(headerGoods) && headerGoods !== company && !spoken.includes(headerGoods)) {
    spoken = `${spoken}，${headerGoods}`
  }
  const remarks = spoken.split(/[，,、]/).map((part) => part.trim()).filter(Boolean).filter((part) => {
    if (part === company || part === product) return false
    if (company && part.includes(company)) return false
    if (product && part.includes(product) && part.length <= product.length + 2) return false
    return part.length > 1
  })
  return {
    spoken,
    company: company.slice(0, 24),
    product: product.slice(0, 24),
    industry,
    ban,
    remarks,
  }
}

function adPack(scriptText: string) {
  const intent = userStore(scriptText)
  if (!intent) return null
  const style = scriptText.match(/^剧本[:：]\s*(.+)$/m)?.[1]?.trim() || ''
  return {
    ...fillEnterpriseIndustryScript(
      getEnterprisePromoSettings().industry_scripts,
      intent.industry,
      intent.company || '这家店',
      intent.product || '这个',
      intent.remarks,
      style,
    ),
    remarks: intent.remarks,
  }
}

function referenceNotes(scriptText: string) {
  const pick = (label: string) => String(scriptText || '').match(new RegExp(`^${label}[:：]\\s*(.+)$`, 'm'))?.[1]?.trim() || ''
  return { shop: pick('样片店'), goods: pick('样片货'), rhythm: pick('参考节奏') }
}

/** 参考样片的店和货不能盖住用户写的店。原句是女装，就改成女装店宣传。 */
function alignEnterpriseScript(title: string, scriptText: string) {
  const intent = userStore(scriptText)
  if (!intent) return { title, scriptText }
  const header = scriptText.match(/^【(.+?)】/m)?.[1]?.trim() || ''
  const aside = scriptText.replace(/^原句[:：].*$/m, '')
  const shopClash = !!header && header !== intent.company && !intent.spoken.includes(header)
  const foodClash = !!intent.ban && FOREIGN_FOOD.test(aside)
  let nextTitle = title
  if (intent.spoken && (shopClash || foodClash || (FOREIGN_FOOD.test(title) && !FOREIGN_FOOD.test(intent.spoken)))) {
    nextTitle = intent.spoken.slice(0, 40)
  }
  const kept = scriptText.split('\n').map((line) => line.trim()).filter((line) =>
    /^(形象|主口播|配角|规格|素材)[:：]/.test(line) && !FOREIGN_FOOD.test(line),
  )
  const lead = kept.find((line) => line.startsWith('主口播'))?.replace(/^主口播[:：]\s*/, '') || '主口播'
  const pack = adPack(scriptText)
  const lines = pack?.lines || []
  const speakers = pack?.speakers || []
  const shots = pack?.shots || []
  const styleLabel = pack?.styleLabel || '口播型'
  const remarks = pack?.remarks || []
  const sample = referenceNotes(scriptText)
  const nextScript = [
    `【${intent.company}】${intent.product}`,
    `行业：${intent.industry || '这家店'} · 给到店顾客看`,
    ...kept.filter((line) => !line.startsWith('主口播')),
    `主口播：${lead}`,
    `剧本：${styleLabel}`,
    sample.shop ? `样片店：${sample.shop}` : '',
    sample.goods ? `样片货：${sample.goods}` : '',
    sample.rhythm ? `参考节奏：${sample.rhythm}` : '',
    '',
    `原句：${intent.spoken}`,
    remarks.length ? `用户要说：${remarks.join(' / ')}` : '',
    '下面这几句是广告口播，从第1秒按顺序说完。人物面向镜头向前走，禁止倒着走。',
    '口播提纲',
    ...lines.map((line, index) => `${index + 1}. ${speakers[index] || lead}说：${line}`),
    '',
    '画面参考，只指导镜头，不要念出来，不要打成字幕',
    ...shots.map((shot, index) => `${index + 1}. ${shot}`),
    '',
    '画面',
    `地点锁死：${intent.company}。这是${intent.industry || '这家店'}，只宣传${intent.product}。`,
    intent.ban,
  ].filter(Boolean).join('\n')
  return { title: nextTitle, scriptText: ensureEpisodeMarker(nextScript) }
}

function dropThinAds(episodeId: number, scriptText: string) {
  const intent = userStore(scriptText)
  if (!intent) return
  const lines = adPack(scriptText)?.lines || []
  const shots = db.select().from(schema.storyboards)
    .where(and(eq(schema.storyboards.episodeId, episodeId), isNull(schema.storyboards.deletedAt)))
    .all()
  if (!shots.length) return
  const text = shots.map((shot) => `${shot.dialogue || ''} ${shot.videoPrompt || ''}`).join('\n')
  const hit = lines.filter((line) => text.includes(line.replace(/。$/, ''))).length
  if (hit >= 2) return
  const ts = now()
  for (const shot of shots) {
    db.update(schema.storyboards).set({ deletedAt: ts, updatedAt: ts }).where(eq(schema.storyboards.id, shot.id)).run()
  }
}

function dropShotsThatBetrayStore(episodeId: number, scriptText: string) {
  const intent = userStore(scriptText)
  if (!intent?.ban) return
  const shots = db.select().from(schema.storyboards)
    .where(and(eq(schema.storyboards.episodeId, episodeId), isNull(schema.storyboards.deletedAt)))
    .all()
  const bad = shots.some((shot) => FOREIGN_FOOD.test(`${shot.location || ''} ${shot.action || ''} ${shot.dialogue || ''} ${shot.description || ''} ${shot.videoPrompt || ''}`))
  if (!bad) return
  const ts = now()
  for (const shot of shots) {
    db.update(schema.storyboards).set({ deletedAt: ts, updatedAt: ts }).where(eq(schema.storyboards.id, shot.id)).run()
  }
}

function referenceCue(scriptText: string, place: string) {
  const sample = referenceNotes(scriptText)
  const banned = [sample.shop, sample.goods].filter((item) => item && item !== place && !place.includes(item))
  return [
    sample.rhythm ? `拍法只借这个节奏：${sample.rhythm}。` : '',
    banned.length ? `禁止出现样片里的${banned.join('、')}。店、货和原台词都换成${place}。` : '',
  ].filter(Boolean).join('')
}

/** 一句话出片：分镜 Agent 没写出镜头时，按用户的店直接落镜，避免整单失败退款。 */
function seedShotsFromScript(episodeId: number, job: AutoProduceJob) {
  const { pitch, beats } = spokenBeats(job.scriptText)
  const intent = userStore(job.scriptText)
  const pack = intent ? adPack(job.scriptText) : null
  const lines = pack?.lines || []
  const spoken = lines.join('') || intent?.spoken || pitch || cleanSpokenPitch(beats.join(' '))
  if (!spoken && !beats.length) return 0
  const store = scriptStore(job.scriptText)
  const place = intent?.company || store.company || '用户写的这家店'
  const industry = intent?.industry || store.industry
  const goods = intent?.product || '店里的货'
  const usableBeats = lines.length
    ? lines.map((line, index) => {
        const who = pack?.speakers[index] || (pack?.styleLabel === '纪实型' ? '旁白' : '主口播')
        const shot = pack?.shots[index] ? `镜头：${pack.shots[index]}。` : ''
        return `${shot}${who}说：${line}`
      })
    : beats
  const groups = groupLines(usableBeats.length ? usableBeats : [spoken], job.options.clipCount)
  const ts = now()
  const frame = job.options.aspectRatio === '9:16' ? '竖屏' : '横屏'
  groups.forEach((group, index) => {
    const action = group.join(' ')
    const prompt = [
      `${frame}实拍。地点锁死：${place}${industry ? `，行业是${industry}` : ''}。这是${place}的宣传，店里只出现${goods}。人物站在这家店里面，能看见这家店的墙、地面和货。不要纯色背景，画面不要任何字幕。`,
      '人物面向镜头，步伐朝前，禁止倒着走，禁止倒放。',
      lines.length
        ? `从第1秒就开始说，一直说到结尾，不要前大半段沉默。按顺序说完这几句，口型和句子一致：「${lines.join('」「')}」。镜头说明不要念出来。`
        : `口播说：「${spoken}」。`,
      pack?.remarks?.length ? `用户自己写的话必须原样说出来：「${pack.remarks.join('」「')}」。` : '',
      referenceCue(job.scriptText, place),
      'Hard rule — ZERO on-screen text。不要字幕，不要花字，不要把台词打在画面上。',
      `场面：${action}`,
      intent?.ban || '参考样片只借进店、拿货、报店名的拍法。样片里的店和货全部不要。',
    ].join('')
    db.insert(schema.storyboards).values({
      episodeId,
      storyboardNumber: index + 1,
      title: groups.length === 1 ? '一句话成片' : `第${index + 1}镜`,
      location: place,
      time: '白天',
      action,
      dialogue: spoken,
      description: action,
      videoPrompt: prompt,
      duration: job.options.durationSec,
      status: 'pending',
      promptStatus: 'ready',
      createdAt: ts,
      updatedAt: ts,
    }).run()
  })
  return groups.length
}

function publicJob(job: AutoProduceJob) {
  return {
    id: job.id,
    user_id: job.userId,
    title: job.title,
    status: job.status,
    steps: job.steps,
    options: {
      clip_count: job.options.clipCount,
      duration_sec: job.options.durationSec,
      aspect_ratio: job.options.aspectRatio,
      dialogue_lock: job.options.dialogueLock,
      generate_images: job.options.generateImages,
      director_style: job.options.directorStyle || null,
    },
    drama_id: job.dramaId,
    episode_id: job.episodeId,
    episode_number: job.episodeNumber,
    error: job.error,
    result: job.result
      ? {
          drama_id: job.result.dramaId ?? null,
          episode_id: job.result.episodeId ?? null,
          storyboard_count: job.result.storyboardCount ?? null,
          video_count: job.result.videoCount ?? null,
          merged_url: job.result.mergedUrl ?? null,
        }
      : null,
    script_chars: job.scriptText.length,
    created_at: job.createdAt,
    updated_at: job.updatedAt,
  }
}

export function listAutoProduceJobs(userId: number, limit = 20) {
  return [...jobs.values()]
    .filter((j) => j.userId === userId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, limit)
    .map(publicJob)
}

export function getAutoProduceJob(id: string, userId?: number) {
  const job = jobs.get(id)
  if (!job) return null
  if (userId != null && job.userId !== userId) return null
  return publicJob(job)
}

export function createAutoProduceJob(
  c: Context,
  input: {
    title: string
    script_text: string
    options?: Partial<AutoProduceOptions>
    billing?: AutoProduceBilling | null
  },
) {
  const user = getAuthUser(c)
  if (!user) throw new Error('未登录')

  const rawTitle = String(input.title || '').trim()
  const aligned = alignEnterpriseScript(rawTitle, ensureEpisodeMarker(input.script_text))
  const title = aligned.title
  const scriptText = aligned.scriptText
  if (!title) throw new Error('请填写项目名称')
  if (!scriptText || scriptText.length < 20) throw new Error('剧本内容过短')

  const options: AutoProduceOptions = {
    clipCount: Math.min(12, Math.max(1, Number(input.options?.clipCount || 5))),
    durationSec: Math.min(30, Math.max(4, Number(input.options?.durationSec || 15))),
    aspectRatio: input.options?.aspectRatio === '9:16' ? '9:16' : '16:9',
    dialogueLock: input.options?.dialogueLock !== false,
    generateImages: input.options?.generateImages === true,
    directorStyle: input.options?.directorStyle || 'hongguo',
    quality: input.options?.quality === 'hd' ? 'hd' : 'standard',
    storefrontUrl: enterpriseStillPath(input.options?.storefrontUrl),
    productImageUrl: enterpriseStillPath(input.options?.productImageUrl),
  }

  const job: AutoProduceJob = {
    id: randomUUID(),
    userId: user.id,
    title,
    scriptText,
    status: 'queued',
    steps: STEP_DEFS.map((s) => ({ key: s.key, label: s.label, status: 'pending', detail: null })),
    options,
    dramaId: null,
    episodeId: null,
    episodeNumber: null,
    error: null,
    billing: input.billing?.transactionId ? input.billing : null,
    result: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  jobs.set(job.id, job)
  void runAutoProduceJob(c, job.id, user).catch(() => {})
  return publicJob(job)
}

async function waitExtractDone(dramaId: number, timeoutMs = 12 * 60 * 1000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const st = getScriptImportStatus(dramaId)
    const stage = st?.script_import?.stage
    if (stage === 'extracted' || stage === 'done') return st
    if (stage === 'error') throw new Error(st?.script_import?.error || '资产提取失败')
    await new Promise((r) => setTimeout(r, 2000))
  }
  throw new Error('资产提取超时')
}

async function waitVideosDone(dramaId: number, episodeId: number, timeoutMs = 30 * 60 * 1000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const sbs = db.select().from(schema.storyboards)
      .where(and(eq(schema.storyboards.episodeId, episodeId), isNull(schema.storyboards.deletedAt)))
      .all()
    if (!sbs.length) throw new Error('没有分镜可生成视频')
    const withVideo = sbs.filter((s) => s.videoUrl)
    const sbIds = new Set(sbs.map((s) => s.id))
    const pendingGens = db.select().from(schema.videoGenerations)
      .where(eq(schema.videoGenerations.dramaId, dramaId))
      .all()
      .filter((g) => g.storyboardId != null && sbIds.has(g.storyboardId) && (g.status === 'pending' || g.status === 'processing'))

    if (withVideo.length >= sbs.length && pendingGens.length === 0) {
      return { total: sbs.length, done: withVideo.length }
    }
    // 若已有失败且无 pending，也结束（部分成功）
    if (pendingGens.length === 0 && withVideo.length > 0) {
      return { total: sbs.length, done: withVideo.length }
    }
    if (pendingGens.length === 0 && withVideo.length === 0) {
      const failed = db.select().from(schema.videoGenerations)
        .where(eq(schema.videoGenerations.dramaId, dramaId))
        .all()
        .find((g) => g.storyboardId != null && sbIds.has(g.storyboardId) && g.status === 'failed')
      throw new Error(failed?.errorMsg || '视频生成失败')
    }
    await new Promise((r) => setTimeout(r, 5000))
  }
  throw new Error('视频生成超时')
}

function buildStoryboardMessage(options: AutoProduceOptions) {
  const lock = options.dialogueLock
    ? '台词纪律：对白按「口播提纲」里的每一句从第1秒按顺序说完，用户要说里的句子必须原样出现。剧情型按标注的人轮流说，纪实型用旁白。画面参考只指导镜头，不要念出来，不要打成字幕。样片店和样片货不要拍进去，只借参考节奏。人物面向镜头向前走，禁止倒着走。原句用来定店名。原句是服装店时，禁止写成面馆、餐厅或后厨。时长、秒数、生成视频是制作要求，禁止写进对白。'
    : ''
  return [
    `请把当前集拆成约 ${options.clipCount} 个镜头（每镜 ${options.durationSec} 秒，画幅 ${options.aspectRatio}）。`,
    '每个镜头写完整 video_prompt（按 3 秒分段时间轴），并绑定角色/场景。',
    '镜头之间用硬切衔接，结尾帧要能接下一条。',
    lock,
    '完成后调用 save_storyboards 保存。不要生成视频。',
  ].filter(Boolean).join('\n')
}

async function runStoryboardAgent(dramaId: number, episodeId: number, options: AutoProduceOptions) {
  const agent = createAgent('storyboard_breaker', episodeId, dramaId)
  if (!agent) throw new Error('分镜 Agent 不可用，请检查 Agent 配置')
  const messages = buildAgentChatMessages([], buildStoryboardMessage(options))
  await runAgentGenerate(agent, messages, { maxSteps: 24 })
}

function enterpriseStillPath(raw: unknown) {
  const path = String(raw || '').trim().replace(/^\/+/, '')
  if (!/^static\/uploads\/[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i.test(path)) return ''
  return path
}

function enterprisePhotoRefs(options: AutoProduceOptions) {
  const refs: Array<{ type: 'image'; url: string; role: 'reference_image'; label: string }> = []
  if (options.storefrontUrl) refs.push({ type: 'image', url: options.storefrontUrl, role: 'reference_image', label: '门头' })
  if (options.productImageUrl) refs.push({ type: 'image', url: options.productImageUrl, role: 'reference_image', label: '产品' })
  return refs
}

function enterprisePhotoPrompt(options: AutoProduceOptions) {
  const lines: string[] = []
  let index = 1
  if (options.storefrontUrl) {
    lines.push(`图${index}是门头。店的门面、货架和室内按图${index}，不要换成别的店。`)
    index += 1
  }
  if (options.productImageUrl) {
    lines.push(`图${index}是产品。人物拿着的货按图${index}，不要换成别的货。`)
  }
  if (!lines.length) return ''
  return `${lines.join('')}图上已有的字不要做成字幕。`
}

function enterpriseVideoRoute(options: AutoProduceOptions) {
  const settings = getEnterprisePromoSettings()
  const route = resolveFilmJimengRoute(settings, options.quality === 'hd' ? 'hd' : 'standard')
  return {
    ...route,
    duration: resolveJimengBillingSeconds(route.model, options.durationSec),
  }
}

async function batchStartVideos(dramaId: number, episodeId: number, options: AutoProduceOptions, userId: number, enterprise = false) {
  const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, episodeId)).all()
  if (!ep) throw new Error('剧集不存在')

  const sbs = db.select().from(schema.storyboards)
    .where(and(eq(schema.storyboards.episodeId, episodeId), isNull(schema.storyboards.deletedAt)))
    .all()
  if (!sbs.length) throw new Error('分镜拆解未产出镜头，请重试或检查剧本')

  const started: number[] = []
  const failed: Array<{ id: number; error: string }> = []
  const route = enterprise ? enterpriseVideoRoute(options) : null
  for (const sb of sbs) {
    if (sb.videoUrl) continue
    try {
      const basePrompt = String(sb.videoPrompt || sb.description || sb.action || sb.title || '').trim()
      const photoPrompt = enterprise ? enterprisePhotoPrompt(options) : ''
      const prompt = photoPrompt && !basePrompt.includes('是门头') && !basePrompt.includes('是产品')
        ? `${basePrompt}${photoPrompt}`
        : basePrompt
      if (!prompt) {
        failed.push({ id: sb.id, error: '缺少 video_prompt' })
        continue
      }
      const contentRefs = [
        ...(enterprise ? enterprisePhotoRefs(options) : []),
        ...buildOrderedStoryboardContentRefs(sb, dramaId, prompt),
      ]
      const genId = await generateVideo({
        storyboardId: sb.id,
        dramaId,
        prompt,
        referenceMode: 'reference',
        duration: route?.duration ?? options.durationSec,
        aspectRatio: options.aspectRatio,
        contentRefs: contentRefs.length ? contentRefs : undefined,
        provider: route?.provider,
        configId: route ? undefined : ep.videoConfigId ?? undefined,
        model: route?.model,
        resolution: route?.resolution,
        jimengSessionId: route?.jimengSessionId,
        jimengLockSession: route?.jimengLockSession,
        studioHideMark: route ? 'enterprise_promo' : undefined,
        userId,
      })
      started.push(genId)
    } catch (err: any) {
      failed.push({ id: sb.id, error: err?.message || '提交失败' })
    }
  }
  return { started: started.length, failed, total: sbs.length }
}

async function runAutoProduceJob(c: Context, jobId: string, user: AuthUser) {
  if (running.has(jobId)) return
  running.add(jobId)
  const job = jobs.get(jobId)
  if (!job) {
    running.delete(jobId)
    return
  }

  job.status = 'running'
  stamp(job)
  logTaskStart('AutoProduce', jobId, { title: job.title, userId: user.id })

  try {
    // 1) import
    setStep(job, 'import', 'running')
    const committed = commitScriptImport(c, {
      title: job.title,
      script_text: job.scriptText,
      director_style: job.options.directorStyle || 'hongguo',
      style: job.options.aspectRatio === '9:16' ? '竖屏短剧' : '横屏短剧',
    })
    job.dramaId = committed.drama_id
    const eps = db.select().from(schema.episodes)
      .where(eq(schema.episodes.dramaId, committed.drama_id))
      .orderBy(schema.episodes.episodeNumber)
      .all()
    const ep = eps[0]
    if (!ep) throw new Error('导入后未找到剧集')
    job.episodeId = ep.id
    job.episodeNumber = ep.episodeNumber
    setStep(job, 'import', 'done', `项目 #${committed.drama_id} · 第${ep.episodeNumber}集`)

    // 2) extract
    setStep(job, 'extract', 'running')
    startScriptImportExtract(committed.drama_id, user)
    await waitExtractDone(committed.drama_id)
    const extractedCharacters = db.select().from(schema.characters)
      .where(and(eq(schema.characters.dramaId, committed.drama_id), isNull(schema.characters.deletedAt)))
      .all().length
    setStep(job, 'extract', 'done', extractedCharacters ? '角色/场景/道具文字已提取' : '没有抽出角色，按原句直接出片')

    // 3) storyboard。一句话经常拆不出镜头，这时按原句写镜，不中断出片。
    setStep(job, 'storyboard', 'running', `目标约 ${job.options.clipCount} 镜`)
    try {
      await runStoryboardAgent(committed.drama_id, ep.id, job.options)
    } catch (err: any) {
      logTaskError('AutoProduce', 'storyboard', { jobId, error: err?.message || String(err) })
    }
    let sbCount = db.select().from(schema.storyboards)
      .where(and(eq(schema.storyboards.episodeId, ep.id), isNull(schema.storyboards.deletedAt)))
      .all().length
    dropShotsThatBetrayStore(ep.id, job.scriptText)
    dropThinAds(ep.id, job.scriptText)
    sbCount = db.select().from(schema.storyboards)
      .where(and(eq(schema.storyboards.episodeId, ep.id), isNull(schema.storyboards.deletedAt)))
      .all().length
    let seeded = false
    if (!sbCount) {
      sbCount = seedShotsFromScript(ep.id, job)
      seeded = sbCount > 0
    }
    if (!sbCount) throw new Error('分镜拆解未产出镜头')
    setStep(job, 'storyboard', 'done', seeded ? `${sbCount} 个镜头（按原句直接写）` : `${sbCount} 个镜头`)

    // 4) videos
    setStep(job, 'videos', 'running')
    const videoKick = await batchStartVideos(committed.drama_id, ep.id, job.options, user.id, !!job.billing)
    setStep(job, 'videos', 'running', `已提交 ${videoKick.started}/${videoKick.total}` + (videoKick.failed.length ? ` · 失败 ${videoKick.failed.length}` : ''))
    if (videoKick.started === 0 && videoKick.failed.length) {
      throw new Error(videoKick.failed.map((f) => `#${f.id}:${f.error}`).join('；'))
    }
    const videoWait = await waitVideosDone(committed.drama_id, ep.id)
    setStep(job, 'videos', 'done', `${videoWait.done}/${videoWait.total} 镜完成`)

    setStep(job, 'compose', 'skipped', null)

    setStep(job, 'merge', 'running', '处理中')
    const clips = db.select().from(schema.storyboards)
      .where(and(eq(schema.storyboards.episodeId, ep.id), isNull(schema.storyboards.deletedAt)))
      .all()
      .sort((a, b) => (a.storyboardNumber || 0) - (b.storyboardNumber || 0))
      .map((sb) => String(sb.videoUrl || '').trim())
      .filter(Boolean)
    if (!clips.length) throw new Error('没有可拼接的镜头')
    if (clips.length === 1) {
      setStep(job, 'merge', 'done', '成片已就绪')
      job.status = 'completed'
      job.result = {
        dramaId: committed.drama_id,
        episodeId: ep.id,
        storyboardCount: sbCount,
        videoCount: videoWait.done,
        mergedUrl: clips[0],
      }
      stamp(job)
      logTaskSuccess('AutoProduce', jobId, { dramaId: committed.drama_id, episodeId: ep.id, direct: true })
      return
    }
    const mergeId = enqueueFfmpegConcat({
      episodeId: ep.id,
      dramaId: committed.drama_id,
      title: job.title,
      sources: clips,
    })
    const mergedUrl = await waitFfmpegLanJob(mergeId)
    setStep(job, 'merge', 'done', '成片已就绪')

    job.status = 'completed'
    job.result = {
      dramaId: committed.drama_id,
      episodeId: ep.id,
      storyboardCount: sbCount,
      videoCount: videoWait.done,
      mergedUrl,
    }
    stamp(job)
    logTaskSuccess('AutoProduce', jobId, { dramaId: committed.drama_id, episodeId: ep.id })
  } catch (err: any) {
    const msg = err?.message || String(err)
    job.status = 'failed'
    job.error = msg
    const runningStep = job.steps.find((s) => s.status === 'running')
    if (runningStep) setStep(job, runningStep.key, 'error', msg)
    if (job.billing?.transactionId) {
      refundCreditTransaction(job.billing.transactionId, {
        summary: '企业微短剧失败退回',
        metadata: { job_id: job.id, reason: msg },
      })
    }
    releaseExperienceCoupon(job.billing?.couponId)
    if (job.billing?.creatorWorkId) voidCreatorRevenue('enterprise', job.id)
    stamp(job)
    logTaskError('AutoProduce', jobId, { error: msg })
  } finally {
    running.delete(jobId)
  }
}

function spokenTitle(script: string | null | undefined, fallback: string | null | undefined) {
  const spoken = String(script || '').match(/^原句[:：]\s*(.+)$/m)?.[1]?.trim()
  return (spoken || String(fallback || '').trim() || '企业微短剧').slice(0, 40)
}

function enterpriseFilmStatus(status: string | null, playable: boolean) {
  const raw = String(status || '')
  if (raw === 'failed' || raw === 'cancelled' || raw === 'canceled') {
    return { status: 'failed', status_label: '未出片' }
  }
  if (playable) return { status: 'completed', status_label: '已完成' }
  return { status: 'running', status_label: '生成中' }
}

/** 当前用户在企业微短剧里的成片。生成视频页不展示这些记录。 */
export function listEnterprisePromoFilms(userId: number) {
  const rows = db.select({
    id: schema.videoGenerations.id,
    status: schema.videoGenerations.status,
    createdAt: schema.videoGenerations.createdAt,
    localPath: schema.videoGenerations.localPath,
    videoUrl: schema.videoGenerations.videoUrl,
    errorMsg: schema.videoGenerations.errorMsg,
    duration: schema.videoGenerations.duration,
    dramaId: schema.videoGenerations.dramaId,
    title: schema.dramas.title,
    script: schema.episodes.scriptContent,
    episodeVideo: schema.episodes.videoUrl,
  }).from(schema.videoGenerations)
    .leftJoin(schema.dramas, eq(schema.dramas.id, schema.videoGenerations.dramaId))
    .leftJoin(schema.episodes, and(
      eq(schema.episodes.dramaId, schema.videoGenerations.dramaId),
      isNull(schema.episodes.deletedAt),
    ))
    .where(and(
      eq(schema.videoGenerations.userId, userId),
      isNull(schema.videoGenerations.deletedAt),
      sql`instr(coalesce(${schema.videoGenerations.style}, ''), 'enterprise_promo') > 0`,
    ))
    .orderBy(desc(schema.videoGenerations.id))
    .limit(40)
    .all()

  const byId = new Map<number, typeof rows[number]>()
  for (const row of rows) {
    const prev = byId.get(row.id)
    if (!prev) byId.set(row.id, row)
    else if (!prev.episodeVideo && row.episodeVideo) prev.episodeVideo = row.episodeVideo
  }

  const seenDrama = new Set<number>()
  const items = [...byId.values()].map((row) => {
    if (row.dramaId) seenDrama.add(row.dramaId)
    const playUrl = sanitizeUserFacingLocalPath(row.localPath)
      || sanitizeUserFacingMediaUrl(row.videoUrl)
      || sanitizeUserFacingMediaUrl(row.episodeVideo)
    const view = enterpriseFilmStatus(row.status, !!playUrl)
    return {
      id: row.id,
      title: spokenTitle(row.script, row.title),
      status: view.status,
      status_label: view.status_label,
      created_at: row.createdAt,
      duration: row.duration,
      play_url: playUrl,
      error_msg: view.status === 'failed' ? sanitizeUserFacingProviderError(row.errorMsg) : null,
    }
  })

  const live = listAutoProduceJobs(userId, 20)
    .filter((job) => (job.status === 'queued' || job.status === 'running') && !seenDrama.has(Number(job.drama_id || 0)))
    .map((job) => ({
      id: job.id,
      title: job.title || '企业微短剧',
      status: 'running',
      status_label: '生成中',
      created_at: job.created_at,
      duration: job.options?.duration_sec || null,
      play_url: null,
      error_msg: null,
    }))

  return [...live, ...items]
}
