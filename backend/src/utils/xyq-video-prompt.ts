import { enrichPromptWithReferenceLabels, type VideoContentRef } from './seedance-content.js'

/** 小云雀沉浸式短片直出 prompt 上游上限（超长会 internal error） */
export const XYQ_MAX_UPSTREAM_PROMPT_CHARS = 3000

/** 按总时长建议镜头数量（沉浸式短片直出） */
export function suggestXyqShotRange(durationSec: number): { min: number; max: number } {
  const d = Math.round(Number(durationSec) || 10)
  if (d >= 15) return { min: 6, max: 8 }
  if (d >= 10) return { min: 4, max: 6 }
  if (d >= 5) return { min: 2, max: 4 }
  return { min: 1, max: 2 }
}

function countIndustrialShotBlocks(text: string): number {
  return (text.match(/【镜头/g) || []).length
}

function hasDialogueSignals(text: string): boolean {
  return /台词|对白|口型|dialogue|「[^」]+」|“[^”]+”|"[^"]+"/i.test(text)
}

/** 发送上游前附加的 S通道5 直出约束（不改 DB 原文） */
export function buildXyqGenerationConstraints(durationSec: number, compact = false): string {
  const { min, max } = suggestXyqShotRange(durationSec)
  if (compact) {
    return `【S5约束】${durationSec}s须${min}-${max}镜、每镜有台词口型、人物中近景MCU减穿帮、造型光线一致。`
  }
  return [
    '【S通道5生成约束（系统自动附加，请严格执行）】',
    `- 总时长约 ${durationSec} 秒，拆分 ${min}-${max} 个镜头，每镜约 2 秒，节奏紧凑连贯。`,
    '- 每个镜头必须写清角色台词/对白，角色张口说话、口型与对白同步；禁止整段无声纯画面或全程无对白。',
    '- 人物镜头优先中近景 MCU / 近景，面部完整清晰；少用全身大远景，减少背景细节变化以免穿帮。',
    '- 相邻镜头保持人物外观、服装、光线一致，运镜平稳，避免跳剪。',
  ].join('\n')
}

function fitXyqUpstreamPrompt(body: string, durationSec: number): string {
  const full = buildXyqGenerationConstraints(durationSec)
  const sep = '\n\n'
  const max = XYQ_MAX_UPSTREAM_PROMPT_CHARS
  if (body.length + sep.length + full.length <= max) {
    return `${body}${sep}${full}`.trim()
  }
  const compact = buildXyqGenerationConstraints(durationSec, true)
  let budget = max - 1 - compact.length
  if (budget < 200) budget = max - compact.length - 1
  let trimmed = body
  if (trimmed.length > budget) {
    trimmed = trimmed.slice(0, Math.max(0, budget - 1)).trimEnd() + '…'
  }
  return `${trimmed}\n${compact}`.trim()
}

/** 沉浸式短片 API 提交用提示词：参考图头 + 构图校正 + 镜头/对白/穿帮约束 */
export function prepareXyqVideoPrompt(
  prompt: string,
  durationSec: number,
  refs: VideoContentRef[],
): string {
  const duration = Math.round(Number(durationSec) || 10)
  let text = enrichPromptWithReferenceLabels(prompt, refs)
  if (text.includes('【S通道5生成约束')) return text

  const { min } = suggestXyqShotRange(duration)
  const shotBlocks = countIndustrialShotBlocks(text)
  const hints: string[] = []
  if (shotBlocks > 0 && shotBlocks < min) {
    hints.push(`【镜头数提示】当前仅 ${shotBlocks} 个镜头块，${duration} 秒建议至少 ${min} 个镜头块并各自含台词。`)
  }
  if (!hasDialogueSignals(text)) {
    hints.push('【对白提示】请在各镜头中明确写出角色台词与口型表演，禁止无声成片。')
  }
  if (hints.length) text = `${text}\n${hints.join('\n')}`

  return fitXyqUpstreamPrompt(text, duration)
}
