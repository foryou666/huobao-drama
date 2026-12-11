/**
 * MCP / Agent-IM：剧本/人物资产出图
 * - 风格必问
 * - 人物统一拼四视图说明
 */
import {
  CHARACTER_3D_FOURVIEW_STYLE_PROMPT,
  CHARACTER_IMAGE_STYLE_PROMPT,
  SCENE_3D_STYLE_PROMPT,
  SCENE_IMAGE_STYLE_PROMPT,
} from '../constants/image-prompt-templates.js'
import { generateApimartChatText, isApimartChatReady } from './apimart-chat.js'

export type AgentImageStyleId = 'match_source' | 'live' | 'semi3d' | 'cartoon3d' | 'guofeng'

export type AgentAssetCharacter = {
  name: string
  appearance?: string
  role?: string
}

export type AgentAssetScene = {
  name: string
  description?: string
}

export type AgentAssetProp = {
  name: string
  description?: string
}

export type AgentAssetBundle = {
  characters: AgentAssetCharacter[]
  scenes: AgentAssetScene[]
  props: AgentAssetProp[]
}

export type AgentAssetDraft = {
  script: string
  mode: 'batch' | 'single'
}

export const AGENT_IMAGE_STYLE_OPTIONS: Array<{
  id: AgentImageStyleId
  label: string
  aliases: string[]
}> = [
  { id: 'match_source', label: '跟原片风格', aliases: ['跟原片', '贴合原片', '原片风格', '原片画风', '同款风格', 'match', 'source'] },
  { id: 'live', label: '仿真人写实', aliases: ['真人', '写实', '实拍', 'live', 'photoreal'] },
  { id: 'semi3d', label: '半写实 3D', aliases: ['半写实', '3d写实', 'semi', 'cg'] },
  { id: 'cartoon3d', label: '3D 卡通', aliases: ['卡通', '皮克斯', 'q版', '粘土', 'cartoon', 'pixar'] },
  { id: 'guofeng', label: '国风 3D', aliases: ['国风', '古风', '中式'] },
]

/** 复刻资产：强制画风贴合原片（有参考图时更强） */
export const REMAKE_SOURCE_STYLE_LOCK = [
  '【画风硬锁·贴合原片】渲染风格、线稿粗细、上色方式、光影对比、材质质感必须尽量贴合参考原片/封面，',
  '禁止擅自换成另一套皮克斯卡通、国风、真人写真或通用半写实模板；',
  '角色五官比例与原片世界观一致（原片偏二次元就保持二次元，偏3D国漫就保持3D国漫）；',
  '仅替换用户要求的人物身份/服装关键词时，也不改变整体画风。',
].join('')

const FOURVIEW_CORE = [
  '【必须】同一张角色设定四视图合图，必须横图16:9、一排四格并排（禁止2×2、禁止竖排），从左到右且仅包含以下四格（顺序固定、缺一不可）：',
  '①人物正面近身照：胸部以上半身/胸像，正面朝向镜头，五官清晰可读；',
  '②正面全身照：从头到脚完整入镜，正面站姿T-pose或A-pose，双手自然张开；',
  '③侧面全身照：从头到脚完整入镜，严格侧身90度站姿；',
  '④背面全身照：从头到脚完整入镜，背对镜头站姿；',
  '四格同一人物、同一发型服装配饰与身高比例；纯白色背景，无地面杂物、无场景；全身格脚底对齐、主体居中；',
  '人物脸部完全无遮挡（无刘海遮眼、无口罩墨镜、无手挡脸）；表情自然克制，禁止夸张奇怪表情。',
].join('')

