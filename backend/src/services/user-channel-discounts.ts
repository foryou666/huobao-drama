/**
 * 指定用户 × 通道折扣。
 * multiplier：实付比例，0.8 = 8 折；1 / 缺省 = 无折扣。
 * 通道10 另合并「会员常驻 / 限时消耗折」（见 channel10-membership）；取更低倍率。
 */
import { getAppMeta, setAppMeta } from '../db/index.js'
import { getChannel10MembershipDiscountMultiplier } from './channel10-membership.js'

export const USER_CHANNEL_DISCOUNTS_META_KEY = 'user_channel_discounts_v1'

/** 全部可按用户打折的视频通道 */
export const USER_DISCOUNT_CHANNEL_IDS = [
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13',
] as const
export type UserDiscountChannelId = (typeof USER_DISCOUNT_CHANNEL_IDS)[number]

export const USER_DISCOUNT_CHANNEL_LABELS: Record<UserDiscountChannelId, string> = {
  '1': '通道1（橙盟）',
  '2': '通道2（官方）',
  '3': '通道3（AIStartLab）',
  '4': '通道4（即梦）',
  '5': '通道5（小云雀）',
  '6': '通道6（AIGCCC）',
  '7': '通道7（扣子）',
  '8': '通道8（橙星梦）',
  '9': '通道9（星月梦）',
  '10': '通道10（星火）',
  '11': '通道11（BlobDraw）',
  '12': '通道12（Comfy）',
  '13': '特价通道',
}

export type UserChannelDiscountMap = Record<string, Partial<Record<UserDiscountChannelId, number>>>

export function isDiscountChannelId(raw: unknown): raw is UserDiscountChannelId {
  return USER_DISCOUNT_CHANNEL_IDS.includes(String(raw || '').trim() as UserDiscountChannelId)
}

function clampMultiplier(raw: unknown): number | null {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0 || n > 1) return null
  return Math.round(n * 10000) / 10000
}

function readStore(): UserChannelDiscountMap {
  try {
    const raw = getAppMeta(USER_CHANNEL_DISCOUNTS_META_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as UserChannelDiscountMap
  } catch {
    return {}
  }
}

function writeStore(store: UserChannelDiscountMap) {
  setAppMeta(USER_CHANNEL_DISCOUNTS_META_KEY, JSON.stringify(store))
}

export function listAllUserChannelDiscounts(): UserChannelDiscountMap {
  return readStore()
}

/** 仅管理员配置的个人通道折扣（不含通道10会员体系） */
export function getAdminUserChannelDiscountMultiplier(
  userId?: number | null,
  channelId?: string | null,
): number {
  const uid = Number(userId)
  if (!Number.isFinite(uid) || uid <= 0) return 1
  if (!isDiscountChannelId(channelId)) return 1
  const entry = readStore()[String(Math.floor(uid))]
  if (!entry) return 1
  const mult = clampMultiplier(entry[channelId])
  return mult == null ? 1 : mult
}

/** 返回 0–1 实付倍率；无配置时为 1。通道10 = min(管理员折扣, 会员/活动折扣) */
export function getUserChannelDiscountMultiplier(
  userId?: number | null,
  channelId?: string | null,
): number {
  const adminMult = getAdminUserChannelDiscountMultiplier(userId, channelId)
  const ch = String(channelId || '').trim()
  // 特价通道不吃会员折；仅通道10合并会员体系
  if (ch === '10') {
    const memberMult = getChannel10MembershipDiscountMultiplier(userId)
    return Math.min(adminMult, memberMult)
  }
  return adminMult
}

export function getUserChannelDiscounts(userId: number): Partial<Record<UserDiscountChannelId, number>> {
  const uid = Number(userId)
  if (!Number.isFinite(uid) || uid <= 0) return {}
  const entry = readStore()[String(Math.floor(uid))] || {}
  const out: Partial<Record<UserDiscountChannelId, number>> = {}
  for (const ch of USER_DISCOUNT_CHANNEL_IDS) {
    const mult = clampMultiplier(entry[ch])
    if (mult != null && mult < 1) out[ch] = mult
  }
  return out
}

/**
 * 设置某用户折扣。channels 传 `{ "4": 0.8, "10": 0.8 }`；
 * 传 1 / null / '' 表示清除该通道折扣。
 * replace=true 时先清空该用户全部折扣，再按本次提交写入（后台表单保存用）。
 */
export function setUserChannelDiscounts(
  userId: number,
  channels: Record<string, number | null | undefined>,
  opts?: { replace?: boolean },
): Partial<Record<UserDiscountChannelId, number>> {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) throw new Error('无效用户')
  const store = readStore()
  const key = String(uid)
  const next: Partial<Record<UserDiscountChannelId, number>> = opts?.replace
    ? {}
    : { ...(store[key] || {}) }

  for (const [chRaw, val] of Object.entries(channels || {})) {
    if (!isDiscountChannelId(chRaw)) continue
    if (val == null || val === '' as unknown) {
      delete next[chRaw]
      continue
    }
    const mult = clampMultiplier(val)
    if (mult == null) throw new Error(`通道${chRaw}折扣须为 0–1 之间的数字（如 0.8 表示 8 折）`)
    if (mult >= 1) delete next[chRaw]
    else next[chRaw] = mult
  }

  if (Object.keys(next).length === 0) delete store[key]
  else store[key] = next
  writeStore(store)
  return getUserChannelDiscounts(uid)
}

