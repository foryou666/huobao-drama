/**
 * 代理合作：预存一次，婚礼微电影和企业微短剧同时按这一档打折。
 * 预存金额同时按 1 元 = 100 积分进入余额，下单仍从积分扣，只是少扣。
 */
import { eq } from 'drizzle-orm'
import { db, getAppMeta, schema, setAppMeta } from '../db/index.js'
import { CREDITS_PER_YUAN } from '../constants/credit-actions.js'

const SETTINGS_KEY = 'agent_program_settings_v1'

export interface AgentTier {
  id: string
  label: string
  deposit_yuan: number
  /** 实付百分比。90 = 9 折 */
  pay_percent: number
}

const DEFAULT_TIERS: AgentTier[] = [
  { id: 'agent_1000', label: '合作代理', deposit_yuan: 1000, pay_percent: 90 },
  { id: 'agent_3000', label: '城市代理', deposit_yuan: 3000, pay_percent: 80 },
  { id: 'agent_10000', label: '核心代理', deposit_yuan: 10000, pay_percent: 65 },
  { id: 'agent_20000', label: '总代', deposit_yuan: 20000, pay_percent: 50 },
]

const PREVIOUS_DEFAULTS = [
  [
    { deposit_yuan: 1000, pay_percent: 95 },
    { deposit_yuan: 3000, pay_percent: 90 },
    { deposit_yuan: 8000, pay_percent: 85 },
    { deposit_yuan: 20000, pay_percent: 80 },
  ],
  [
    { deposit_yuan: 1000, pay_percent: 90 },
    { deposit_yuan: 3000, pay_percent: 80 },
    { deposit_yuan: 10000, pay_percent: 65 },
    { deposit_yuan: 20000, pay_percent: 40 },
  ],
]

function now() {
  return new Date().toISOString()
}

function clampPercent(value: unknown, fallback: number) {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return fallback
  return Math.min(100, Math.max(40, n))
}

function isPreviousDefault(source: AgentTier[]) {
  return PREVIOUS_DEFAULTS.some((snapshot) => (
    source.length === snapshot.length
    && snapshot.every((prev, index) => {
      const row = source[index]
      return !!row && row.deposit_yuan === prev.deposit_yuan && row.pay_percent === prev.pay_percent
    })
  ))
}

export function getAgentTiers(): AgentTier[] {
  const raw = getAppMeta(SETTINGS_KEY)
  if (!raw) return DEFAULT_TIERS.map((tier) => ({ ...tier }))
  try {
    const parsed = JSON.parse(raw) as { tiers?: AgentTier[] }
    const source = Array.isArray(parsed.tiers) ? parsed.tiers : []
    if (isPreviousDefault(source)) return DEFAULT_TIERS.map((tier) => ({ ...tier }))
    const tiers = DEFAULT_TIERS.map((fallback, index) => {
      const row = source[index] || source.find((item) => item.id === fallback.id) || fallback
      return {
        id: fallback.id,
        label: String(row.label || fallback.label).trim().slice(0, 20) || fallback.label,
        deposit_yuan: Math.min(1000000, Math.max(100, Math.round(Number(row.deposit_yuan) || fallback.deposit_yuan))),
        pay_percent: clampPercent(row.pay_percent, fallback.pay_percent),
      }
    })
    return tiers.sort((a, b) => a.deposit_yuan - b.deposit_yuan)
  } catch {
    return DEFAULT_TIERS.map((tier) => ({ ...tier }))
  }
}

export function saveAgentTiers(raw: unknown): AgentTier[] {
  const row = raw && typeof raw === 'object' ? raw as { tiers?: AgentTier[] } : {}
  const tiers = getAgentTiers().map((fallback, index) => {
    const item = Array.isArray(row.tiers) ? row.tiers[index] : null
    if (!item) return fallback
    return {
      id: fallback.id,
      label: String(item.label || fallback.label).trim().slice(0, 20) || fallback.label,
      deposit_yuan: Math.min(1000000, Math.max(100, Math.round(Number(item.deposit_yuan) || fallback.deposit_yuan))),
      pay_percent: clampPercent(item.pay_percent, fallback.pay_percent),
    }
  }).sort((a, b) => a.deposit_yuan - b.deposit_yuan)
  setAppMeta(SETTINGS_KEY, JSON.stringify({ tiers }))
  return tiers
}

export function findAgentTier(packageId: string) {
  return getAgentTiers().find((tier) => tier.id === packageId) || null
}

export function isAgentPackageId(packageId?: string | null) {
  return !!findAgentTier(String(packageId || ''))
}

export function agentPackagePayable(packageId: string) {
  const tier = findAgentTier(packageId)
  if (!tier) return null
  return {
    id: tier.id,
    label: tier.label,
    yuan: tier.deposit_yuan,
    credits: tier.deposit_yuan * CREDITS_PER_YUAN,
    pay_percent: tier.pay_percent,
  }
}

function maskAccount(row: typeof schema.agentAccounts.$inferSelect) {
  const tier = findAgentTier(row.tierId)
  return {
    tier_id: row.tierId,
    label: tier?.label || row.tierId,
    deposit_yuan: row.depositYuan,
    pay_percent: row.payPercent,
    discount_label: `${row.payPercent / 10} 折`.replace('.0', ''),
    updated_at: row.updatedAt,
  }
}

export function getAgentAccount(userId: number) {
  const [row] = db.select().from(schema.agentAccounts).where(eq(schema.agentAccounts.userId, userId)).all()
  return row ? maskAccount(row) : null
}

export function activateAgentFromPayment(input: { userId: number; packageId: string; paidYuan: number }) {
  const tier = findAgentTier(input.packageId)
  if (!tier) return null
  const [existing] = db.select().from(schema.agentAccounts).where(eq(schema.agentAccounts.userId, input.userId)).all()
  if (existing && existing.depositYuan > tier.deposit_yuan) return maskAccount(existing)
  const ts = now()
  const values = {
    tierId: tier.id,
    depositYuan: Math.max(tier.deposit_yuan, Math.round(input.paidYuan)),
    payPercent: tier.pay_percent,
    updatedAt: ts,
  }
  if (existing) {
    db.update(schema.agentAccounts).set(values).where(eq(schema.agentAccounts.userId, input.userId)).run()
  } else {
    db.insert(schema.agentAccounts).values({ userId: input.userId, ...values, createdAt: ts }).run()
  }
  return getAgentAccount(input.userId)
}

export function applyAgentDiscount(userId: number, yuan: number) {
  const amount = Math.max(0, Math.round(Number(yuan) || 0))
  const account = getAgentAccount(userId)
  if (!account || amount <= 0 || account.pay_percent >= 100) {
    return { yuan: amount, pay_percent: account?.pay_percent || 100, label: account?.label || '' }
  }
  return {
    yuan: Math.max(1, Math.round(amount * account.pay_percent / 100)),
    pay_percent: account.pay_percent,
    label: account.label,
  }
}