function stylePrefix(style: AgentImageStyleId): string {
  if (style === 'match_source') {
    return `${REMAKE_SOURCE_STYLE_LOCK}`
  }
  if (style === 'live') {
    return '【画风】高精度仿真人写实，像真人棚拍定妆，自然皮肤毛孔与真实布料，禁止二次元大眼，禁止赛璐珞平涂。'
  }
  if (style === 'cartoon3d') {
    return '【画风】高质量3D卡通/皮克斯风，圆润体积与赛璐璐高光，适合动画短剧，禁止真人毛孔，禁止电影级写实CG。'
  }
  if (style === 'guofeng') {
    return '【画风】高质量3D中国国风，中式服饰发饰与雅致配色，丝绸布料细节，电影级三维渲染，禁止真人实拍。'
  }
  return '【画风】电影级半写实3D渲染（3D写实），精致建模与真实物理材质，禁止真人实拍、禁止扁平贴纸、禁止二次元大眼。'
}

export function looksLikeAssetBatchRequest(message: string): boolean {
  const t = String(message || '')
  return /全部.{0,8}(图片)?资产|所有.{0,8}(图片)?资产|一键.{0,8}资产|自动生成.{0,12}资产|生成.{0,8}(全部|所有).{0,8}资产|剧本.{0,12}(出图|资产)|从剧本.{0,8}生成|批量.{0,8}(人物|角色|资产)/.test(t)
}

export function looksLikeCharacterAssetRequest(message: string): boolean {
  const t = String(message || '')
  if (looksLikeAssetBatchRequest(t)) return true
  return /人物资产|角色资产|四视图|定妆照|定妆图|人设图|角色设定图|角色图|人物图/.test(t)
    || /(?:生成|画|出).{0,6}(?:角色|人物|女主|男主).{0,6}(?:图|资产)/.test(t)
}

export function parseImageStyleFromText(text: string): AgentImageStyleId | null {
  const raw = String(text || '').trim().toLowerCase()
  if (!raw) return null
  // 数字快捷：1…N（含「跟原片」）
  const num = raw.match(/^[1-5]$/)
  if (num) {
    return AGENT_IMAGE_STYLE_OPTIONS[Number(num[0]) - 1]?.id || null
  }
  for (const opt of AGENT_IMAGE_STYLE_OPTIONS) {
    if (raw.includes(opt.id) || raw.includes(opt.label.toLowerCase())) return opt.id
    if (opt.aliases.some((a) => raw.includes(a.toLowerCase()))) return opt.id
  }
  return null
}

export function imageStyleAskText(opts?: { remake?: boolean }): string {
  const lines = AGENT_IMAGE_STYLE_OPTIONS.map((o, i) => `- ${i + 1}. ${o.label}`)
  if (opts?.remake) {
    return [
      '请确认资产画风（直接回复编号或名称）。复刻默认推荐「跟原片风格」，尽量贴合原片渲染与上色：',
      ...lines,
      '',
      '直接回复「确认」或「1」= 跟原片风格。人物资产统一 16:9 白底四视图。',
    ].join('\n')
  }
  return [
    '请先选择图片风格（直接回复编号或名称），再生成资产：',
    ...lines,
    '',
    '人物资产会统一按 16:9 白底四视图出图（正面近身 + 正/侧/背全身）。',
  ].join('\n')
}

export function buildCharacterAssetPrompt(params: {
  style: AgentImageStyleId
  name: string
  appearance?: string
  role?: string
  extra?: string
}): string {
  const traits = [params.appearance, params.role, params.extra].filter(Boolean).join('，')
  const who = traits ? `${params.name}，${traits}` : params.name
  if (params.style === 'match_source') {
    // 跟原片：四视图构图 + 画风锁；不套固定半写实/卡通模板
    return `${stylePrefix(params.style)}${FOURVIEW_CORE}${who}`.slice(0, 4000)
  }
  if (params.style === 'live') {
    // 仿真人同样强制 16:9 一排四格白底，禁止单人肖像/场景背景
    return `${stylePrefix(params.style)}${FOURVIEW_CORE}${who}`.slice(0, 4000)
  }
  if (params.style === 'semi3d') {
    return `${CHARACTER_3D_FOURVIEW_STYLE_PROMPT}${who}`.slice(0, 4000)
  }
  return `${stylePrefix(params.style)}${FOURVIEW_CORE}${who}`.slice(0, 4000)
}

