/**
 * 管理员为指定用户配置可见充值金额（元）。
 * 有配置时，该用户充值页只看到这些档；清空后恢复默认档位。
 */
import { getAppMeta, setAppMeta } from '../db/index.js'
import {
  buildCustomRechargePackage,
  parseCustomRechargeYuanFromPackageId,
  type RechargePackage,
} from '../constants/recharge.js'

export const USER_CUSTOM_RECHARGE_META_KEY = 'user_custom_recharge_yuans_v1'

const MAX_AMOUNTS = 20
const MIN_YUAN = 1
const MAX_YUAN = 1_000_000

type Store = Record<string, number[]>

function readStore(): Store {
  try {
    const raw = getAppMeta(USER_CUSTOM_RECHARGE_META_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as Store
  } catch {
    return {}
  }
}

function writeStore(store: Store) {
  setAppMeta(USER_CUSTOM_RECHARGE_META_KEY, JSON.stringify(store))
}

export function normalizeCustomRechargeYuans(raw: unknown): number[] {
  const list = Array.isArray(raw)
    ? raw
    : String(raw ?? '')
      .split(/[,，\s;；]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  const out: number[] = []
  const seen = new Set<number>()
  for (const item of list) {
    const n = Math.floor(Number(item))
    if (!Number.isFinite(n) || n < MIN_YUAN || n > MAX_YUAN) continue
    if (seen.has(n)) continue
    seen.add(n)
    out.push(n)
    if (out.length >= MAX_AMOUNTS) break
  }
  out.sort((a, b) => a - b)
  return out
}

export function getUserCustomRechargeYuans(userId?: number | null): number[] {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) return []
  return normalizeCustomRechargeYuans(readStore()[String(uid)])
}

export function userHasCustomRechargeAmounts(userId?: number | null): boolean {
  return getUserCustomRechargeYuans(userId).length > 0
}

export function setUserCustomRechargeYuans(
  userId: number,
  yuans: unknown,
): number[] {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) throw new Error('无效用户')
  const next = normalizeCustomRechargeYuans(yuans)
  const store = readStore()
  if (!next.length) {
    delete store[String(uid)]
  } else {
    store[String(uid)] = next
  }
  writeStore(store)
  return next
}

export function clearUserCustomRechargeYuans(userId: number): void {
  setUserCustomRechargeYuans(userId, [])
}

export function customRechargePackageId(yuan: number): string {
  return `uc_${Math.floor(yuan)}`
}

export function parseCustomRechargePackageId(id?: string | null): number | null {
  return parseCustomRechargeYuanFromPackageId(id)
}

export function isCustomRechargePackageId(id?: string | null): boolean {
  return parseCustomRechargePackageId(id) != null
}

export function listUserCustomRechargePackages(userId: number): RechargePackage[] {
  return getUserCustomRechargeYuans(userId).map(buildCustomRechargePackage)
}

export function findCustomRechargePackage(id?: string | null): RechargePackage | null {
  const yuan = parseCustomRechargePackageId(id)
  if (yuan == null) return null
  return buildCustomRechargePackage(yuan)
}
