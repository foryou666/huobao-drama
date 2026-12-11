/**
 * 30 秒体验券。只抵 30 秒套餐，不抵更长的整片档。
 */
import { and, desc, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'

export type CouponProduct = 'wedding' | 'enterprise' | 'both'

function now() {
  return new Date().toISOString()
}

function cleanCode(raw: unknown) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, '')
}

function randomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 8; i += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)]
  return code
}

export function listExperienceCoupons() {
  return db.select().from(schema.experienceCoupons).orderBy(desc(schema.experienceCoupons.id)).limit(200).all()
    .map((row) => ({
      id: row.id,
      code: row.code,
      product: row.product,
      yuan_off: row.yuanOff,
      max_uses: row.maxUses,
      used_count: row.usedCount,
      user_id: row.userId,
      note: row.note,
      expires_at: row.expiresAt,
      revoked_at: row.revokedAt,
      created_at: row.createdAt,
    }))
}

export function createExperienceCoupon(input: {
  code?: unknown
  product?: unknown
  yuanOff?: unknown
  maxUses?: unknown
  userId?: unknown
  note?: unknown
  expiresAt?: unknown
  createdBy?: number
}) {
  const product = ['wedding', 'enterprise', 'both'].includes(String(input.product))
    ? String(input.product) as CouponProduct
    : 'both'
  const yuanOff = Math.min(100000, Math.max(1, Math.round(Number(input.yuanOff) || 49)))
  const maxUses = Math.min(100000, Math.max(1, Math.round(Number(input.maxUses) || 1)))
  let code = cleanCode(input.code) || randomCode()
  if (!/^[A-Z0-9]{4,16}$/.test(code)) throw new Error('券码用 4 到 16 位字母或数字')
  const exists = db.select().from(schema.experienceCoupons).where(eq(schema.experienceCoupons.code, code)).all()
  if (exists.length) {
    if (input.code) throw new Error('这个券码已经有了')
    code = randomCode()
  }
  const userId = Number(input.userId)
  const ts = now()
  const inserted = db.insert(schema.experienceCoupons).values({
    code,
    product,
    yuanOff,
    maxUses,
    usedCount: 0,
    userId: Number.isFinite(userId) && userId > 0 ? userId : null,
    note: String(input.note || '').trim().slice(0, 80) || null,
    expiresAt: String(input.expiresAt || '').trim() || null,
    revokedAt: null,
    createdBy: input.createdBy ?? null,
    createdAt: ts,
  }).run()
  return { id: Number(inserted.lastInsertRowid), code, yuan_off: yuanOff, max_uses: maxUses, product }
}

export function revokeExperienceCoupon(id: number) {
  db.update(schema.experienceCoupons).set({ revokedAt: now() }).where(eq(schema.experienceCoupons.id, id)).run()
}

function loadCoupon(code: string) {
  const [row] = db.select().from(schema.experienceCoupons).where(eq(schema.experienceCoupons.code, code)).all()
  return row || null
}

export function quoteExperienceCoupon(input: {
  code: unknown
  userId: number
  product: 'wedding' | 'enterprise'
  preview30: boolean
  priceYuan: number
}) {
  const code = cleanCode(input.code)
  if (!code) return { couponId: null as number | null, yuanOff: 0, payable: input.priceYuan }
  if (!input.preview30) throw new Error('体验券只能用于 30 秒套餐')
  const row = loadCoupon(code)
  if (!row || row.revokedAt) throw new Error('体验券无效')
  if (row.product !== 'both' && row.product !== input.product) throw new Error('这张体验券不能用在这里')
  if (row.userId && row.userId !== input.userId) throw new Error('这张体验券不属于当前账号')
  if (row.expiresAt && Date.parse(row.expiresAt) < Date.now()) throw new Error('体验券已过期')
  if ((row.usedCount || 0) >= (row.maxUses || 1)) throw new Error('体验券已用完')
  const yuanOff = Math.min(input.priceYuan, Math.max(0, row.yuanOff || 0))
  return { couponId: row.id, yuanOff, payable: Math.max(0, input.priceYuan - yuanOff), code: row.code }
}

export function consumeExperienceCoupon(couponId: number) {
  const [row] = db.select().from(schema.experienceCoupons).where(eq(schema.experienceCoupons.id, couponId)).all()
  if (!row || row.revokedAt) throw new Error('体验券无效')
  if ((row.usedCount || 0) >= (row.maxUses || 1)) throw new Error('体验券已用完')
  db.update(schema.experienceCoupons).set({
    usedCount: (row.usedCount || 0) + 1,
  }).where(and(eq(schema.experienceCoupons.id, couponId), isNull(schema.experienceCoupons.revokedAt))).run()
}

export function releaseExperienceCoupon(couponId: number | null | undefined) {
  if (!couponId) return
  const [row] = db.select().from(schema.experienceCoupons).where(eq(schema.experienceCoupons.id, couponId)).all()
  if (!row) return
  db.update(schema.experienceCoupons).set({
    usedCount: Math.max(0, (row.usedCount || 0) - 1),
  }).where(eq(schema.experienceCoupons.id, couponId)).run()
}
