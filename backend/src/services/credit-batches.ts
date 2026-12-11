/**
 * 积分批次：入账记有效期，扣费先到期先扣，到期清零。
 */
import { and, asc, eq, gt, isNotNull, lte, or, sql } from 'drizzle-orm'
import { db, schema, getAppMeta, setAppMeta } from '../db/index.js'
import { now } from '../utils/response.js'
import { logTaskProgress, logTaskWarn } from '../utils/task-logger.js'

export type CreditBatchSource =
  | 'recharge'
  | 'membership_monthly'
  | 'admin_grant'
  | 'refund'
  | 'legacy'

const LEGACY_BACKFILL_META_KEY = 'credit_batches_legacy_backfill_v1'

export function addDaysIso(fromIso: string, days: number): string {
  const start = Date.parse(fromIso)
  const base = Number.isFinite(start) ? start : Date.now()
  return new Date(base + Math.max(0, Math.floor(days)) * 86_400_000).toISOString()
}

export function expiresAtFromDays(days?: number | null, fromIso = now()): string | null {
  if (days == null) return null
  const n = Math.floor(Number(days))
  if (!Number.isFinite(n) || n <= 0) return null
  return addDaysIso(fromIso, n)
}

/** 在已有事务内：创建批次（不改余额；调用方负责余额） */
export function insertCreditBatchInTx(params: {
  userId: number
  amount: number
  source: CreditBatchSource
  expiresAt?: string | null
  grantTransactionId?: number | null
  metadata?: Record<string, unknown> | null
}): number {
  const amount = Math.max(0, Math.floor(Number(params.amount) || 0))
  if (amount <= 0) return 0
  const ts = now()
  const res = db.insert(schema.creditBatches).values({
    userId: params.userId,
    amountOriginal: amount,
    amountRemaining: amount,
    source: params.source,
    expiresAt: params.expiresAt ?? null,
    grantTransactionId: params.grantTransactionId ?? null,
    metadata: params.metadata ? JSON.stringify(params.metadata) : null,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return Number(res.lastInsertRowid)
}

/**
 * 在已有事务内：按「先到期先扣」消耗批次。
 * 永不过期（expires_at 空）排最后。
 */
export function consumeCreditBatchesInTx(userId: number, amount: number): void {
  let left = Math.max(0, Math.floor(Number(amount) || 0))
  if (left <= 0) return
  const ts = now()
  const rows = db.select().from(schema.creditBatches)
    .where(and(
      eq(schema.creditBatches.userId, userId),
      gt(schema.creditBatches.amountRemaining, 0),
      or(
        sql`${schema.creditBatches.expiresAt} IS NULL`,
        gt(schema.creditBatches.expiresAt, ts),
      ),
    ))
    .orderBy(
      sql`CASE WHEN ${schema.creditBatches.expiresAt} IS NULL THEN 1 ELSE 0 END`,
      asc(schema.creditBatches.expiresAt),
      asc(schema.creditBatches.id),
    )
    .all()

  for (const row of rows) {
    if (left <= 0) break
    const remain = Math.max(0, Math.floor(row.amountRemaining || 0))
    if (remain <= 0) continue
    const take = Math.min(remain, left)
    db.update(schema.creditBatches)
      .set({ amountRemaining: remain - take, updatedAt: ts })
      .where(eq(schema.creditBatches.id, row.id))
      .run()
    left -= take
  }
}

/** 退款回补：新建一批有有效期的积分（不改余额；调用方改余额） */
export function insertRefundCreditBatchInTx(params: {
  userId: number
  amount: number
  expiresAt: string | null
  chargeTransactionId: number
  refundTransactionId?: number | null
}): number {
  return insertCreditBatchInTx({
    userId: params.userId,
    amount: params.amount,
    source: 'refund',
    expiresAt: params.expiresAt,
    grantTransactionId: params.refundTransactionId ?? null,
    metadata: { charge_tx_id: params.chargeTransactionId },
  })
}

/** 清零用户全部批次 remaining（管理员清零时） */
export function clearCreditBatchesInTx(userId: number): void {
  const ts = now()
  db.update(schema.creditBatches)
    .set({ amountRemaining: 0, updatedAt: ts })
    .where(and(
      eq(schema.creditBatches.userId, userId),
      gt(schema.creditBatches.amountRemaining, 0),
    ))
    .run()
}

/**
 * 存量余额无批次时回填为「永不过期」批次，避免扣费时批次不足。
 * 幂等：每人只回填一次语义（按余额-已有 remaining 差量）。
 */
export function backfillLegacyCreditBatchesIfNeeded(): { users: number; credits: number } {
  if (getAppMeta(LEGACY_BACKFILL_META_KEY)) {
    return { users: 0, credits: 0 }
  }
  const users = db.select({
    id: schema.users.id,
    creditsBalance: schema.users.creditsBalance,
  }).from(schema.users).all()

  let touched = 0
  let credits = 0
  const ts = now()
  for (const user of users) {
    const balance = Math.max(0, Math.floor(user.creditsBalance ?? 0))
    if (balance <= 0) continue
    const rows = db.select({
      remaining: schema.creditBatches.amountRemaining,
    }).from(schema.creditBatches)
      .where(eq(schema.creditBatches.userId, user.id))
      .all()
    const covered = rows.reduce((s, r) => s + Math.max(0, Math.floor(r.remaining || 0)), 0)
    const gap = balance - covered
    if (gap <= 0) continue
    db.insert(schema.creditBatches).values({
      userId: user.id,
      amountOriginal: gap,
      amountRemaining: gap,
      source: 'legacy',
      expiresAt: null,
      grantTransactionId: null,
      metadata: JSON.stringify({ reason: 'legacy_backfill' }),
      createdAt: ts,
      updatedAt: ts,
    }).run()
    touched += 1
    credits += gap
  }
  setAppMeta(LEGACY_BACKFILL_META_KEY, now())
  logTaskProgress('CreditBatches', 'legacy-backfill', { users: touched, credits })
  return { users: touched, credits }
}

/** 扫描并失效到期批次，同步扣减余额 */
export function expireDueCreditBatches(limit = 500): { batches: number; credits: number; users: number } {
  const ts = now()
  const due = db.select().from(schema.creditBatches)
    .where(and(
      isNotNull(schema.creditBatches.expiresAt),
      lte(schema.creditBatches.expiresAt, ts),
      gt(schema.creditBatches.amountRemaining, 0),
    ))
    .orderBy(asc(schema.creditBatches.expiresAt), asc(schema.creditBatches.id))
    .limit(Math.max(1, Math.min(2000, limit)))
    .all()

  if (!due.length) return { batches: 0, credits: 0, users: 0 }

  let batches = 0
  let credits = 0
  const userIds = new Set<number>()

  for (const row of due) {
    const amount = Math.max(0, Math.floor(row.amountRemaining || 0))
    if (amount <= 0) continue
    db.transaction(() => {
      const [fresh] = db.select().from(schema.creditBatches)
        .where(eq(schema.creditBatches.id, row.id))
        .all()
      const remain = Math.max(0, Math.floor(fresh?.amountRemaining || 0))
      if (!fresh || remain <= 0) return
      if (fresh.expiresAt && fresh.expiresAt > ts) return

      const [user] = db.select().from(schema.users).where(eq(schema.users.id, fresh.userId)).all()
      if (!user) {
        db.update(schema.creditBatches)
          .set({ amountRemaining: 0, updatedAt: ts })
          .where(eq(schema.creditBatches.id, fresh.id))
          .run()
        return
      }

      const balance = Math.max(0, Math.floor(user.creditsBalance ?? 0))
      const deduct = Math.min(balance, remain)
      const newBalance = Math.max(0, balance - deduct)
      db.update(schema.users)
        .set({ creditsBalance: newBalance, updatedAt: ts })
        .where(eq(schema.users.id, fresh.userId))
        .run()
      db.update(schema.creditBatches)
        .set({ amountRemaining: 0, updatedAt: ts })
        .where(eq(schema.creditBatches.id, fresh.id))
        .run()
      db.insert(schema.creditTransactions).values({
        userId: fresh.userId,
        amount: -deduct,
        balanceAfter: newBalance,
        type: 'expire',
        action: 'credit.expire',
        summary: `积分过期失效 ${deduct}（批次#${fresh.id}）`,
        metadata: JSON.stringify({
          batch_id: fresh.id,
          source: fresh.source,
          expires_at: fresh.expiresAt,
          amount_expired: remain,
        }),
        createdAt: ts,
      }).run()

      batches += 1
      credits += deduct
      userIds.add(fresh.userId)
    })
  }

  if (batches > 0) {
    logTaskProgress('CreditBatches', 'expired', { batches, credits, users: userIds.size })
  }
  return { batches, credits, users: userIds.size }
}

let expireTimer: ReturnType<typeof setInterval> | null = null

export function startCreditExpireWorker() {
  if (expireTimer) return
  try {
    backfillLegacyCreditBatchesIfNeeded()
  } catch (err: any) {
    logTaskWarn('CreditBatches', 'legacy-backfill-failed', { error: err?.message || String(err) })
  }
  const tick = () => {
    try {
      expireDueCreditBatches(800)
    } catch (err: any) {
      logTaskWarn('CreditBatches', 'expire-tick-failed', { error: err?.message || String(err) })
    }
  }
  tick()
  expireTimer = setInterval(tick, 5 * 60 * 1000)
  expireTimer.unref?.()
  logTaskProgress('CreditBatches', 'expire-worker-started', { interval_ms: 5 * 60 * 1000 })
}