/** 对积分成本套用用户通道折扣；无折扣原样返回 */
export function applyUserChannelDiscount(
  cost: number,
  userId?: number | null,
  channelId?: string | null,
): { cost: number; multiplier: number; discounted: boolean } {
  const base = Math.max(0, Math.floor(Number(cost) || 0))
  const multiplier = getUserChannelDiscountMultiplier(userId, channelId)
  if (!(multiplier > 0 && multiplier < 1) || base <= 0) {
    return { cost: base, multiplier: 1, discounted: false }
  }
  return {
    cost: Math.max(1, Math.round(base * multiplier)),
    multiplier,
    discounted: true,
  }
}

export function resolveProviderToDiscountChannel(provider?: string | null): UserDiscountChannelId | null {
  const raw = String(provider || '').trim().toLowerCase()
  if (raw === 'chengmeng' || raw === 'chengmeng_web') return '1'
  if (raw === 'volcengine' || raw === 'official' || raw === 'ark' || raw === 'seedance') return '2'
  if (raw === 'aistarslab' || raw === 'aistartlab') return '3'
  if (raw === 'jimeng_web' || raw === 'jimeng') return '4'
  if (raw === 'xyq_web' || raw === 'xyq') return '5'
  if (raw === 'aigccc') return '6'
  if (raw === 'coze_web' || raw === 'coze') return '7'
  if (raw === 'funshion_web' || raw === 'funshion') return '8'
  if (raw === 'xingyuemeng_web' || raw === 'xingyuemeng') return '9'
  if (raw === 'spark_hub' || raw === 'spark-hub' || raw === 'shanghaiopc') return '10'
  if (raw === 'blobdraw' || raw === 'blob_draw') return '11'
  if (raw === 'comfy_h3' || raw === 'comfy-h3' || raw === 'comfyh3') return '12'
  return null
}

export type VideoDiscountChannelFlags = {
  chengmeng?: boolean
  official?: boolean
  aistarslab?: boolean
  jimeng?: boolean
  xyq?: boolean
  aigccc?: boolean
  coze?: boolean
  funshion?: boolean
  xingyuemeng?: boolean
  sparkHub?: boolean
  specialOffer?: boolean
  specialOffer2?: boolean
  blobdraw?: boolean
  comfyH3?: boolean
  provider?: string | null
}

/** 按请求类型解析折扣通道号 */
export function resolveDiscountChannelFromVideoFlags(
  flags: VideoDiscountChannelFlags,
): UserDiscountChannelId | null {
  if (flags.chengmeng) return '1'
  if (flags.official) return '2'
  if (flags.aistarslab) return '3'
  if (flags.jimeng) return '4'
  if (flags.xyq) return '5'
  if (flags.aigccc) return '6'
  if (flags.coze) return '7'
  if (flags.funshion) return '8'
  if (flags.xingyuemeng) return '9'
  if (flags.specialOffer) return '13'
  if (flags.specialOffer2) return null
  if (flags.sparkHub) return '10'
  if (flags.blobdraw) return '11'
  if (flags.comfyH3) return '12'
  return resolveProviderToDiscountChannel(flags.provider)
}

function scaleCredit(amount: number, multiplier: number): number {
  const base = Math.max(0, Math.round(Number(amount) || 0))
  if (!(multiplier > 0 && multiplier < 1) || base <= 0) return base
  return Math.max(1, Math.round(base * multiplier))
}

function scaleCreditMap(
  map: Record<string, number> | null | undefined,
  multiplier: number,
): Record<string, number> | null {
  if (!map || typeof map !== 'object') return null
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(map)) {
    if (v == null || !Number.isFinite(Number(v))) continue
    out[k] = scaleCredit(Number(v), multiplier)
  }
  return out
}

function scaleCreditMatrix(
  matrix: Record<string, Record<string, number>> | null | undefined,
  multiplier: number,
): Record<string, Record<string, number>> | null {
  if (!matrix || typeof matrix !== 'object') return null
  const out: Record<string, Record<string, number>> = {}
  for (const [res, byDur] of Object.entries(matrix)) {
    if (!byDur || typeof byDur !== 'object') continue
    out[res] = {}
    for (const [dur, cost] of Object.entries(byDur)) {
      if (cost == null || !Number.isFinite(Number(cost))) continue
      out[res][dur] = scaleCredit(Number(cost), multiplier)
    }
  }
  return out
}

