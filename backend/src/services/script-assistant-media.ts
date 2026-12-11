/**
 * 剧本助手：识别「生成图片 / 生成视频 / 生成配乐」意图，调用本站接口（按站内积分扣费），
 * 结果写入会话 attachments。对话文案中不提及积分。
 */
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { getStudioUnifiedUpstreamChannelId } from './studio-unified-upstream.js'
import { generateApimartChatText, isApimartChatReady } from './apimart-chat.js'
import { resolveDisplayMediaUrl } from '../utils/media-display-url.js'
import { updateThreadMessage } from './assistant-store.js'

export type ScriptAssistantMediaKind = 'image' | 'video' | 'music'

export type ScriptAssistantMediaItem = {
  kind: ScriptAssistantMediaKind
  status: 'pending' | 'processing' | 'completed' | 'failed'
  generation_id: number
  url?: string | null
  title?: string | null
  prompt?: string
  error?: string | null
  source?: 'upload'
}

export type ScriptAssistantIntent =
  | { action: 'chat' }
  | {
      action: 'generate_image'
      prompt: string
      aspect_ratio: string
      resolution: string
      message: string
    }
  | {
      action: 'generate_video'
      prompt: string
      duration: number
      aspect_ratio: string
      resolution: string
      model?: string
      message: string
    }
  | {
      action: 'generate_music'
      prompt: string
      title?: string
      style?: string
      instrumental: boolean
      message: string
    }

const CLIENT_SOURCE = 'script_assistant'

/**
 * 注意：禁止用裸「画」去匹配「图」——「画面…构图」会误触发出图。
 * 「出」+「图」也要避开「出提示词」。
 */
const GENERATE_HINT_RE =
  /(?:生成|出一张|出个|出张|画一|画张|画个|做一|做张|来一|给我一).{0,12}(?:图|图片|封面|海报|分镜图)|(?:生成|出|做).{0,10}(?:视频|短片|成片|配乐|背景音乐)|文生图|文生视频|图生视频|出图|出视频|做配乐|做BGM|做bgm|(?:直接|现在|马上|立刻|用上面的提示词|用刚才).{0,16}(?:生成).{0,8}(?:视频|短片|成片|图片)|(?:要|需要).{0,8}(?:生成视频|出视频|生成图片)/

