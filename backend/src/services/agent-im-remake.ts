/**
 * MCP / Agent-IM：抖音链接复刻编排
 * 下载原片 →（可选）分析出资产 → 换演参考图 → 出视频
 */
import { generateApimartChatText, isApimartChatReady } from './apimart-chat.js'
import { extractAudioWav } from '../utils/extract-audio.js'
import { detectVideoShots } from '../utils/shot-detect.js'
import { transcribeRepaintAudio } from './repaint-asr.js'
import {
  getRemakeUpstreamOptions,
  remakeDefaultModelForPipeline,
} from './remake-upstream.js'
import {
  classifyRemakePipeline,
  CREATIVE_REMAKE_PROMPT,
  DEFAULT_REMAKE_PROMPT,
  REMAKE_NO_SUBTITLE_LOCK,
  MID_REMAKE_MAX_SEC,
  PIXEL_FIDELITY_LOCK,
  prepareViralRemake,
  remakeNoteLooksLikeCreativeRemake,
  snapRemakeTargetDuration,
  type RemakePipeline,
} from './viral-remake.js'

export type RemakeDraft = {
  source_path: string
  source_url: string
  title: string
  duration_sec: number
  mode_hint?: string
  cover_url?: string | null
  plot_summary?: string
  characters?: Array<{ name: string; appearance?: string }>
  /** ASR+切镜生成的逐镜锁定（无挂参时仍须执行） */
  beat_sheet?: string
  /** 对白原文锁（除职业关键词外禁止改写） */
  dialogue_lock?: string
  /** mid_ref≤30 Flash·480p；long_prompt>30 本机多段+剪映 */
  pipeline?: RemakePipeline
  model?: string
  resolution?: string
  options_confirmed?: boolean
  /** 给用户确认的出片剧本/提示词 */
  script_prompt?: string
  script_confirmed?: boolean
  /** 长片转绘任务 id */
  repaint_job_id?: number
}

export function isLongRemakeDuration(durationSec: number) {
  return classifyRemakePipeline(durationSec) === 'long_prompt'
}

export function isMidRemakeDuration(durationSec: number) {
  return classifyRemakePipeline(durationSec) === 'mid_ref'
}

export function remakeOptionsAskText(draft?: RemakeDraft): string {
  const pipeline = draft?.pipeline || 'mid_ref'
  if (pipeline === 'long_prompt') {
    const dur = Math.round(Number(draft?.duration_sec) || 0)
    const segs = Math.max(2, Math.ceil(dur / MID_REMAKE_MAX_SEC - 1e-6))
    return [
      `原片约 ${dur} 秒（>${MID_REMAKE_MAX_SEC}s）：请本机裁成约 ${segs} 段（每段最长 ${MID_REMAKE_MAX_SEC}s），`,
      `逐段用 S 2.5 Flash · 480p 复刻；全部成功后调用本机剪映 Skill 拼接。`,
      '不要用 S 2.0 Fast；不要整片直接提交。',
    ].join('')
  }
  return [
    `复刻固定：S 2.5 Flash · 480p（禁止 Fast），单段最长约 ${MID_REMAKE_MAX_SEC} 秒。`,
    '',
    '直接回复「确认」即可出片。',
  ].join('\n')
}

const DOUYIN_URL_RE = /https?:\/\/(?:v\.douyin\.com|www\.douyin\.com|www\.iesdouyin\.com|www\.tiktok\.com|vm\.tiktok\.com)\/[^\s)\]}'"]+/i
const SHARE_URL_RE = /https?:\/\/[^\s)\]}'"]+/i

export function extractShareVideoUrl(text: string): string | null {
  const raw = String(text || '')
  const douyin = raw.match(DOUYIN_URL_RE)
  if (douyin?.[0]) return douyin[0].replace(/[，。；;\s]+$/g, '')
  const any = raw.match(SHARE_URL_RE)
  if (any?.[0] && /douyin|tiktok|iesdouyin|v\.douyin/i.test(any[0])) {
    return any[0].replace(/[，。；;\s]+$/g, '')
  }
  return null
}

export function looksLikeRemakeRequest(message: string): boolean {
  const t = String(message || '')
  if (extractShareVideoUrl(t)) {
    return /复刻|换演|换人|替换|换角|爆款|同款|照着做|一键|分析|出资产|出视频|做一条|生成/.test(t)
      || t.length < 280
  }
  return /抖音.{0,12}(复刻|换演|链接)|复刻.{0,8}(抖音|视频)|换演/.test(t)
}

