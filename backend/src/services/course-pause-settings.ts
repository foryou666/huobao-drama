/**
 * 实战营开课日历暂停（周末休息等）
 * - 暂停日不推进「第 N 天」；已开放日仍可学可交
 * - 区间永久保留，避免删掉后学员进度突然跳天
 */
import { getAppMeta, setAppMeta } from '../db/index.js'
import { now } from '../utils/response.js'

export const COURSE_PAUSE_META_KEY = 'comic_course_schedule_pause_v1'

export type CoursePauseRange = {
  id: string
  /** 含当日 */
  from: string
  /** 含当日 */
  to: string
  days: number
  note: string | null
  created_at: string
  created_by: number | null
  created_by_name: string | null
}

export type CoursePauseSettings = {
  ranges: CoursePauseRange[]
  updated_at: string | null
}

export type CoursePausePublicStatus = {
  active: boolean
  /** 今天是否在暂停期内 */
  today_paused: boolean
  from: string | null
  to: string | null
  /** 暂停结束后的第一个开课日 */
  resume_date: string | null
  days_remaining: number
  message: string | null
  ranges: CoursePauseRange[]
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function shanghaiToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function parseDateOnly(s: string): Date {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1))
}

export function addCalendarDays(dateStr: string, n: number): string {
  const d = parseDateOnly(dateStr)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function isDateOnly(s: unknown): s is string {
  return typeof s === 'string' && DATE_RE.test(s.slice(0, 10))
}

function clampDays(raw: unknown, fallback = 1): number {
  const n = Math.floor(Number(raw))
  if (!Number.isFinite(n)) return fallback
  return Math.min(30, Math.max(1, n))
}

function newPauseId() {
  return `pause_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function normalizeRange(raw: Partial<CoursePauseRange> | null | undefined): CoursePauseRange | null {
  if (!raw) return null
  const from = isDateOnly(raw.from) ? raw.from.slice(0, 10) : ''
  const to = isDateOnly(raw.to) ? raw.to.slice(0, 10) : ''
  if (!from || !to || to < from) return null
  const days = Math.floor((parseDateOnly(to).getTime() - parseDateOnly(from).getTime()) / 86400000) + 1
  return {
    id: String(raw.id || newPauseId()),
    from,
    to,
    days: Math.max(1, days),
    note: raw.note != null && String(raw.note).trim() ? String(raw.note).trim().slice(0, 200) : null,
    created_at: raw.created_at ? String(raw.created_at) : now(),
    created_by: Number.isFinite(Number(raw.created_by)) && Number(raw.created_by) > 0
      ? Number(raw.created_by)
      : null,
    created_by_name: raw.created_by_name != null ? String(raw.created_by_name).slice(0, 80) : null,
  }
}

export function getCoursePauseSettings(): CoursePauseSettings {
  try {
    const raw = getAppMeta(COURSE_PAUSE_META_KEY)
    if (!raw) return { ranges: [], updated_at: null }
    const parsed = JSON.parse(raw)
    const ranges = Array.isArray(parsed?.ranges)
      ? parsed.ranges.map((r: any) => normalizeRange(r)).filter(Boolean) as CoursePauseRange[]
      : []
    ranges.sort((a, b) => (a.from === b.from ? a.to.localeCompare(b.to) : a.from.localeCompare(b.from)))
    return {
      ranges,
      updated_at: parsed?.updated_at ? String(parsed.updated_at) : null,
    }
  } catch {
    return { ranges: [], updated_at: null }
  }
}

function saveCoursePauseSettings(ranges: CoursePauseRange[]): CoursePauseSettings {
  const sorted = [...ranges].sort((a, b) => (
    a.from === b.from ? a.to.localeCompare(b.to) : a.from.localeCompare(b.from)
  ))
  const next: CoursePauseSettings = {
    ranges: sorted,
    updated_at: now(),
  }
  setAppMeta(COURSE_PAUSE_META_KEY, JSON.stringify(next))
  return next
}

/** [start, end] 内被暂停覆盖的日历天数（重叠只计一次） */
export function countPausedDaysInRange(
  startDate: string,
  endDate: string,
  ranges = getCoursePauseSettings().ranges,
): number {
  const start = isDateOnly(startDate) ? startDate.slice(0, 10) : ''
  const end = isDateOnly(endDate) ? endDate.slice(0, 10) : ''
  if (!start || !end || end < start) return 0
  const hit = new Set<string>()
  for (const r of ranges) {
    let cur = r.from < start ? start : r.from
    const last = r.to > end ? end : r.to
    while (cur <= last) {
      hit.add(cur)
      cur = addCalendarDays(cur, 1)
      if (hit.size > 4000) break
    }
  }
  return hit.size
}

export function isCourseDatePaused(date: string, ranges = getCoursePauseSettings().ranges): boolean {
  const d = isDateOnly(date) ? date.slice(0, 10) : ''
  if (!d) return false
  return ranges.some((r) => r.from <= d && d <= r.to)
}

function activeOrUpcomingRange(today: string, ranges: CoursePauseRange[]): CoursePauseRange | null {
  const active = ranges.find((r) => r.from <= today && today <= r.to)
  if (active) return active
  return ranges.find((r) => r.from > today) || null
}

export function getCoursePausePublicStatus(today = shanghaiToday()): CoursePausePublicStatus {
  const { ranges } = getCoursePauseSettings()
  const current = activeOrUpcomingRange(today, ranges)
  const todayPaused = isCourseDatePaused(today, ranges)
  if (!current) {
    return {
      active: false,
      today_paused: false,
      from: null,
      to: null,
      resume_date: null,
      days_remaining: 0,
      message: null,
      ranges,
    }
  }
  const resume = addCalendarDays(current.to, 1)
  let daysRemaining = 0
  if (todayPaused) {
    daysRemaining = Math.floor((parseDateOnly(current.to).getTime() - parseDateOnly(today).getTime()) / 86400000) + 1
  } else if (current.from > today) {
    daysRemaining = current.days
  }
  const message = todayPaused
    ? `课程暂停中：${current.from} 至 ${current.to}（共 ${current.days} 天），${resume} 继续开课。已开放日仍可学习与交作业。`
    : current.from > today
      ? `已安排暂停：${current.from} 至 ${current.to}（共 ${current.days} 天），${resume} 继续开课。`
      : null
  return {
    active: todayPaused || current.from > today,
    today_paused: todayPaused,
    from: current.from,
    to: current.to,
    resume_date: resume,
    days_remaining: Math.max(0, daysRemaining),
    message,
    ranges,
  }
}

/**
 * 新增暂停区间。
 * - 默认从明天起暂停 `days` 天（今天周五选 2 → 休六日，周一续课）
 * - 可显式传 from（含当日）
 */
export function addCoursePauseRange(opts: {
  days: number
  from?: string
  note?: string
  createdBy?: number
  createdByName?: string
}): { settings: CoursePauseSettings; range: CoursePauseRange } {
  const today = shanghaiToday()
  const days = clampDays(opts.days, 1)
  const from = isDateOnly(opts.from) ? opts.from.slice(0, 10) : addCalendarDays(today, 1)
  if (from < today) {
    throw new Error('暂停起始日不能早于今天；历史进度请勿回溯改写')
  }
  const to = addCalendarDays(from, days - 1)
  const range = normalizeRange({
    id: newPauseId(),
    from,
    to,
    days,
    note: opts.note,
    created_at: now(),
    created_by: opts.createdBy ?? null,
    created_by_name: opts.createdByName ?? null,
  })!
  const settings = getCoursePauseSettings()
  // 与已有未结束区间重叠则拒绝，避免难算
  const overlap = settings.ranges.some((r) => r.to >= from && r.from <= to)
  if (overlap) {
    throw new Error('与已有暂停区间重叠，请先取消或改期')
  }
  const next = saveCoursePauseSettings([...settings.ranges, range])
  return { settings: next, range }
}

/** 取消尚未开始的暂停；进行中的可提前结束（to 改为昨天，今天起恢复开课） */
export function cancelCoursePauseRange(id: string, mode: 'cancel' | 'end_now' = 'cancel'): CoursePauseSettings {
  const settings = getCoursePauseSettings()
  const today = shanghaiToday()
  const target = settings.ranges.find((r) => r.id === id)
  if (!target) throw new Error('暂停记录不存在')

  if (target.to < today) {
    throw new Error('已结束的暂停不能删除（删除会导致学员进度跳天）')
  }

  if (target.from > today) {
    // 未开始：可整段取消
    return saveCoursePauseSettings(settings.ranges.filter((r) => r.id !== id))
  }

  // 进行中
  if (mode === 'end_now') {
    const yesterday = addCalendarDays(today, -1)
    if (yesterday < target.from) {
      // 从今天才开始的暂停：整段作废不影响历史
      return saveCoursePauseSettings(settings.ranges.filter((r) => r.id !== id))
    }
    const trimmed = normalizeRange({
      ...target,
      to: yesterday,
    })
    if (!trimmed) {
      return saveCoursePauseSettings(settings.ranges.filter((r) => r.id !== id))
    }
    return saveCoursePauseSettings(settings.ranges.map((r) => (r.id === id ? trimmed : r)))
  }

  throw new Error('暂停已开始，不能直接删除；可选择「提前恢复开课」')
}