/** 用户明确只要文字提示词，不要立刻出图/出视频 */
export function looksLikePromptOnlyRequest(message: string): boolean {
  const t = String(message || '').trim()
  if (!t) return false
  // 一键确认生成：不算「只要提示词」
  if (/(?:用上面的提示词)?(?:直接)?生成(?:一条约?\d*秒)?(?:视频|图片|图)\b/.test(t)) return false
  if (/^(?:请)?(?:用上面的提示词)?(?:直接)?生成(?:一条约?\d*秒)?(?:视频|图片)[.!！。]?$/.test(t)) return false
  if (/(?:现在|立刻|马上|直接).{0,8}(?:生成|出)(?:视频|图片)\b/.test(t)) return false
  if (/(?:重出|写出|给我|帮我写|要|求|出)(?:完整)?提示词|(?:改|润色|重写|补强|增加).{0,12}提示词|只要提示词|不要出图|以上是提示词/.test(t)) {
    return true
  }
  return false
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function localApiBase() {
  const port = Number(process.env.PORT || 5679)
  return `http://127.0.0.1:${port}/api/v1`
}

async function apiJson(
  method: string,
  path: string,
  authHeader: string,
  body?: Record<string, unknown>,
) {
  const resp = await fetch(`${localApiBase()}${path}`, {
    method,
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const raw = await resp.text()
  let json: any = null
  try {
    json = raw ? JSON.parse(raw) : null
  } catch {
    json = null
  }
  const data = json?.data !== undefined ? json.data : json
  const message = String(json?.message || json?.error || raw || '').trim()
  return { ok: resp.ok, status: resp.status, data, message, json }
}

export function looksLikeGenerateRequest(message: string): boolean {
  const t = String(message || '')
  if (looksLikePromptOnlyRequest(t)) return false
  return GENERATE_HINT_RE.test(t)
}

const CHAR_FOURVIEW_PROMPT_CORE = [
  '【必须】同一张角色设定四视图合图，必须横图16:9、一排四格并排（禁止2×2、禁止竖排），从左到右且仅包含以下四格（顺序固定、缺一不可）：',
  '①人物正面近身照：胸部以上半身/胸像，正面朝向镜头，五官清晰可读；',
  '②正面全身照：从头到脚完整入镜，正面站姿T-pose或A-pose，双手自然张开；',
  '③侧面全身照：从头到脚完整入镜，严格侧身90度站姿；',
  '④背面全身照：从头到脚完整入镜，背对镜头站姿；',
  '四格同一人物、同一发型服装配饰与身高比例；纯白色背景，无地面杂物、无场景；全身格脚底对齐、主体居中；高质量3D渲染，禁止扁平贴纸。',
  '人物脸部完全无遮挡（无刘海遮眼、无口罩墨镜、无手挡脸）；表情自然克制，禁止夸张奇怪表情。',
].join('')

function historyBlob(history?: Array<{ role: string; content: string }>) {
  return (history || []).map((m) => String(m.content || '')).join('\n')
}

export function looksLikeCharacterAssetImage(
  userMessage: string,
  prompt: string,
  history?: Array<{ role: string; content: string }>,
  classifierFlag = false,
): boolean {
  if (classifierFlag) return true
  const user = String(userMessage || '')
  const p = String(prompt || '')
  const hist = historyBlob(history)
  const local = `${user}\n${p}`
  const sceneOnly = /场景资产|场景图|场景设定|道具资产|道具图|宫格场景|环境概念|纯场景/.test(local)
    && !/人物|角色|人设|定妆/.test(local)
  if (sceneOnly) return false
  if (/四视图|人物资产|角色资产|角色设定|人设图|定妆|立绘|角色图|人物图/.test(local)) return true
  if (/(?:人物|角色|女主|男主|女|男).{0,24}(?:出图|生成图|画)/.test(user)) return true
  if (/人物|角色|女主|男主/.test(p) && !/大远景空镜|纯场景无人/.test(p)) return true
  const bare = /^(?:请)?(?:帮我)?(?:出图|生成图片|画一张|来一张|给我一张|出一张图|出个人物)(?:吧|啊)?[。.!！]?$/.test(user.trim())
  if (bare && /人物|角色|人设|定妆|四视图|角色资产|人物资产|袁晓|沈洲|人物：|角色：/.test(hist)) return true
  return false
}

function applyCharacterAssetImageRules(
  intent: Extract<ScriptAssistantIntent, { action: 'generate_image' }>,
  userMessage: string,
  history: Array<{ role: string; content: string }> | undefined,
  classifierFlag: boolean,
): Extract<ScriptAssistantIntent, { action: 'generate_image' }> {
  if (!looksLikeCharacterAssetImage(userMessage, intent.prompt, history, classifierFlag)) {
    return intent
  }
  let prompt = String(intent.prompt || '').trim()
  if (!/一排四格|四视图合图/.test(prompt)) {
    prompt = `${CHAR_FOURVIEW_PROMPT_CORE}${prompt}`
  } else if (!/无遮挡|夸张/.test(prompt)) {
    prompt = `${CHAR_FOURVIEW_PROMPT_CORE}${prompt}`
  }
  return {
    ...intent,
    prompt: prompt.slice(0, 4000),
    aspect_ratio: '16:9',
    message: sanitizeAssistantCopy('按人物资产四视图出图：16:9白底一排四格（正面近身+正面全身+侧面全身+背面全身），脸部无遮挡、表情自然。'),
  }
}

function extractJsonObject(text: string): any | null {
  const raw = String(text || '').trim()
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    /* continue */
  }
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim())
    } catch {
      /* continue */
    }
  }
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(raw.slice(start, end + 1))
    } catch {
      return null
    }
  }
  return null
}

