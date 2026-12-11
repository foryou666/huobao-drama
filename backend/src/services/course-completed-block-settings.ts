/**
 * 实战营学员设置：
 * - 全员：点开已完成课 → 提示「已完成」，不可再进详情
 * - 可按手机号跳过指定日（不参与补课锁定，进度视为完成）
 * - 可按手机号指定默认打开日
 */
import { getAppMeta, setAppMeta } from '../db/index.js'
import { now } from '../utils/response.js'

export const COURSE_COMPLETED_BLOCK_META_KEY = 'comic_course_block_completed_days_v1'

export type CourseStudentOverride = {
  /** 点开已完成日只提示「已完成」 */
  block_completed?: boolean
  /** 视为已完成、不参与补课锁定的课程日 */
  waive_days?: number[]
  /** 进入实战营时默认打开的课程日 */
  default_day?: number | null
}

export type CourseCompletedBlockSettings = {
  /**
   * 历史字段：曾用于白名单开启「已完成不可再进」。
   * 现已全员默认开启，保留仅兼容旧配置读写。
   */
  phones: string[]
  /** 按手机号的个性化覆盖（跳过日 / 默认打开日等） */
  overrides: Record<string, CourseStudentOverride>
  updated_at: string | null
}

function normalizePhone(raw: unknown): string {
  return String(raw || '').replace(/\D/g, '').trim()
}

function normalizePhones(list: unknown): string[] {
  if (!Array.isArray(list)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of list) {
    const p = normalizePhone(item)
    if (!p || seen.has(p)) continue
    seen.add(p)
    out.push(p)
  }
  return out
}

function normalizeDayList(list: unknown): number[] {
  if (!Array.isArray(list)) return []
  const out: number[] = []
  const seen = new Set<number>()
  for (const item of list) {
    const n = Math.floor(Number(item))
    if (!Number.isFinite(n) || n < 1 || n > 90 || seen.has(n)) continue
    seen.add(n)
    out.push(n)
  }
  return out.sort((a, b) => a - b)
}

function normalizeOverride(raw: Partial<CourseStudentOverride> | null | undefined): CourseStudentOverride {
  const defaultDay = Math.floor(Number(raw?.default_day))
  return {
    block_completed: raw?.block_completed !== false,
    waive_days: normalizeDayList(raw?.waive_days),
    default_day: Number.isFinite(defaultDay) && defaultDay >= 1 ? defaultDay : null,
  }
}

function normalizeOverrides(raw: unknown): Record<string, CourseStudentOverride> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, CourseStudentOverride> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const phone = normalizePhone(k)
    if (!phone || !v || typeof v !== 'object') continue
    out[phone] = normalizeOverride(v as CourseStudentOverride)
  }
  return out
}

export function getCourseCompletedBlockSettings(): CourseCompletedBlockSettings {
  try {
    const raw = getAppMeta(COURSE_COMPLETED_BLOCK_META_KEY)
    if (!raw) return { phones: [], overrides: {}, updated_at: null }
    const parsed = JSON.parse(raw)
    return {
      phones: normalizePhones(parsed?.phones),
      overrides: normalizeOverrides(parsed?.overrides),
      updated_at: parsed?.updated_at ? String(parsed.updated_at) : null,
    }
  } catch {
    return { phones: [], overrides: {}, updated_at: null }
  }
}

export function setCourseCompletedBlockSettings(
  patch: Partial<CourseCompletedBlockSettings>,
): CourseCompletedBlockSettings {
  const cur = getCourseCompletedBlockSettings()
  const next: CourseCompletedBlockSettings = {
    phones: patch.phones !== undefined ? normalizePhones(patch.phones) : cur.phones,
    overrides: patch.overrides !== undefined ? normalizeOverrides(patch.overrides) : cur.overrides,
    updated_at: now(),
  }
  setAppMeta(COURSE_COMPLETED_BLOCK_META_KEY, JSON.stringify(next))
  return next
}

export function upsertCourseStudentOverride(
  phone: string,
  patch: Partial<CourseStudentOverride>,
): CourseCompletedBlockSettings {
  const p = normalizePhone(phone)
  if (!p) throw new Error('手机号无效')
  const cur = getCourseCompletedBlockSettings()
  const prev = cur.overrides[p] || normalizeOverride({})
  const nextOverride = normalizeOverride({
    ...prev,
    ...patch,
    waive_days: patch.waive_days !== undefined ? patch.waive_days : prev.waive_days,
  })
  const phones = cur.phones.includes(p) || nextOverride.block_completed !== false
    ? (cur.phones.includes(p) ? cur.phones : [...cur.phones, p])
    : cur.phones
  return setCourseCompletedBlockSettings({
    phones,
    overrides: { ...cur.overrides, [p]: nextOverride },
  })
}

export function addCourseCompletedBlockPhone(phone: string): CourseCompletedBlockSettings {
  const p = normalizePhone(phone)
  if (!p) throw new Error('手机号无效')
  const cur = getCourseCompletedBlockSettings()
  const phones = cur.phones.includes(p) ? cur.phones : [...cur.phones, p]
  const overrides = {
    ...cur.overrides,
    [p]: normalizeOverride({ ...(cur.overrides[p] || {}), block_completed: true }),
  }
  return setCourseCompletedBlockSettings({ phones, overrides })
}

export function getCourseStudentOverride(
  usernameOrPhone: string | null | undefined,
): CourseStudentOverride | null {
  const p = normalizePhone(usernameOrPhone)
  if (!p) return null
  const cur = getCourseCompletedBlockSettings()
  if (cur.overrides[p]) return cur.overrides[p]
  if (cur.phones.includes(p)) return normalizeOverride({ block_completed: true })
  return null
}

/**
 * 是否启用「已完成课不可再进」。
 * 全员默认开启；仅当该手机号 override 显式 `block_completed: false` 时关闭。
 */
export function userBlocksCompletedCourseDays(usernameOrPhone: string | null | undefined): boolean {
  const ov = getCourseStudentOverride(usernameOrPhone)
  if (ov && ov.block_completed === false) return false
  return true
}

/** 该学员跳过（视为已完成）的课程日 */
export function userWaivedCourseDays(usernameOrPhone: string | null | undefined): number[] {
  return getCourseStudentOverride(usernameOrPhone)?.waive_days || []
}

/** 该学员默认打开日（若有） */
export function userPreferredCourseDay(usernameOrPhone: string | null | undefined): number | null {
  const d = getCourseStudentOverride(usernameOrPhone)?.default_day
  return d && d > 0 ? d : null
}