function applyDiscountToModelItem(item: any, multiplier: number): any {
  if (!item || typeof item !== 'object') return item
  const next: any = { ...item, user_discount_multiplier: multiplier }

  const salePerSec = Number(item.credit_cost_per_second ?? item.credits_per_second)
  const existingList = Number(item.credit_cost_per_second_list)
  if (Number.isFinite(salePerSec)) {
    const list = Number.isFinite(existingList) && existingList > salePerSec
      ? existingList
      : salePerSec
    next.credit_cost_per_second = scaleCredit(salePerSec, multiplier)
    if (item.credits_per_second != null) next.credits_per_second = scaleCredit(salePerSec, multiplier)
    next.credit_cost_per_second_list = list
  }

  if (item.credit_cost != null && Number.isFinite(Number(item.credit_cost))) {
    const sale = Number(item.credit_cost)
    if (next.credit_cost_per_second_list == null && item.credit_cost_list == null) {
      next.credit_cost_list = sale
    }
    next.credit_cost = scaleCredit(sale, multiplier)
  }
  if (item.credit_cost_flat != null && Number.isFinite(Number(item.credit_cost_flat))) {
    const sale = Number(item.credit_cost_flat)
    next.credit_cost_flat_list = sale
    next.credit_cost_flat = scaleCredit(sale, multiplier)
  }
  if (item.fixed_total_credits != null && Number.isFinite(Number(item.fixed_total_credits))) {
    const sale = Number(item.fixed_total_credits)
    next.fixed_total_credits_list = sale
    next.fixed_total_credits = scaleCredit(sale, multiplier)
  }
  for (const key of ['credit_cost_480p', 'credit_cost_720p', 'credit_cost_1080p', 'credit_cost_sample'] as const) {
    if (item[key] != null && Number.isFinite(Number(item[key]))) {
      next[key] = scaleCredit(Number(item[key]), multiplier)
    }
  }
  if (item.credit_costs_by_resolution) {
    next.credit_costs_by_resolution_list = { ...item.credit_costs_by_resolution }
    next.credit_costs_by_resolution = scaleCreditMap(item.credit_costs_by_resolution, multiplier)
  }
  if (item.credit_costs) {
    next.credit_costs_list = item.credit_costs
    next.credit_costs = scaleCreditMatrix(item.credit_costs, multiplier)
  }
  if (item.credit_cost_matrix) {
    next.credit_cost_matrix_list = item.credit_cost_matrix
    next.credit_cost_matrix = scaleCreditMatrix(item.credit_cost_matrix, multiplier)
  }
  if (item.credit_cost_per_second_with_ref_video != null) {
    next.credit_cost_per_second_with_ref_video = scaleCredit(
      Number(item.credit_cost_per_second_with_ref_video),
      multiplier,
    )
  }
  return next
}

/** 通用：给 options payload 套用户折扣并写入划线原价字段 */
export function applyUserDiscountToVideoOptionsPayload<T extends Record<string, any>>(
  payload: T,
  userId: number | null | undefined,
  channelId: UserDiscountChannelId | string,
): T {
  const multiplier = getUserChannelDiscountMultiplier(userId, channelId)
  const base = {
    ...payload,
    user_discount_multiplier: multiplier < 1 ? multiplier : 1,
    user_discount_channel: String(channelId),
  }
  if (!(multiplier > 0 && multiplier < 1)) return base as T

  const models = Array.isArray(payload.models)
    ? payload.models.map((item: any) => applyDiscountToModelItem(item, multiplier))
    : payload.models

  const channels = Array.isArray(payload.channels)
    ? payload.channels.map((ch: any) => ({
      ...ch,
      models: Array.isArray(ch?.models)
        ? ch.models.map((item: any) => applyDiscountToModelItem(item, multiplier))
        : ch?.models,
    }))
    : payload.channels

  const next: any = { ...base, models, channels }
  for (const key of [
    'credit_cost_default',
    'credit_cost_per_second_default',
    'vip_credit_cost_per_second_with_ref_video',
  ] as const) {
    if (payload[key] != null && Number.isFinite(Number(payload[key]))) {
      next[key] = scaleCredit(Number(payload[key]), multiplier)
    }
  }
  return next as T
}

/** @deprecated 请用 applyUserDiscountToVideoOptionsPayload(..., '4') */
export function applyUserDiscountToJimengOptionsPayload<T extends Record<string, any>>(
  payload: T,
  userId?: number | null,
): T {
  return applyUserDiscountToVideoOptionsPayload(payload, userId, '4')
}

/** @deprecated 请用 applyUserDiscountToVideoOptionsPayload(..., '10') */
export function applyUserDiscountToSparkHubOptionsPayload<T extends Record<string, any>>(
  payload: T,
  userId?: number | null,
): T {
  return applyUserDiscountToVideoOptionsPayload(payload, userId, '10')
}
