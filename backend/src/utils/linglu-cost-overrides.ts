/**
 * 灵鹿活动通道：上游成本价覆盖（扫价「同步成本」写入）。
 * 未覆盖时仍用 LINGLU_MODEL_SPECS 内建基线。
 */
import { getAppMeta, setAppMeta } from '../db/index.js'
import { now } from './response.js'

export const LINGLU_COST_OVERRIDES_META_KEY = 'linglu_cost_overrides_v1'

export type LingluCostOverrides = {
  updated_at: string
  /** modelId → resolution → 上游人民币 */
  prices: Record<string, Record<string, number>>
}

function roundYuan(n: number) {
  return Math.round(n * 10000) / 10000
}

export function readLingluCostOverrides(): LingluCostOverrides {
  try {
    const raw = getAppMeta(LINGLU_COST_OVERRIDES_META_KEY)
    if (!raw) return { updated_at: '', prices: {} }
    const parsed = JSON.parse(raw) as LingluCostOverrides
    if (!parsed || typeof parsed !== 'object' || !parsed.prices || typeof parsed.prices !== 'object') {
      return { updated_at: '', prices: {} }
    }
    return {
      updated_at: String(parsed.updated_at || ''),
      prices: parsed.prices,
    }
  } catch {
    return { updated_at: '', prices: {} }
  }
}

export function writeLingluCostOverrides(prices: Record<string, Record<string, number>>): LingluCostOverrides {
  const cleaned: Record<string, Record<string, number>> = {}
  for (const [model, byRes] of Object.entries(prices || {})) {
    const id = String(model || '').trim()
    if (!id || !byRes || typeof byRes !== 'object') continue
    const row: Record<string, number> = {}
    for (const [res, yuan] of Object.entries(byRes)) {
      const r = String(res || '').trim().toLowerCase()
      const y = Number(yuan)
      if (!r || !Number.isFinite(y) || y <= 0) continue
      row[r] = roundYuan(y)
    }
    if (Object.keys(row).length) cleaned[id] = row
  }
  const next: LingluCostOverrides = { updated_at: now(), prices: cleaned }
  setAppMeta(LINGLU_COST_OVERRIDES_META_KEY, JSON.stringify(next))
  return next
}

/** 合并写入：只覆盖传入型号/分辨率，其余保留 */
export function mergeLingluCostOverrides(
  patch: Record<string, Record<string, number>>,
): LingluCostOverrides {
  const cur = readLingluCostOverrides()
  const next = { ...cur.prices }
  for (const [model, byRes] of Object.entries(patch || {})) {
    const id = String(model || '').trim()
    if (!id || !byRes) continue
    const row = { ...(next[id] || {}) }
    for (const [res, yuan] of Object.entries(byRes)) {
      const r = String(res || '').trim().toLowerCase()
      const y = Number(yuan)
      if (!r || !Number.isFinite(y) || y <= 0) continue
      row[r] = roundYuan(y)
    }
    if (Object.keys(row).length) next[id] = row
  }
  return writeLingluCostOverrides(next)
}

export function getLingluCostOverrideMap(model: string): Record<string, number> | null {
  const id = String(model || '').trim()
  if (!id) return null
  const row = readLingluCostOverrides().prices[id]
  if (!row || !Object.keys(row).length) return null
  return { ...row }
}

/** 有效上游价：覆盖优先，否则 fallback（规格内建） */
export function resolveEffectiveUpstreamYuan(
  model: string | null | undefined,
  resolution: string | null | undefined,
  fallbackYuan: number | null | undefined,
): number | null {
  const id = String(model || '').trim()
  const res = String(resolution || '').trim().toLowerCase()
  const override = id ? readLingluCostOverrides().prices[id] : null
  if (override) {
    const y = Number(override[res] ?? override.default)
    if (Number.isFinite(y) && y > 0) return roundYuan(y)
  }
  const fb = Number(fallbackYuan)
  if (Number.isFinite(fb) && fb > 0) return roundYuan(fb)
  return null
}
