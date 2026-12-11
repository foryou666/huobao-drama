/**
 * 实战营交作业最短视频时长（后台可改，存 app_meta）
 * 默认：第1–9天 ≥10s；第10天起 ≥15s（任务写明 15/30 则按任务）
 */
import { getAppMeta, setAppMeta } from '../db/index.js'
import { now } from '../utils/response.js'

export const COURSE_HOMEWORK_DURATION_META_KEY = 'comic_course_homework_duration_v1'

export type CourseHomeworkDurationSettings = {
  /** 前期规则适用到第几天（含），之后用 later_min_sec */
  early_through_day: number
  /** 前期最短秒数 */
  early_min_sec: number
  /** 后期最短秒数 */
  later_min_sec: number
  updated_at: string | null
}

export const DEFAULT_COURSE_HOMEWORK_DURATION: CourseHomeworkDurationSettings = {
  early_through_day: 9,
  early_min_sec: 10,
  later_min_sec: 15,
  updated_at: null,
}

function clampInt(raw: unknown, fallback: number, min: number, max: number) {
  const n = Math.floor(Number(raw))
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export function normalizeCourseHomeworkDurationSettings(
  raw: Partial<CourseHomeworkDurationSettings> | null | undefined,
): CourseHomeworkDurationSettings {
  const earlyThrough = clampInt(raw?.early_through_day, DEFAULT_COURSE_HOMEWORK_DURATION.early_through_day, 1, 90)
  const earlyMin = clampInt(raw?.early_min_sec, DEFAULT_COURSE_HOMEWORK_DURATION.early_min_sec, 1, 120)
  const laterMin = clampInt(raw?.later_min_sec, DEFAULT_COURSE_HOMEWORK_DURATION.later_min_sec, 1, 120)
  return {
    early_through_day: earlyThrough,
    early_min_sec: earlyMin,
    later_min_sec: laterMin,
    updated_at: raw?.updated_at ? String(raw.updated_at) : null,
  }
}

export function getCourseHomeworkDurationSettings(): CourseHomeworkDurationSettings {
  try {
    const raw = getAppMeta(COURSE_HOMEWORK_DURATION_META_KEY)
    if (!raw) return { ...DEFAULT_COURSE_HOMEWORK_DURATION }
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_COURSE_HOMEWORK_DURATION }
    return normalizeCourseHomeworkDurationSettings(parsed as Partial<CourseHomeworkDurationSettings>)
  } catch {
    return { ...DEFAULT_COURSE_HOMEWORK_DURATION }
  }
}

export function setCourseHomeworkDurationSettings(
  patch: Partial<CourseHomeworkDurationSettings>,
): CourseHomeworkDurationSettings {
  const next = normalizeCourseHomeworkDurationSettings({
    ...getCourseHomeworkDurationSettings(),
    ...patch,
    updated_at: now(),
  })
  setAppMeta(COURSE_HOMEWORK_DURATION_META_KEY, JSON.stringify(next))
  return next
}

/**
 * 交作业最短成片时长。
 * - 任务写明 durationSec（如 15 / 30）→ 必须 ≥ 该秒数才能交
 * - 未写明 → 用日基线（前期/后期后台可配）
 */
export function resolveHomeworkMinVideoSec(day: number, durationSec?: number | null): number {
  const cfg = getCourseHomeworkDurationSettings()
  const floor = Number(day) > cfg.early_through_day ? cfg.later_min_sec : cfg.early_min_sec
  const target = Number(durationSec)
  if (Number.isFinite(target) && target > 0) return Math.max(floor, Math.floor(target))
  return floor
}
