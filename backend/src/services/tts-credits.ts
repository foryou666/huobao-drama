import type { Context } from 'hono'
import { and, desc, eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { CREDIT_ACTIONS } from '../constants/credit-actions.js'
import {
  chargeCredits,
  getActionCost,
  getUserBalance,
  refundCreditTransaction,
} from './credits.js'
import { getAuthUser } from '../middleware/auth.js'
import { paymentRequired } from '../utils/response.js'
import { tryChargeUser } from '../utils/credit-charge.js'

export function estimateTtsBillingSeconds(text: string): number {
  const t = String(text || '').replace(/\s+/g, '')
  if (!t) return 1
  const cjk = (t.match(/[\u4e00-\u9fff]/g) || []).length
  const other = Math.max(0, t.length - cjk)
  return Math.max(1, Math.ceil(cjk / 4 + other / 12))
}

export function ttsBillingSecondsFromDuration(durationSec?: number | null): number {
  const n = Number(durationSec)
  if (!Number.isFinite(n) || n <= 0) return 1
  return Math.max(1, Math.ceil(n))
}

function listTtsChargeTxs(userId: number, resourceType: string, resourceId: number) {
  return db.select().from(schema.creditTransactions)
    .where(and(
      eq(schema.creditTransactions.userId, userId),
      eq(schema.creditTransactions.resourceType, resourceType),
      eq(schema.creditTransactions.resourceId, resourceId),
      eq(schema.creditTransactions.type, 'charge'),
      eq(schema.creditTransactions.action, CREDIT_ACTIONS.TTS_GENERATE),
    ))
    .orderBy(desc(schema.creditTransactions.id))
    .all()
}

export function tryPreflightTtsCharge(c: Context, seconds: number) {
  const user = getAuthUser(c)
  const qty = Math.max(1, Math.ceil(seconds) || 1)
  const required = getActionCost(CREDIT_ACTIONS.TTS_GENERATE, qty)
  const balance = getUserBalance(user.id)
  if (required > 0 && balance < required) {
    return {
      error: paymentRequired(c, `本站积分不足：本次配音需要 ${required} 积分，当前余额 ${balance} 积分`, {
        required,
        balance,
      }),
    }
  }
  return { user, required, balance }
}

export function tryChargeTtsGeneration(
  c: Context,
  opts: { ttsId: number; text: string; dramaId?: number | null; seconds?: number },
) {
  const seconds = opts.seconds ?? estimateTtsBillingSeconds(opts.text)
  return tryChargeUser(c, CREDIT_ACTIONS.TTS_GENERATE, {
    quantity: seconds,
    summary: '旁白配音',
    dramaId: opts.dramaId ?? undefined,
    resourceType: 'tts_generation',
    resourceId: opts.ttsId,
    metadata: {
      billing_seconds: seconds,
      estimated: opts.seconds == null,
      text_len: String(opts.text || '').length,
    },
  })
}

export function refundTtsCharges(userId: number, resourceType: string, resourceId: number, reason: string) {
  const txs = listTtsChargeTxs(userId, resourceType, resourceId)
  let last = null as ReturnType<typeof refundCreditTransaction>
  for (const tx of txs) {
    last = refundCreditTransaction(tx.id, {
      summary: reason,
      resourceType,
      resourceId,
    })
  }
  return last
}

export function settleTtsCharges(opts: {
  userId: number
  resourceType: string
  resourceId: number
  durationSec?: number | null
  dramaId?: number | null
}) {
  const actualSeconds = ttsBillingSecondsFromDuration(opts.durationSec)
  const actualCost = getActionCost(CREDIT_ACTIONS.TTS_GENERATE, actualSeconds)
  const txs = listTtsChargeTxs(opts.userId, opts.resourceType, opts.resourceId)
  const billed = txs.reduce((sum, tx) => sum + Math.abs(tx.amount || 0), 0)

  if (!txs.length) {
    return chargeCredits(opts.userId, CREDIT_ACTIONS.TTS_GENERATE, {
      quantity: actualSeconds,
      summary: '旁白配音',
      dramaId: opts.dramaId ?? undefined,
      resourceType: opts.resourceType,
      resourceId: opts.resourceId,
      metadata: { billing_seconds: actualSeconds, settled: true },
    })
  }

  if (actualCost === billed) {
    return { ok: true as const, cost: billed, balance: getUserBalance(opts.userId) }
  }

  if (actualCost > billed) {
    return chargeCredits(opts.userId, CREDIT_ACTIONS.TTS_GENERATE, {
      flatCost: actualCost - billed,
      summary: '旁白配音按时长补扣',
      dramaId: opts.dramaId ?? undefined,
      resourceType: opts.resourceType,
      resourceId: opts.resourceId,
      metadata: { billing_seconds: actualSeconds, extra: true },
    })
  }

  for (const tx of txs) {
    refundCreditTransaction(tx.id, {
      summary: '旁白配音按时长结算',
      resourceType: opts.resourceType,
      resourceId: opts.resourceId,
    })
  }
  return chargeCredits(opts.userId, CREDIT_ACTIONS.TTS_GENERATE, {
    quantity: actualSeconds,
    summary: '旁白配音',
    dramaId: opts.dramaId ?? undefined,
    resourceType: opts.resourceType,
    resourceId: opts.resourceId,
    metadata: { billing_seconds: actualSeconds, settled: true },
  })
}

export function deleteTtsGenerationRow(id: number) {
  db.delete(schema.ttsGenerations).where(eq(schema.ttsGenerations.id, id)).run()
}