export function looksLikeRemakeAssetOnly(message: string): boolean {
  const t = String(message || '')
  return /先出资产|只要资产|分析剧情|出资产图|人物资产|角色资产/.test(t)
}

export function looksLikeRemakeGenerateNow(message: string): boolean {
  const t = String(message || '')
  return /开始复刻|直接复刻|生成视频|出片|提交|开干|开始生成/.test(t)
}

export function looksLikeRemakeScriptConfirm(message: string): boolean {
  const t = String(message || '').trim()
  return /^(确认剧本|剧本确认|确认提示词|用这个剧本|就这个剧本|剧本没问题)([。.!！\s]*)$/i.test(t)
    || /确认(这个)?(剧本|提示词)|剧本(可以|没问题|确认)/.test(t)
}

export function looksLikeRemakeAssetConfirm(message: string): boolean {
  const t = String(message || '').trim()
  return /^(确认资产|资产确认|确认人物|确认场景|资产没问题|用这些资产|就这些图)([。.!！\s]*)$/i.test(t)
    || /确认(这些|这批|全部)?(资产|人物图|场景图|四视图)|资产(可以|没问题|确认|OK|ok)/.test(t)
}

export function remakeAssetConfirmAskText(jobCount?: number): string {
  const n = Math.max(0, Math.floor(Number(jobCount) || 0))
  return [
    n ? `已提交 ${n} 个资产任务（人物/场景）。` : '资产任务已提交。',
    '请用 query_session 等图出齐后查看；满意请回复「确认资产」，再继续复刻。',
    '不满意可以说「重出资产」或上传替换图后再确认。',
    '未确认资产前不会进入出片。',
  ].join('\n')
}

function extractJsonObject(text: string): any | null {
  const raw = String(text || '').trim()
  if (!raw) return null
  try { return JSON.parse(raw) } catch { /* continue */ }
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced?.[1]) {
    try { return JSON.parse(fenced[1].trim()) } catch { /* continue */ }
  }
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try { return JSON.parse(raw.slice(start, end + 1)) } catch { return null }
  }
  return null
}

/** 从原片抽切镜+ASR，生成无挂参也能用的逐镜锁定表 */
export async function analyzeRemakeFineDetail(opts: {
  sourcePath: string
  durationSec: number
}): Promise<{
  beat_sheet: string
  dialogue_lock: string
  plot_summary?: string
  asr_ok: boolean
  asr_error?: string
  utterance_count: number
}> {
  const sourcePath = String(opts.sourcePath || '').replace(/^\/+/, '')
  const durationSec = Math.max(1, Number(opts.durationSec) || 1)
  if (!sourcePath) {
    return { beat_sheet: '', dialogue_lock: '', asr_ok: false, asr_error: '缺少源片', utterance_count: 0 }
  }

  let shots: Array<{ id: string; start_sec: number; end_sec: number; duration_sec: number }> = []
  try {
    shots = await detectVideoShots(sourcePath, durationSec)
  } catch {
    shots = [{ id: 's1', start_sec: 0, end_sec: durationSec, duration_sec: durationSec }]
  }

  let utterances: Array<{ id: string; start_sec: number; end_sec: number; text: string; speaker?: string }> = []
  let asr_error: string | undefined
  try {
    const audioPath = await extractAudioWav(sourcePath)
    utterances = await transcribeRepaintAudio(audioPath)
  } catch (e: any) {
    asr_error = e?.message || String(e)
    utterances = []
  }

  const lines: string[] = [
    '【逐镜锁定 · 无@视频1时仍必须逐条执行】',
    '规则：场景/站位/表情/气氛/对白对齐下表；仅用户明确要求的职业关键词可替换，其余台词禁止另编。',
  ]
  const dialogueLines: string[] = []

  for (const shot of shots.slice(0, 40)) {
    const dial = utterances
      .filter((u) => u.end_sec > shot.start_sec + 0.05 && u.start_sec < shot.end_sec - 0.05)
      .map((u) => u.text.trim())
      .filter(Boolean)
    if (dial.length) dialogueLines.push(...dial)
    lines.push(
      `${shot.start_sec.toFixed(1)}-${shot.end_sec.toFixed(1)}s ${shot.id}：`
      + (dial.length
        ? `对白「${dial.join(' / ')}」；表情/反应/站位跟原片该时段，气氛不变。`
        : '（无对白）保留原片该时段动作、表情、气氛与反应拍，勿灌水。'),
    )
  }

  if (!dialogueLines.length && utterances.length) {
    for (const u of utterances.slice(0, 40)) {
      dialogueLines.push(u.text.trim())
      lines.push(
        `${u.start_sec.toFixed(1)}-${u.end_sec.toFixed(1)}s 对白「${u.text.trim()}」；表演与气氛跟原片。`,
      )
    }
  }

  const dialogue_lock = dialogueLines.length
    ? `【对白原文锁】${dialogueLines.map((t, i) => `${i + 1}. ${t}`).join('；')}`
    : ''
  const beat_sheet = lines.join('\n')
  const plot_summary = dialogueLines.length
    ? `原片对白主线：${dialogueLines.slice(0, 8).join(' → ')}`
    : undefined
  return {
    beat_sheet,
    dialogue_lock,
    plot_summary,
    asr_ok: dialogueLines.length > 0,
    asr_error: dialogueLines.length ? undefined : (asr_error || 'ASR 未识别到对白'),
    utterance_count: dialogueLines.length,
  }
}