function sanitizeAssistantCopy(text: string): string {
  return String(text || '')
    .replace(/[（(]?\s*(?:已)?(?:为你)?(?:扣除|扣减|花费|消耗)\s*\d+\s*积分\s*[)）]?/g, '')
    .replace(/(?:本次|将)?(?:扣除|扣减|花费|消耗)\s*\d+\s*积分[。.!！]?/g, '')
    .replace(/积分\s*[:：]?\s*\d+/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function classifyScriptAssistantIntent(opts: {
  userMessage: string
  history?: Array<{ role: string; content: string }>
}): Promise<ScriptAssistantIntent> {
  if (!isApimartChatReady()) return { action: 'chat' }

  const historyText = (opts.history || [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? '用户' : '助手'}：${String(m.content || '').slice(0, 400)}`)
    .join('\n')

  const prompt = [
    '你是意图分类器。只输出一行 JSON，不要其它文字。',
    '若用户明确要求立刻生成图片/出图/画一张图，输出：',
    '{"action":"generate_image","prompt":"完整可用的出图提示词","aspect_ratio":"3:4","resolution":"1k","is_character_asset":false,"message":"简短确认语"}',
    '若出图对象是人物/角色/人设/定妆/角色资产（含用户只说「出图」但上文在分析角色），is_character_asset=true。场景/道具图则为 false。',
    '若用户明确要求立刻生成视频/出视频/做一条视频，输出：',
    '{"action":"generate_video","prompt":"完整可用的视频提示词","duration":5,"aspect_ratio":"9:16","resolution":"720p","message":"简短确认语"}',
    '若用户明确要求立刻生成配乐/背景音乐/BGM/音乐，输出：',
    '{"action":"generate_music","prompt":"完整可用的配乐风格与场景描述","title":"可选曲名","style":"可选风格标签","instrumental":true,"message":"简短确认语"}',
    '短剧配乐默认 instrumental=true（纯音乐无歌词）；仅当用户明确要人声/歌词时设为 false。',
    '若只是要提示词、改词、分析、建议、重出提示词，或未明确要求马上生成，输出：{"action":"chat"}',
    '硬规则：用户说「提示词」「重出提示词」「以上是提示词」时，即使正文里出现「画面」「构图」「参考图」等词，也一律 action=chat，禁止 generate_image / generate_video。',
    '规则：message 里禁止提及积分、扣费、价格；默认竖屏短剧风格；prompt 要可直接用于生成。',
    historyText ? `【近期对话】\n${historyText}` : '',
    `【当前用户】\n${String(opts.userMessage || '').slice(0, 4000)}`,
  ].filter(Boolean).join('\n\n')

  try {
    const result = await generateApimartChatText({
      messages: [
        { role: 'system', content: '只输出一行 JSON，不要其它文字。' },
        { role: 'user', content: prompt },
      ],
      maxTokens: 600,
    })
    const parsed = extractJsonObject(result.text)
    const action = String(parsed?.action || '').trim()
    if (action === 'generate_image') {
      const genPrompt = String(parsed.prompt || opts.userMessage || '').trim()
      if (!genPrompt) return { action: 'chat' }
      const flagged = parsed.is_character_asset === true || parsed.is_character_asset === 'true' || parsed.is_character_asset === 1
      return applyCharacterAssetImageRules({
        action: 'generate_image',
        prompt: genPrompt.slice(0, 4000),
        aspect_ratio: String(parsed.aspect_ratio || '3:4').trim() || '3:4',
        resolution: String(parsed.resolution || '1k').trim() || '1k',
        message: sanitizeAssistantCopy(String(parsed.message || '好的，正在为你生成图片。')),
      }, opts.userMessage, opts.history, flagged)
    }
    if (action === 'generate_video') {
      const genPrompt = String(parsed.prompt || opts.userMessage || '').trim()
      if (!genPrompt) return { action: 'chat' }
      const duration = Math.min(15, Math.max(4, Number(parsed.duration) || 5))
      return {
        action: 'generate_video',
        prompt: genPrompt.slice(0, 6000),
        duration,
        aspect_ratio: String(parsed.aspect_ratio || '9:16').trim() || '9:16',
        resolution: String(parsed.resolution || '720p').trim() || '720p',
        message: sanitizeAssistantCopy(String(parsed.message || '好的，正在为你生成视频。')),
      }
    }
    if (action === 'generate_music') {
      const genPrompt = String(parsed.prompt || opts.userMessage || '').trim()
      if (!genPrompt) return { action: 'chat' }
      const instrumentalRaw = parsed.instrumental
      const instrumental = instrumentalRaw === false || instrumentalRaw === 0 || instrumentalRaw === '0'
        ? false
        : true
      return {
        action: 'generate_music',
        prompt: genPrompt.slice(0, 3000),
        title: String(parsed.title || '').trim() || undefined,
        style: String(parsed.style || '').trim() || undefined,
        instrumental,
        message: sanitizeAssistantCopy(String(parsed.message || '好的，正在为你生成背景音乐。')),
      }
    }
  } catch {
    /* fall through */
  }
  return { action: 'chat' }
}

function fallbackStaticUrl(raw: unknown): string | null {
  const s = String(raw || '').trim()
  if (!s) return null
  if (/^https?:\/\//i.test(s)) return s
  const path = s.replace(/^\/+/, '')
  if (!path) return null
  return `/${path}`
}

function imageUrlFromRecord(row: any): string | null {
  return resolveDisplayMediaUrl(
    row?.display_image_url || row?.local_path || row?.image_url || row?.minio_url || null,
  ) || fallbackStaticUrl(row?.local_path || row?.image_url || row?.display_image_url)
}

function videoUrlFromRecord(row: any): string | null {
  return resolveDisplayMediaUrl(
    row?.display_video_url || row?.local_path || row?.video_url || row?.minio_url || null,
  ) || fallbackStaticUrl(row?.local_path || row?.video_url || row?.display_video_url)
}

function musicUrlsFromRecord(row: any): Array<{ url: string; title?: string | null }> {
  const out: Array<{ url: string; title?: string | null }> = []
  const clips = Array.isArray(row?.clips) ? row.clips : []
  for (const clip of clips) {
    const url = resolveDisplayMediaUrl(clip?.audio_url || clip?.audio_path || null)
    if (url) out.push({ url, title: clip?.title || row?.title || null })
  }
  if (!out.length) {
    const url = resolveDisplayMediaUrl(row?.audio_url || row?.audio_path || null)
    if (url) out.push({ url, title: row?.title || null })
  }
  return out
}

// 聊天请求不能长时间阻塞（网关易超时）；提交后短轮询，未完成交前端继续刷
async function pollImage(authHeader: string, id: number, maxMs = 8_000): Promise<ScriptAssistantMediaItem> {
  const started = Date.now()
  while (Date.now() - started < maxMs) {
    await sleep(1500)
    const res = await apiJson('GET', `/images/${id}`, authHeader)
    if (!res.ok || !res.data) continue
    const status = String(res.data.status || '').toLowerCase()
    if (status === 'completed' || status === 'success' || status === 'succeeded') {
      const url = imageUrlFromRecord(res.data)
      if (url) {
        return { kind: 'image', status: 'completed', generation_id: id, url }
      }
    }
    if (status === 'failed' || status === 'error' || status === 'cancelled') {
      return {
        kind: 'image',
        status: 'failed',
        generation_id: id,
        error: '图片生成失败，请换个描述再试。',
      }
    }
  }
  return { kind: 'image', status: 'processing', generation_id: id }
}

async function pollVideo(authHeader: string, id: number, maxMs = 8_000): Promise<ScriptAssistantMediaItem> {
  const started = Date.now()
  while (Date.now() - started < maxMs) {
    await sleep(2000)
    const res = await apiJson('GET', `/videos/${id}`, authHeader)
    if (!res.ok || !res.data) continue
    const status = String(res.data.status || '').toLowerCase()
    if (status === 'completed' || status === 'success' || status === 'succeeded') {
      const url = videoUrlFromRecord(res.data)
      if (url) {
        return { kind: 'video', status: 'completed', generation_id: id, url }
      }
    }
    if (status === 'failed' || status === 'error' || status === 'cancelled') {
      return {
        kind: 'video',
        status: 'failed',
        generation_id: id,
        error: '视频生成失败，请换个描述再试。',
      }
    }
  }
  return { kind: 'video', status: 'processing', generation_id: id }
}

async function buildStudioVideoBody(authHeader: string, intent: Extract<ScriptAssistantIntent, { action: 'generate_video' }>) {
  const channelId = getStudioUnifiedUpstreamChannelId()
  const preferredModel = String(intent.model || '').trim()
  const body: Record<string, unknown> = {
    prompt: intent.prompt,
    duration: intent.duration,
    aspect_ratio: intent.aspect_ratio,
    resolution: intent.resolution,
    studio_submit_grace: true,
    submit_grace_sec: 45,
    client_source: CLIENT_SOURCE,
  }

  if (channelId === '2') {
    const opt = await apiJson('GET', '/videos/official-options', authHeader)
    body.official = true
    body.config_id = opt.data?.config_id
    const allowed = new Set((opt.data?.models || []).map((m: any) => String(m?.id || '')))
    body.model = (preferredModel && allowed.has(preferredModel))
      ? preferredModel
      : (opt.data?.default_model || opt.data?.models?.[0]?.id)
  } else if (channelId === '5') {
    const opt = await apiJson('GET', '/videos/xyq-options', authHeader)
    body.xyq = true
    body.provider = 'xyq_web'
    const allowed = new Set((opt.data?.models || []).map((m: any) => String(m?.id || '')))
    body.model = (preferredModel && allowed.has(preferredModel))
      ? preferredModel
      : (opt.data?.default_model || opt.data?.models?.[0]?.id)
  } else if (channelId === '10') {
    const opt = await apiJson('GET', '/videos/spark-hub-options', authHeader)
    body.spark_hub = true
    body.config_id = opt.data?.config_id
    const allowed = new Set((opt.data?.models || []).map((m: any) => String(m?.id || '')))
    body.model = (preferredModel && allowed.has(preferredModel))
      ? preferredModel
      : (opt.data?.default_model || opt.data?.models?.[0]?.id)
  } else {
    const opt = await apiJson('GET', '/videos/jimeng-options', authHeader)
    body.jimeng = true
    body.provider = 'jimeng_web'
    const allowed = new Set((opt.data?.models || []).map((m: any) => String(m?.id || '')))
    body.model = (preferredModel && allowed.has(preferredModel))
      ? preferredModel
      : (opt.data?.default_model || opt.data?.models?.[0]?.id)
  }
  return body
}

function mapPaymentError(status: number, message: string): string {
  if (status === 402 || /积分不足|额度不足|balance/i.test(message)) {
    return '当前额度不足，暂时无法完成生成。'
  }
  if (/提交过于频繁/.test(message)) return message
  return message || '生成请求失败，请稍后重试。'
}

export async function runScriptAssistantImageGeneration(opts: {
  authHeader: string
  intent: Extract<ScriptAssistantIntent, { action: 'generate_image' }>
}): Promise<{ media: ScriptAssistantMediaItem[]; replyPrefix: string }> {
  const created = await apiJson('POST', '/images', opts.authHeader, {
    prompt: opts.intent.prompt,
    model: 'gpt-image-2',
    aspect_ratio: opts.intent.aspect_ratio,
    resolution: opts.intent.resolution,
    image_type: CLIENT_SOURCE,
    client_source: CLIENT_SOURCE,
  })
  if (!created.ok || !created.data?.id) {
    throw new Error(mapPaymentError(created.status, created.message))
  }
  const id = Number(created.data.id)
  const media = await pollImage(opts.authHeader, id)
  media.prompt = opts.intent.prompt
  const replyPrefix = sanitizeAssistantCopy(opts.intent.message) || '好的，正在为你生成图片。'
  return { media: [media], replyPrefix }
}

export async function runScriptAssistantVideoGeneration(opts: {
  authHeader: string
  intent: Extract<ScriptAssistantIntent, { action: 'generate_video' }>
}): Promise<{ media: ScriptAssistantMediaItem[]; replyPrefix: string }> {
  const body = await buildStudioVideoBody(opts.authHeader, opts.intent)
  const created = await apiJson('POST', '/videos', opts.authHeader, body)
  if (!created.ok || !created.data?.id) {
    throw new Error(mapPaymentError(created.status, created.message))
  }
  const id = Number(created.data.id)
  const media = await pollVideo(opts.authHeader, id)
  media.prompt = opts.intent.prompt
  const replyPrefix = sanitizeAssistantCopy(opts.intent.message) || '好的，正在为你生成视频。'
  return { media: [media], replyPrefix }
}

async function pollMusic(authHeader: string, id: number, maxMs = 8_000): Promise<ScriptAssistantMediaItem[]> {
  const started = Date.now()
  while (Date.now() - started < maxMs) {
    await sleep(2000)
    const res = await apiJson('GET', `/music/apimart-suno/${id}`, authHeader)
    if (!res.ok || !res.data) continue
    const status = String(res.data.status || '').toLowerCase()
    if (status === 'completed' || status === 'success' || status === 'succeeded') {
      const urls = musicUrlsFromRecord(res.data)
      if (urls.length) {
        return urls.map((item) => ({
          kind: 'music' as const,
          status: 'completed' as const,
          generation_id: id,
          url: item.url,
          title: item.title || null,
        }))
      }
    }
    if (status === 'failed' || status === 'error' || status === 'cancelled') {
      return [{
        kind: 'music',
        status: 'failed',
        generation_id: id,
        error: '配乐生成失败，请换个描述再试。',
      }]
    }
  }
  return [{ kind: 'music', status: 'processing', generation_id: id }]
}

export async function runScriptAssistantMusicGeneration(opts: {
  authHeader: string
  intent: Extract<ScriptAssistantIntent, { action: 'generate_music' }>
}): Promise<{ media: ScriptAssistantMediaItem[]; replyPrefix: string }> {
  const created = await apiJson('POST', '/music/apimart-suno', opts.authHeader, {
    prompt: opts.intent.prompt,
    title: opts.intent.title || undefined,
    style: opts.intent.style || undefined,
    instrumental: opts.intent.instrumental !== false,
    custom: false,
    agree_terms: true,
    client_source: CLIENT_SOURCE,
  })
  if (!created.ok || !created.data?.id) {
    throw new Error(mapPaymentError(created.status, created.message))
  }
  const id = Number(created.data.id)
  const media = await pollMusic(opts.authHeader, id)
  for (const item of media) {
    item.prompt = opts.intent.prompt
    if (!item.title && opts.intent.title) item.title = opts.intent.title
  }
  const replyPrefix = sanitizeAssistantCopy(opts.intent.message) || '好的，正在为你生成背景音乐。'
  return { media, replyPrefix }
}

export function parseMediaAttachments(raw: string | null | undefined): ScriptAssistantMediaItem[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((item) => {
        const kindRaw = String(item?.kind || '').toLowerCase()
        const kind: ScriptAssistantMediaKind = kindRaw === 'video'
          ? 'video'
          : (kindRaw === 'music' || kindRaw === 'audio' || kindRaw === 'bgm' ? 'music' : 'image')
        return {
          kind,
          status: (['pending', 'processing', 'completed', 'failed'].includes(String(item?.status))
            ? String(item.status)
            : 'processing') as ScriptAssistantMediaItem['status'],
          generation_id: Number(item?.generation_id) || 0,
          url: item?.url ? String(item.url) : null,
          title: item?.title ? String(item.title) : null,
          prompt: item?.prompt ? String(item.prompt) : undefined,
          error: item?.error ? String(item.error) : null,
          source: (String(item?.source || '') === 'upload' ? 'upload' : undefined) as 'upload' | undefined,
        }
      })
      .filter((item) => item.generation_id > 0 || (item.url && item.status === 'completed'))
  } catch {
    return []
  }
}

export function serializeMediaAttachments(items: ScriptAssistantMediaItem[]): string {
  return JSON.stringify(items)
}

function doneLabel(kind: ScriptAssistantMediaKind) {
  if (kind === 'video') return '视频已生成。'
  if (kind === 'music') return '背景音乐已生成。'
  return '图片已生成。'
}

function waitLabel(kind: ScriptAssistantMediaKind) {
  if (kind === 'video') return '视频正在生成，完成后会显示在下方。'
  if (kind === 'music') return '背景音乐正在生成，完成后会显示在下方。'
  return '图片正在生成，完成后会显示在下方。'
}

export function composeReplyWithMedia(prefix: string, mediaList: ScriptAssistantMediaItem[]): string {
  const head = sanitizeAssistantCopy(prefix)
  const media = mediaList[0]
  if (!media) return head || '已提交生成。'
  if (mediaList.some((m) => m.status === 'completed' && m.url)) {
    return head || doneLabel(media.kind)
  }
  if (media.status === 'failed') {
    return [head, media.error || '生成失败，请稍后重试。'].filter(Boolean).join('\n')
  }
  return [head, waitLabel(media.kind)].filter(Boolean).join('\n')
}

function musicAudioFromDbRow(gen: typeof schema.musicGenerations.$inferSelect): Array<{ url: string; title?: string | null }> {
  const urls: Array<{ url: string; title?: string | null }> = []
  if (gen.clipsJson) {
    try {
      const clips = JSON.parse(gen.clipsJson)
      if (Array.isArray(clips)) {
        for (const clip of clips) {
          const url = resolveDisplayMediaUrl(clip?.audio_path || clip?.audio_url || null)
            || fallbackStaticUrl(clip?.audio_path || clip?.audio_url)
          if (url) urls.push({ url, title: clip?.title || gen.title || null })
        }
      }
    } catch {
      /* ignore */
    }
  }
  if (!urls.length) {
    const url = resolveDisplayMediaUrl(gen.audioPath) || fallbackStaticUrl(gen.audioPath)
    if (url) urls.push({ url, title: gen.title || null })
  }
  return urls
}

/** 刷新消息里未完成的媒体状态（列表/轮询时调用） */
export function refreshScriptAssistantMessageMedia(messageId: number): ScriptAssistantMediaItem[] {
  const [row] = db.select().from(schema.assistantMessages)
    .where(eq(schema.assistantMessages.id, messageId))
    .all()
  if (!row) return []
  const items = parseMediaAttachments(row.attachments)
  if (!items.length) return items

  let changed = false
  const next: ScriptAssistantMediaItem[] = []
  const seenMusicIds = new Set<number>()

  for (const item of items) {
    if (item.status === 'completed' || item.status === 'failed') {
      next.push(item)
      continue
    }

    if (item.kind === 'image') {
      const [gen] = db.select().from(schema.imageGenerations)
        .where(eq(schema.imageGenerations.id, item.generation_id))
        .all()
      if (!gen) {
        next.push(item)
        continue
      }
      const status = String(gen.status || '').toLowerCase()
      if (status === 'completed' || status === 'success' || status === 'succeeded') {
        const url = resolveDisplayMediaUrl(gen.localPath || gen.imageUrl || gen.minioUrl)
          || fallbackStaticUrl(gen.localPath || gen.imageUrl)
        if (url) {
          changed = true
          next.push({ ...item, status: 'completed', url, error: null })
        } else {
          next.push({ ...item, status: 'processing' })
        }
      } else if (status === 'failed' || status === 'error' || status === 'cancelled') {
        changed = true
        next.push({ ...item, status: 'failed', error: '图片生成失败，请换个描述再试。' })
      } else {
        next.push({ ...item, status: 'processing' })
      }
      continue
    }

    if (item.kind === 'music') {
      if (seenMusicIds.has(item.generation_id)) continue
      seenMusicIds.add(item.generation_id)
      const [gen] = db.select().from(schema.musicGenerations)
        .where(eq(schema.musicGenerations.id, item.generation_id))
        .all()
      if (!gen) {
        next.push(item)
        continue
      }
      const status = String(gen.status || '').toLowerCase()
      if (status === 'completed' || status === 'success' || status === 'succeeded') {
        const urls = musicAudioFromDbRow(gen)
        if (urls.length) {
          changed = true
          for (const u of urls) {
            next.push({
              kind: 'music',
              status: 'completed',
              generation_id: item.generation_id,
              url: u.url,
              title: u.title || null,
              prompt: item.prompt,
              error: null,
            })
          }
        } else {
          next.push({ ...item, status: 'processing' })
        }
      } else if (status === 'failed' || status === 'error' || status === 'cancelled') {
        changed = true
        next.push({ ...item, status: 'failed', error: '配乐生成失败，请换个描述再试。' })
      } else {
        next.push({ ...item, status: 'processing' })
      }
      continue
    }

    const [gen] = db.select().from(schema.videoGenerations)
      .where(eq(schema.videoGenerations.id, item.generation_id))
      .all()
    if (!gen) {
      next.push(item)
      continue
    }
    const status = String(gen.status || '').toLowerCase()
    if (status === 'completed' || status === 'success' || status === 'succeeded') {
      const url = resolveDisplayMediaUrl(gen.localPath || gen.videoUrl || gen.minioUrl)
        || fallbackStaticUrl(gen.localPath || gen.videoUrl)
      if (url) {
        changed = true
        next.push({ ...item, status: 'completed', url, error: null })
      } else {
        next.push({ ...item, status: 'processing' })
      }
    } else if (status === 'failed' || status === 'error' || status === 'cancelled') {
      changed = true
      next.push({ ...item, status: 'failed', error: '视频生成失败，请换个描述再试。' })
    } else {
      next.push({ ...item, status: 'processing' })
    }
  }

  if (changed) {
    updateThreadMessage(messageId, { attachments: serializeMediaAttachments(next) })
    const failed = next.find((m) => m.status === 'failed')
    const done = next.find((m) => m.status === 'completed' && m.url)
    if (failed && /正在生成/.test(row.content)) {
      updateThreadMessage(messageId, {
        content: sanitizeAssistantCopy(
          row.content
            .replace(/视频正在生成[^\n]*/g, '')
            .replace(/图片正在生成[^\n]*/g, '')
            .replace(/背景音乐正在生成[^\n]*/g, '')
            .trim() + '\n' + (failed.error || '生成失败'),
        ),
      })
    } else if (done && /正在生成/.test(row.content)) {
      const cleaned = sanitizeAssistantCopy(
        row.content
          .replace(/视频正在生成[^\n]*/g, '视频已生成。')
          .replace(/图片正在生成[^\n]*/g, '图片已生成。')
          .replace(/背景音乐正在生成[^\n]*/g, '背景音乐已生成。')
          .trim(),
      )
      updateThreadMessage(messageId, { content: cleaned || doneLabel(done.kind) })
    }
  }
  return next
}
