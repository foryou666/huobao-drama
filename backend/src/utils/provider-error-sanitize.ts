import { matchUpstreamErrorMap } from '../services/upstream-error-map.js'

/** 上游余额/额度不足时展示给用户的固定文案（不暴露真实成本与金额） */
export const UPSTREAM_BALANCE_SHORTAGE_USER_MESSAGE = '生成失败：服务账户余额不足，请联系管理员'

/** 上游失败时给用户的固定文案（原文只留设置明细） */
export const USER_UPSTREAM_FAILURE_MESSAGE = '视频生成失败，请稍后重试'

export const UPSTREAM_AUDIO_COPYRIGHT_USER_MESSAGE = '生成失败：画面里的音乐疑似涉及版权，上游拒绝出片'

function isUpstreamAudioCopyright(text: string): boolean {
  return /OutputAudioSensitiveContentDetected|output audio may be related to copyright/i.test(text)
}

/** 本平台积分扣费提示（非上游），保留原样 */
function isPlatformCreditShortage(text: string): boolean {
  return /^积分不足：本次需要\s+\d+\s+积分/.test(text)
    || /^本站积分不足：/.test(text)
    || /^积分不足：批量操作需要/.test(text)
}

/** 版权/审核类业务错误：必须原样展示，不可被金额脱敏误伤 */
function isPreservedBusinessError(text: string): boolean {
  return /受版权保护元素|版权保护|内容审核未通过|未通过内容安全审核|内容安全系统拒绝|参考图包含人脸|真人或未授权肖像/.test(text)
}

/** 检测是否含上游余额、金额、额度等敏感定价信息 */
export function isUpstreamBalanceOrPriceLeak(message?: string | null): boolean {
  const text = String(message || '').trim()
  if (!text) return false

  // 已是脱敏后的固定文案
  if (text === UPSTREAM_BALANCE_SHORTAGE_USER_MESSAGE) return false

  // 本平台积分扣费提示（非上游），保留原样
  if (isPlatformCreditShortage(text)) return false
  if (isPreservedBusinessError(text)) return false

  const lower = text.toLowerCase()

  // 上游常返回人民币金额（勿用裸「元」，否则会误伤「元素」等版权文案）
  if (/(?:¥|￥|人民币)|(?:\d+(?:\.\d+)?\s*元)/.test(text)) return true
  if (/💰/.test(text)) return true
  if (/预扣费|剩余额度|需要预扣费/.test(text)) return true
  if (/上游未返回任务/.test(text)) return true
  if (/可用余额/.test(text)) return true
  if (/当前余额/.test(text)) return true
  if (/remaining[_\s-]?credits?|used[_\s-]?credits?/i.test(text)) return true

  // 通道6 等：积分不足，需要 3.00 积分，当前余额 1.00
  if (/积分不足/.test(text)) return true
  if (/需要\s*[\d.]+?\s*积分/.test(text) && /余额/.test(text)) return true
  // S通道9 等：额度已经用尽，请填充额度。需消耗：84 积分, 剩余：18 积分
  if (/额度.*用尽|用尽.*额度|填充额度/.test(text)) return true
  if (/需消耗/.test(text) && /积分/.test(text)) return true
  if (/剩余\s*[：:.]?\s*[\d.]+?\s*积分/.test(text) && /(?:额度|消耗|用尽|不足)/.test(text)) return true
  // 「充值」单独匹配过宽（易误伤），改为与余额/额度语境绑定
  if (/余额不足|额度不足|次数.*用完|insufficient|quota|depleted|no\s*credit/.test(lower)) {
    return true
  }
  if (/充值/.test(text) && /(?:余额|额度|积分|账户)/.test(text)) return true
  if (/requires\s+[\d.]+/i.test(text)) return true
  if (/"required"\s*:\s*[\d.]+/.test(text) && /"balance"\s*:\s*[\d.]+/.test(text)) {
    return true
  }
  if (/(?:balance|required|amount|cost|price|yuan|rmb|¥)/i.test(text)
    && /(?:不足|insufficient|not enough|exceed|用完)/i.test(text)) {
    return true
  }

  return false
}

/** 本站自己的提示（积分、权限、参数），可以给用户看 */
function isPlatformUserVisibleError(text: string): boolean {
  if (text === UPSTREAM_BALANCE_SHORTAGE_USER_MESSAGE) return true
  if (text === USER_UPSTREAM_FAILURE_MESSAGE) return true
  if (isPlatformCreditShortage(text)) return true
  if (isPreservedBusinessError(text)) return true
  if (/无权|需要管理员权限|仅对\s*lingjing\s*团队开放/.test(text)) return true
  if (/相同内容|提交过于频繁/.test(text)) return true
  if (/任务已结束，无法取消|任务已取消（未提交上游）|用户取消任务/.test(text)) return true
  if (/未配置/.test(text) && /请/.test(text)) return true
  if (/请联系管理员/.test(text)) return true
  if (/请在设置/.test(text)) return true
  if (/需选择|至少需要|请指定 drama_id|请选择/.test(text)) return true
  if (/^通道\d+/.test(text) || /^S通道\d+/.test(text)) return true
  return false
}

function replaceUpstreamBrands(text: string): string {
  return text
    .replace(/小云雀/g, 'S通道5')
    .replace(/扣子/g, 'S通道7')
    .replace(/橙星梦工厂|橙星/g, '通道8')
    .replace(/星月梦/g, 'S通道9')
}

function isOwnPlatformError(text: string): boolean {
  if (isPlatformCreditShortage(text)) return true
  if (/无权|需要管理员权限|仅对\s*lingjing\s*团队开放/.test(text)) return true
  if (/相同内容|提交过于频繁/.test(text)) return true
  if (/任务已结束，无法取消|任务已取消（未提交上游）|用户取消任务/.test(text)) return true
  if (/未配置/.test(text) && /请/.test(text)) return true
  if (/请在设置/.test(text)) return true
  if (/需选择|至少需要|请指定 drama_id|请选择/.test(text)) return true
  if (/^通道\d+/.test(text) || /^S通道\d+/.test(text)) return true
  return false
}

/** 面向用户：不返回上游原文。原文只写入库，供设置明细查看。设置里的对应表可改写未匹配项。 */
export function sanitizeUserFacingProviderError(message?: string | null): string {
  const text = String(message || '').trim()
  if (!text) return text
  if (text === UPSTREAM_BALANCE_SHORTAGE_USER_MESSAGE || text === USER_UPSTREAM_FAILURE_MESSAGE) return text
  if (text === UPSTREAM_AUDIO_COPYRIGHT_USER_MESSAGE || isUpstreamAudioCopyright(text)) {
    return UPSTREAM_AUDIO_COPYRIGHT_USER_MESSAGE
  }
  if (isOwnPlatformError(text)) return replaceUpstreamBrands(text)
  try {
    const hit = matchUpstreamErrorMap(text)
    if (hit?.userMessage) return hit.userMessage
  } catch { /* 表未就绪时退回默认策略 */ }
  if (isUpstreamBalanceOrPriceLeak(text)) return UPSTREAM_BALANCE_SHORTAGE_USER_MESSAGE
  if (isPlatformUserVisibleError(text)) return replaceUpstreamBrands(text)
  return USER_UPSTREAM_FAILURE_MESSAGE
}