/** 明确是场景资产 / 空镜 / 去人（即使文案里出现「人物」二字也不该强制四视图） */
export function looksLikeSceneAssetPrompt(prompt: string): boolean {
  const t = String(prompt || '')
  if (!t.trim()) return false
  return /场景板|场景设定|场景图|场景资产|空镜|环境锁|environment\s*lock|scene\s*only|去掉图中所有人|只保留干净场景|不出现人物|绝不出现.{0,8}人物|禁止人物|不要人物|没有(?:任何)?人物|无人物|纯场景/.test(t)
}

/** 是否像角色/定妆/换演参考（需强制四视图） */
export function looksLikeCharacterReferencePrompt(prompt: string): boolean {
  const t = String(prompt || '')
  if (!t.trim()) return false
  // 场景意图优先：场景图里常写「不出现人物」，旧逻辑会因「人物」二字误判成角色四视图
  const strongCharIntent = /角色资产|人物资产|定妆|换演|换脸|人设图|四视图|三视图|正面近身|一排四格|角色设定/.test(t)
  if (looksLikeSceneAssetPrompt(t) && !strongCharIntent) return false

  // 去掉否定「人物」后再判，避免「不出现人物」命中 /人物/
  const stripped = t.replace(/不出现人物|绝不出现.{0,8}人物|禁止人物|不要人物|没有(?:任何)?人物|无人物|不出现动物|禁止动物/g, ' ')
  return /角色|人物|男主|女主|定妆|换演|换脸|人设|四视图|三视图|肖像|半身|胸像|portrait|character/i.test(stripped)
}

/**
 * 角色类提示词强制改为 16:9 白底四视图；已是四视图则只补画幅。
 * 供 MCP / POST /images 统一入口使用。
 * 场景资产（scene_id / 场景意图文案）绝不改写。
 */
export function enforceCharacterFourViewPrompt(
  prompt: string,
  opts?: { sceneId?: number | null; imageType?: string | null },
): {
  prompt: string
  aspect_ratio?: string
  enforced: boolean
} {
  const raw = String(prompt || '').trim()
  if (!raw) return { prompt: raw, enforced: false }
  const sceneId = Number(opts?.sceneId)
  if (Number.isFinite(sceneId) && sceneId > 0) {
    return { prompt: raw, enforced: false }
  }
  const imageType = String(opts?.imageType || '').toLowerCase()
  if (imageType.includes('scene')) {
    return { prompt: raw, enforced: false }
  }
  if (looksLikeSceneAssetPrompt(raw) && !/角色资产|人物资产|定妆|四视图|一排四格|正面近身/.test(raw)) {
    return { prompt: raw, enforced: false }
  }
  if (/四视图合图|一排四格|正面近身|全身正面照/.test(raw)) {
    return { prompt: raw, aspect_ratio: '16:9', enforced: false }
  }
  if (!looksLikeCharacterReferencePrompt(raw)) {
    return { prompt: raw, enforced: false }
  }
  return {
    prompt: buildCharacterAssetPrompt({
      style: 'semi3d',
      name: '角色',
      appearance: raw.slice(0, 800),
    }),
    aspect_ratio: '16:9',
    enforced: true,
  }
}

export function buildSceneAssetPrompt(params: {
  style: AgentImageStyleId
  name: string
  description?: string
}): string {
  const base = [params.name, params.description].filter(Boolean).join('，')
  if (params.style === 'match_source') {
    return `${stylePrefix(params.style)}${SCENE_3D_STYLE_PROMPT.replace(
      /【画风】电影级半写实3D渲染[^；]*；?/,
      '【构图】横屏16:9场景设定图；',
    )}${base}`.slice(0, 4000)
  }
  if (params.style === 'live') {
    return `${base}，${SCENE_IMAGE_STYLE_PROMPT}`.slice(0, 4000)
  }
  return `${stylePrefix(params.style)}${SCENE_3D_STYLE_PROMPT}${base}`.slice(0, 4000)
}