/** 提交复刻时强制把 ASR 对白锁接到 user_note 最前，防止 Agent 自编/漏句覆盖原片台词 */
export function mergeAsrDialogueIntoRemakeNote(
  userNote: string,
  fine: { dialogue_lock?: string; beat_sheet?: string; asr_ok?: boolean },
): string {
  const note = String(userNote || '').trim()
  const lock = String(fine.dialogue_lock || '').trim()
  const beat = String(fine.beat_sheet || '').trim()
  if (!lock && !beat) return note.slice(0, 6000)
  const parts = [
    '【原片对白硬锁·ASR·最高优先级】下列对白必须完整说出，禁止漏句、删笑点、换收束句、另编故事；仅允许按用户要求替换职业/称谓关键词。提示词里其它「台词白名单/逐镜」若与本锁冲突，以本锁为准。',
    lock || '',
    beat ? `【原片逐镜·ASR】\n${beat}` : '',
    note
      ? `【换演/用户说明·不得覆盖上方对白】\n${note}`
      : '【换演】按参考图替换人物外貌；场景与对白跟原片。',
  ]
  return parts.filter(Boolean).join('\n').slice(0, 6000)
}

export async function analyzeRemakePlot(opts: {
  title: string
  userNote?: string
}): Promise<{ summary: string; characters: Array<{ name: string; appearance?: string }> }> {
  const title = String(opts.title || '').trim()
  const note = String(opts.userNote || '').trim()
  if (!isApimartChatReady()) {
    return {
      summary: title || '短视频复刻',
      characters: [{ name: '主角', appearance: '按原片气质补全外貌与服装' }],
    }
  }
  try {
    const result = await generateApimartChatText({
      messages: [
        { role: 'system', content: '你是短视频复刻分析器。只输出 JSON。' },
        {
          role: 'user',
          content: [
            '根据标题与用户说明，推断剧情摘要与需要替换的人物。',
            '输出：{"summary":"一句话剧情","characters":[{"name":"","appearance":"年龄性别发型服装"}]}',
            'characters 1~4 个；外貌要可画。',
            `标题：${title || '无'}`,
            note ? `用户说明：${note}` : '',
          ].filter(Boolean).join('\n'),
        },
      ],
      maxTokens: 800,
    })
    const parsed = extractJsonObject(result.text)
    const summary = String(parsed?.summary || title || '短视频复刻').trim()
    const characters = Array.isArray(parsed?.characters)
      ? parsed.characters
        .map((c: any) => ({
          name: String(c?.name || '').trim(),
          appearance: String(c?.appearance || '').trim() || undefined,
        }))
        .filter((c: { name: string }) => c.name)
        .slice(0, 4)
      : []
    return {
      summary,
      characters: characters.length ? characters : [{ name: '主角', appearance: '按原片气质补全外貌与服装' }],
    }
  } catch {
    return {
      summary: title || '短视频复刻',
      characters: [{ name: '主角', appearance: '按原片气质补全外貌与服装' }],
    }
  }
}

/** 生成可给用户确认的出片剧本/提示词（mid_ref 必经） */
export function draftRemakeScriptPrompt(opts: {
  draft: RemakeDraft
  userNote?: string
}): string {
  const draft = opts.draft
  const note = String(opts.userNote || '').trim()
  const creativeSignal = [note, draft.plot_summary, draft.title].filter(Boolean).join('\n')
  const creative = remakeNoteLooksLikeCreativeRemake(creativeSignal)
  const pipeline = draft.pipeline || classifyRemakePipeline(draft.duration_sec)
  const targetSec = snapRemakeTargetDuration(draft.duration_sec, pipeline)
  const sourceSec = Math.round(Number(draft.duration_sec) || targetSec)
  const paceHint = sourceSec > targetSec + 0.5
    ? `原片约 ${sourceSec} 秒，出片对齐 ${targetSec} 秒：请略加快语速、缩短停顿，轻度压缩口头禅/重复句，关键对白与笑点必须保留。`
    : sourceSec < targetSec - 1.5
      ? `原片约 ${sourceSec} 秒，出片对齐 ${targetSec} 秒：可略加快节奏填满档位，勿灌水空镜。`
      : `时长目标 ${targetSec} 秒一条直出；节奏可略紧，勿拖沓。`
  const lines = [
    creative ? CREATIVE_REMAKE_PROMPT : DEFAULT_REMAKE_PROMPT,
    PIXEL_FIDELITY_LOCK,
    '',
    `标题：${draft.title}`,
    draft.plot_summary ? `剧情：${draft.plot_summary}` : '',
    draft.characters?.length
      ? `人物：${draft.characters.map((c) => `${c.name}${c.appearance ? `（${c.appearance}）` : ''}`).join('；')}`
      : '',
    note
      ? `用户换演/改写说明：${note}`
      : (creative
        ? '用户换演说明：用参考图替换角色长相/性别；场景用自研「同地点类型」场景板（原片病房仍画病房），勿照抄原片像素，也勿换场地类型。'
        : '用户换演说明：按参考图替换对应人物外貌服装。'),
    '',
    paceHint,
    creative
      ? '素材要求：至少 1 张角色定妆/三视图；建议再挂同地点类型的自研场景板（如病房仍病房）。禁止因改职业把医院改成工作室。参考图须标清「图N=角色/场景」。'
      : '对白默认跟@视频1原声；仅按【对白改口·按秒】替换列出的句子。',
    draft.dialogue_lock
      || '【对白改口·按秒】未列出的句子一律跟@视频1原声。若只需改职业关键词，用「约Xs：原「…」→「…」」列出；禁止另写残缺全片白名单。',
    draft.beat_sheet || '',
    '即使无法挂参考视频：仍须按上方【逐镜锁定】与对白改口表精细复刻；禁止另编无关剧情或漏掉收束句。',
    REMAKE_NO_SUBTITLE_LOCK,
  ]
  return lines.filter(Boolean).join('\n')
}

export function remakeScriptAskText(draft: RemakeDraft, userNote?: string): string {
  const note = String(userNote || '').trim()
  const script = String(draft.script_prompt || '').trim() || draftRemakeScriptPrompt({ draft, userNote: note })
  const pipeline = draft.pipeline || classifyRemakePipeline(draft.duration_sec)
  const targetSec = snapRemakeTargetDuration(draft.duration_sec, pipeline)
  const creative = remakeNoteLooksLikeCreativeRemake(note || script)
  return [
    pipeline === 'long_prompt'
      ? `原片约 ${Math.round(draft.duration_sec)} 秒：请本机按最长 ${MID_REMAKE_MAX_SEC}s 切多段，逐段 S 2.5 Flash·480p 复刻，成功后用剪映 Skill 拼接。`
      : `原片约 ${Math.round(draft.duration_sec)} 秒 → 按 ${targetSec} 秒档位用 S 2.5 Flash·480p 挂参直出（可略加快语速/压缩冗余）。`,
    creative
      ? '本条为创意复刻：角色长相/性别按参考图换掉；地点类型跟原片（病房仍病房），自研场景图只重画同场地，禁止改成工作室等其它场地。'
      : '默认只换人物外貌，场景主题跟原片。',
    '请先确认下面这份出片剧本/提示词；可直接回复「确认剧本」，或把要改的句子发我。',
    '',
    '—— 剧本草稿 ——',
    script,
    '—— 草稿结束 ——',
  ].join('\n')
}

export async function prepareRemakeFromShareUrl(shareUrl: string): Promise<RemakeDraft> {
  const prepared = await prepareViralRemake(shareUrl)
  const pipeline = prepared.pipeline || classifyRemakePipeline(prepared.duration_sec)
  // short/mid：用挂参 clip；long：保留完整源片
  const path = pipeline === 'long_prompt'
    ? prepared.source_path
    : (prepared.segments?.[0]?.path || prepared.source_path)
  const sourcePath = String(path || prepared.source_path).replace(/^\/+/, '')
  const upstream = getRemakeUpstreamOptions()
  const model = remakeDefaultModelForPipeline(pipeline)

  let beat_sheet = ''
  let dialogue_lock = ''
  let fineSummary: string | undefined
  try {
    const fine = await analyzeRemakeFineDetail({
      sourcePath,
      durationSec: prepared.duration_sec,
    })
    beat_sheet = fine.beat_sheet
    dialogue_lock = fine.dialogue_lock
    fineSummary = fine.plot_summary
  } catch {
    /* 精细分析失败不阻断下载复刻 */
  }

  return {
    source_path: sourcePath,
    source_url: prepared.source_url,
    title: prepared.title,
    duration_sec: prepared.duration_sec,
    mode_hint: prepared.mode_hint || undefined,
    cover_url: prepared.cover_url,
    plot_summary: fineSummary,
    beat_sheet: beat_sheet || undefined,
    dialogue_lock: dialogue_lock || undefined,
    pipeline,
    model,
    resolution: upstream.default_resolution,
  }
}