export function buildPropAssetPrompt(params: {
  style: AgentImageStyleId
  name: string
  description?: string
}): string {
  const base = [params.name, params.description].filter(Boolean).join('，')
  const look = params.style === 'live'
    ? '电影级道具设定图，白色纯净背景，完整展示道具主体，无人物无场景，高清材质细节'
    : `${stylePrefix(params.style)}道具设定图，白色纯净背景，完整展示道具主体，无人物无场景，高清材质细节`
  return `${base}，${look}`.slice(0, 4000)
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

function fallbackBundleFromScript(script: string): AgentAssetBundle {
  const text = String(script || '')
  const characters: AgentAssetCharacter[] = []
  const nameHits = text.match(/[\u4e00-\u9fff]{2,4}(?=：|:|说|道|问|喊|冷笑|怒道)/g) || []
  for (const name of nameHits) {
    if (characters.some((c) => c.name === name)) continue
    if (/旁白|字幕|画面|镜头|特写|闪回/.test(name)) continue
    characters.push({ name, appearance: '按剧本气质补全外貌与服装' })
    if (characters.length >= 6) break
  }
  if (!characters.length) {
    characters.push({ name: '主角', appearance: '根据剧本文案推断外貌与服装' })
  }
  return { characters, scenes: [], props: [] }
}

/** 从剧本/需求里抽取角色（及可选场景道具） */
export async function extractAssetBundleFromScript(script: string): Promise<AgentAssetBundle> {
  const clipped = String(script || '').trim().slice(0, 12000)
  if (!clipped) return { characters: [], scenes: [], props: [] }

  if (!isApimartChatReady()) {
    return fallbackBundleFromScript(clipped)
  }

  try {
    const result = await generateApimartChatText({
      messages: [
        {
          role: 'system',
          content: '你是短剧资产抽取器。只输出 JSON，不要其它文字。',
        },
        {
          role: 'user',
          content: [
            '从下面剧本/需求中抽取需要生成的图片资产。',
            '输出：{"characters":[{"name":"","appearance":"年龄性别发型服装气质","role":""}],"scenes":[{"name":"","description":""}],"props":[{"name":"","description":""}]}',
            '规则：characters 最多 8 个主要出镜角色；scenes 最多 6；props 最多 6；外貌要具体可画；没有则空数组。',
            '',
            clipped,
          ].join('\n'),
        },
      ],
      maxTokens: 2000,
    })
    const parsed = extractJsonObject(result.text)
    const characters = Array.isArray(parsed?.characters)
      ? parsed.characters
        .map((c: any) => ({
          name: String(c?.name || '').trim(),
          appearance: String(c?.appearance || '').trim() || undefined,
          role: String(c?.role || '').trim() || undefined,
        }))
        .filter((c: AgentAssetCharacter) => c.name)
        .slice(0, 8)
      : []
    const scenes = Array.isArray(parsed?.scenes)
      ? parsed.scenes
        .map((s: any) => ({
          name: String(s?.name || '').trim(),
          description: String(s?.description || '').trim() || undefined,
        }))
        .filter((s: AgentAssetScene) => s.name)
        .slice(0, 6)
      : []
    const props = Array.isArray(parsed?.props)
      ? parsed.props
        .map((p: any) => ({
          name: String(p?.name || '').trim(),
          description: String(p?.description || '').trim() || undefined,
        }))
        .filter((p: AgentAssetProp) => p.name)
        .slice(0, 6)
      : []
    if (!characters.length && !scenes.length && !props.length) {
      return fallbackBundleFromScript(clipped)
    }
    return { characters, scenes, props }
  } catch {
    return fallbackBundleFromScript(clipped)
  }
}

export function stripAssetCommandHints(text: string): string {
  return String(text || '')
    .replace(/全部.{0,8}(图片)?资产|所有.{0,8}(图片)?资产|一键.{0,8}资产|自动生成.{0,12}资产/g, ' ')
    .replace(/请先选择图片风格[\s\S]*$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