export function remakeAskRefsText(draft: RemakeDraft): string {
  const pipeline = draft.pipeline || 'mid_ref'
  const pipelineHint = pipeline === 'long_prompt'
    ? `原片较长（>${MID_REMAKE_MAX_SEC}s）：请本机裁成多段（每段≤${MID_REMAKE_MAX_SEC}s），逐段 S 2.5 Flash·480p 复刻，全部成功后用剪映 Skill 拼接。`
    : `约 ${Math.round(draft.duration_sec)} 秒：固定 S 2.5 Flash·480p 挂参直出（最长约 ${MID_REMAKE_MAX_SEC}s）；出片前会把剧本发给你确认。`
  const lines = [
    `已拿到原片「${draft.title}」（约 ${Math.round(draft.duration_sec)} 秒${draft.mode_hint ? `；${draft.mode_hint}` : ''}）。`,
    pipelineHint,
    '默认：只换人物外貌，场景/主题跟原片。',
    '若要改职业（如设计师→做AI漫剧）：准备①角色定妆图（长相+性别）②同地点类型的自研场景板（原片病房→仍画病房，不是漫剧工作室）。地点类型默认跟原片。',
    '',
    '接下来请告诉我怎么换演：',
    '1) 先 upload_file 上传参考图（角色必传；建议再加同地点场景板）',
    '2) 说清替换关系，例如：「图1换男主，图2=病房场景」——不要把医院改成工作室，除非你明确说换场景',
    '',
    '也可以先说「先出资产图」：默认按**原片画风**出人物四视图 + 同地点场景板（尽量贴合原片，不另换皮克斯/国风模板）；图出齐后须回复「确认资产」才能继续复刻。',
    '资产确认且材料齐了可以说「开始复刻」；会先确认剧本，再确认（固定 S 2.5 Flash · 480p，不用 Fast）。',
  ]
  if (draft.plot_summary) {
    lines.splice(2, 0, `剧情理解：${draft.plot_summary}`)
  }
  if (draft.characters?.length) {
    lines.splice(3, 0, `识别人物：${draft.characters.map((c) => c.name).join('、')}`)
  }
  return lines.join('\n')
}

/** 把会话里的媒体 URL 收成本站 static 路径 */
export function toStaticMediaPath(url: string): string | null {
  const raw = String(url || '').trim()
  if (!raw) return null
  if (raw.startsWith('static/')) return raw
  if (raw.startsWith('/static/')) return raw.slice(1)
  try {
    const u = new URL(raw)
    const idx = u.pathname.indexOf('/static/')
    if (idx >= 0) return u.pathname.slice(idx + 1)
  } catch {
    /* ignore */
  }
  if (raw.startsWith('/') && raw.includes('static/')) {
    return raw.replace(/^\/+/, '')
  }
  return null
}

export function collectRemakeImagePaths(message: string, extraUrls: string[] = []): string[] {
  const urls = [
    ...extraUrls,
    ...(String(message || '').match(/https?:\/\/[^\s)\]}'"]+/g) || []),
    ...(String(message || '').match(/\/?static\/[^\s)\]}'"]+/g) || []),
  ]
  const out: string[] = []
  for (const u of urls) {
    const p = toStaticMediaPath(u)
    if (p && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(p) && !out.includes(p)) out.push(p)
  }
  return out.slice(0, 9)
}

export function stripRemakeCommandHints(text: string): string {
  return String(text || '')
    .replace(DOUYIN_URL_RE, ' ')
    .replace(/https?:\/\/[^\s]+/g, ' ')
    .replace(/\/?static\/[^\s]+/g, ' ')
    .replace(/开始复刻|直接复刻|生成视频|出片|提交|开干|开始生成|先出资产|只要资产|分析剧情|确认剧本|剧本确认|确认提示词|确认资产|资产确认|重出资产/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
