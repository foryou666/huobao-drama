import fs from 'fs'
import { and, desc, eq, inArray, ne } from 'drizzle-orm'
import { db, schema, sqlite } from '../db/index.js'
import { now } from '../utils/response.js'
import { getAbsolutePath, saveUploadedFile } from '../utils/storage.js'
import {
  COMIC_COURSE_CAMP_START_DATE,
  COMIC_COURSE_DAYS,
  COMIC_COURSE_ID,
  COMIC_COURSE_OPEN_THROUGH_DAY,
  COMIC_COURSE_OPEN_THROUGH_EFFECTIVE_FROM,
  COMIC_COURSE_PHASES,
  COMIC_COURSE_TAGLINE,
  COMIC_COURSE_TITLE,
  COURSE_AUTO_CHECK_FROM_DAY,
  COURSE_GRADE_FROM_DAY,
  COURSE_GRADE_OPTIONAL_FOR_A,
  COURSE_GRADE_OPTIONAL_FOR_A_PLUS,
  COURSE_HOMEWORK_VIDEO_ONLY_FROM_DAY,
  computeDayGrade,
  courseDayCount,
  dayUsesGrade,
  getCourseDay,
  getCourseTask,
  resolveTaskTier,
  visibleDayTasks,
  visibleHomeworkTasks,
  type CourseDayDef,
  type CourseTaskDef,
} from '../data/comic-course-curriculum.js'
import {
  COURSE_TRACKS,
  DEFAULT_COURSE_TRACK,
  courseTrackMaxDay,
  getCourseTrack,
  isCourseTrackId,
  normalizeCourseTrack,
  type CourseTrackId,
} from '../data/comic-course-tracks.js'
import {
  getCourseHomeworkDurationSettings,
  resolveHomeworkMinVideoSec,
  setCourseHomeworkDurationSettings,
} from './course-homework-settings.js'
import {
  addCoursePauseRange,
  cancelCoursePauseRange,
  countPausedDaysInRange,
  getCoursePausePublicStatus,
  getCoursePauseSettings,
} from './course-pause-settings.js'
import {
  addCourseCompletedBlockPhone,
  getCourseCompletedBlockSettings,
  getCourseStudentOverride,
  setCourseCompletedBlockSettings,
  upsertCourseStudentOverride,
  userBlocksCompletedCourseDays,
  userPreferredCourseDay,
  userWaivedCourseDays,
} from './course-completed-block-settings.js'
import {
  sanitizeUserFacingLocalPath,
  sanitizeUserFacingMediaUrl,
} from '../utils/user-facing-media-url.js'
import {
  COURSE_CHECK_ETA_MINUTES,
  dayUsesAutoCheck,
  rescueStaleCheckingSubmission,
  scheduleCourseHomeworkAutoCheck,
  submissionCountsAsComplete,
} from './course-homework-auto-check.js'
import { canManageTeamMembers, getUserTeams, listTeamMembers, userHasTeamAccess } from './teams.js'

export {
  COURSE_AUTO_CHECK_FROM_DAY,
  COURSE_CHECK_ETA_MINUTES,
  COURSE_GRADE_FROM_DAY,
  COURSE_GRADE_OPTIONAL_FOR_A,
  COURSE_GRADE_OPTIONAL_FOR_A_PLUS,
}

export {
  COURSE_TRACKS,
  DEFAULT_COURSE_TRACK,
  getCourseTrack,
  isCourseTrackId,
  normalizeCourseTrack,
  type CourseTrackId,
}

/** 交作业最短时长（读后台配置） */
export function homeworkMinVideoSec(day: number, durationSec?: number | null) {
  return resolveHomeworkMinVideoSec(day, durationSec)
}

export function taskHomeworkMinVideoSec(
  day: number,
  task: { key?: string; durationSec?: number | null } | null | undefined,
) {
  return homeworkMinVideoSec(day, task?.durationSec)
}

export {
  getCourseHomeworkDurationSettings,
  setCourseHomeworkDurationSettings,
}

export {
  addCoursePauseRange,
  cancelCoursePauseRange,
  getCoursePausePublicStatus,
  getCoursePauseSettings,
}

export {
  addCourseCompletedBlockPhone,
  getCourseCompletedBlockSettings,
  getCourseStudentOverride,
  setCourseCompletedBlockSettings,
  upsertCourseStudentOverride,
  userBlocksCompletedCourseDays,
  userPreferredCourseDay,
  userWaivedCourseDays,
}

const DURATION_EPS = 0.05

/** 网格用小图：/course/day12/foo.png → /course/day12/thumbs/foo.jpg；非 png 仍用原图 */
function exampleThumbUrl(imageUrl: string) {
  const src = String(imageUrl || '')
  const slash = src.lastIndexOf('/')
  const dot = src.lastIndexOf('.')
  if (slash < 0 || dot <= slash) return src
  const ext = src.slice(dot).toLowerCase()
  if (ext === '.jpg' || ext === '.jpeg' || ext === '.webp' || ext === '.mp4' || ext === '.webm') return src
  if (ext !== '.png') return src
  return `${src.slice(0, slash)}/thumbs/${src.slice(slash + 1, dot)}.jpg`
}

/** 累计未完成达到此天数后，锁定其后「新课」内容（须先补完） */
export const COURSE_BACKLOG_LOCK_AT = 2

/** 排行榜 / 学员池绑定的团队名 */
export const COURSE_TEAM_NAME = '实战营'
/** 实训营可见团队名（用户口语「实训营」与库内「实战营」） */
const CAMP_TEAM_NAME_RE = /^(实战营|实训营|训练营)$/i
/** 此时间（上海）及之后开通的账号，第1天也必须交作业；此前老用户第1天仍视为已完成 */
export const DAY1_HOMEWORK_REQUIRED_FROM_ISO = '2026-11-01T00:00:00+08:00'

export function isCampTeamName(name: string) {
  const n = String(name || '').trim()
  return CAMP_TEAM_NAME_RE.test(n) || n === COURSE_TEAM_NAME
}

/** 实训营课表：仅团队成员与本站管理员可见 */
export function userCanAccessComicCourse(userId?: number | null, role?: string | null): boolean {
  if (String(role || '').toLowerCase() === 'admin') return true
  const id = Number(userId)
  if (!Number.isFinite(id) || id < 1) return false
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (String(row?.role || '').toLowerCase() === 'admin') return true
  return getUserTeams(id).some((t) => isCampTeamName(t.name))
}

export function userMustCompleteDay1(userId: number): boolean {
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  const ms = Date.parse(String(row?.createdAt || ''))
  if (!Number.isFinite(ms)) return false
  return ms >= Date.parse(DAY1_HOMEWORK_REQUIRED_FROM_ISO)
}

export type CourseViewer = {
  id?: number
  username?: string
  role?: string
  displayName?: string
}

/**
 * 实战营讲师权限：本站管理员，或「实战营」团队的 owner/admin（团队管理员）。
 */
export function isCourseInstructor(user: CourseViewer) {
  if (String(user?.role || '').toLowerCase() === 'admin') return true
  const userId = Number(user?.id)
  if (!Number.isFinite(userId) || userId < 1) return false
  const teamId = findCourseTeamId()
  if (!teamId) return false
  return canManageTeamMembers(userId, teamId)
}

function shanghaiDateString(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

function parseDateOnly(s: string): Date {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1))
}

/** 报名日起算的第几天（含第 1 天），上限为课表总天数；可被 OPEN_THROUGH_DAY 手动封顶；暂停日不推进 */
export function computeCurrentDay(startDate: string, today = shanghaiDateString()): number {
  const start = parseDateOnly(startDate)
  const end = parseDateOnly(today)
  const diff = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1
  if (diff < 1) return 1
  const paused = countPausedDaysInRange(String(startDate).slice(0, 10), String(today).slice(0, 10))
  const activeDays = Math.max(1, diff - paused)
  let day = Math.min(courseDayCount(), activeDays)
  let cap = COMIC_COURSE_OPEN_THROUGH_DAY
  const effectiveFrom = String(COMIC_COURSE_OPEN_THROUGH_EFFECTIVE_FROM || '').slice(0, 10)
  // 生效日未到：仍按上一档封顶（当前为第10天档 → 生效前封顶第9天）
  if (
    cap != null
    && Number.isFinite(cap)
    && cap > 0
    && effectiveFrom
    && today < effectiveFrom
  ) {
    cap = Math.max(1, Math.floor(cap) - 1)
  }
  if (cap != null && Number.isFinite(cap) && cap > 0) {
    day = Math.min(day, Math.floor(cap))
  }
  return day
}

function parseIdList(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0))]
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parseIdList(parsed)
    } catch {
      return [...new Set(raw.split(/[\s,，]+/).map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0))]
    }
  }
  return []
}

function resourceKey(type: string, id: number) {
  return `${type}:${id}`
}

function parseSubmissionMeta(raw: unknown): Record<string, any> {
  if (!raw || typeof raw !== 'string') return {}
  try {
    const v = JSON.parse(raw)
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}

/** 重新提交时被换下的记录，永久占用，不能再交到任何任务 */
function replacedResourceKeys(meta: unknown): string[] {
  const keys = parseSubmissionMeta(meta).replaced_keys
  return Array.isArray(keys) ? keys.map((k) => String(k)).filter(Boolean) : []
}

function collectUsedResourceKeys(enrollmentId: number, exceptSubId?: number) {
  const used = new Set<string>()
  for (const s of listSubmissions(enrollmentId)) {
    for (const k of replacedResourceKeys(s.meta)) used.add(k)
    // 需修改 / 已拒绝：不占用素材，便于按反馈重交
    if (s.status === 'rejected' || s.status === 'needs_revision') continue
    if (exceptSubId && s.id === exceptSubId) continue
    const rt = String(s.resourceType || '')
    if (!rt || rt === 'checklist') continue
    for (const id of parseIdList(s.resourceIds)) {
      used.add(resourceKey(rt, id))
    }
  }
  return used
}

function exceptSubmissionId(
  enrollmentId: number,
  except?: { day?: number; taskKey?: string },
) {
  const day = Number(except?.day)
  const taskKey = String(except?.taskKey || '').trim()
  if (!Number.isFinite(day) || day < 1 || !taskKey) return undefined
  return listSubmissions(enrollmentId).find((s) => s.day === day && s.taskKey === taskKey)?.id
}

function assertResourcesNotReused(
  enrollmentId: number,
  resourceType: string,
  ids: number[],
  exceptSubId?: number,
) {
  const used = collectUsedResourceKeys(enrollmentId, exceptSubId)
  const uniq = new Set<number>()
  for (const id of ids) {
    if (uniq.has(id)) throw new Error(`记录 #${id} 不能在同一次作业里重复勾选`)
    uniq.add(id)
    if (used.has(resourceKey(resourceType, id))) {
      throw new Error(`记录 #${id} 不可用于交作业`)
    }
  }
}

export function findUserByUsernameOrPhone(usernameOrPhone: string) {
  const key = String(usernameOrPhone || '').trim()
  if (!key) return null
  const [row] = db.select().from(schema.users).where(eq(schema.users.username, key)).all()
  return row || null
}

function isWithdrawnEnrollmentStatus(status: string | null | undefined) {
  const s = String(status || 'active').trim().toLowerCase()
  return s === 'withdrawn' || s === 'inactive' || s === 'cancelled' || s === 'canceled'
}

function findEnrollmentRow(userId: number, courseId = COMIC_COURSE_ID) {
  const [row] = db.select().from(schema.courseEnrollments).where(and(
    eq(schema.courseEnrollments.userId, userId),
    eq(schema.courseEnrollments.courseId, courseId),
  )).all()
  return row || null
}

export function getEnrollment(userId: number, courseId = COMIC_COURSE_ID) {
  const row = findEnrollmentRow(userId, courseId)
  if (!row) return null
  // 移出实战营后退课：报名行保留，但对业务侧视为未报名
  if (isWithdrawnEnrollmentStatus(row.status)) return null
  return row
}

/** 退出实战营课程（保留作业历史；剧本助手 / 课表进度不再关联） */
export function unenrollUser(userId: number, courseId = COMIC_COURSE_ID, note?: string) {
  const row = findEnrollmentRow(userId, courseId)
  if (!row) return null
  if (isWithdrawnEnrollmentStatus(row.status)) return row
  const ts = now()
  const nextNote = note
    ? [String(row.note || '').trim(), note].filter(Boolean).join(' | ')
    : row.note
  db.update(schema.courseEnrollments).set({
    status: 'withdrawn',
    note: nextNote,
    updatedAt: ts,
  }).where(eq(schema.courseEnrollments.id, row.id)).run()
  return findEnrollmentRow(userId, courseId)
}

/** 是否仍在实战营团队（退课后只有回队才允许自动恢复报名） */
export function userOnCourseTeam(userId: number) {
  const teamId = findCourseTeamId()
  if (teamId == null) return false
  return userHasTeamAccess(userId, teamId)
}

/**
 * 获取或创建报名。
 * 已退课且不在实战营团队 → 不自动恢复，返回 null。
 */
export function getOrCreateActiveEnrollment(userId: number, note = 'auto-enroll on first visit') {
  const active = getEnrollment(userId)
  if (active) return enrollUser({ userId }) // 补齐缺省班次
  const raw = findEnrollmentRow(userId)
  if (raw && isWithdrawnEnrollmentStatus(raw.status) && !userOnCourseTeam(userId)) {
    return null
  }
  return enrollUser({ userId, note, track: DEFAULT_COURSE_TRACK })
}

/** 首期历史开营日（仅作参考；进度按个人开课日） */
export function courseCampStartDate() {
  return COMIC_COURSE_CAMP_START_DATE
}

/** 学员个人开课日（随到随学） */
export function enrollmentStartDate(enrollment?: { startDate?: string | null } | null): string {
  const s = String(enrollment?.startDate || '').slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  return shanghaiDateString()
}

export function enrollmentTrack(enrollment: { track?: string | null } | null | undefined): CourseTrackId {
  return normalizeCourseTrack(enrollment?.track)
}

export function enrollmentTrackCap(enrollment: { track?: string | null } | null | undefined): number {
  return courseTrackMaxDay(enrollmentTrack(enrollment), courseDayCount())
}

function serializeTrack(enrollment: { track?: string | null } | null | undefined) {
  const def = getCourseTrack(enrollment?.track)
  return {
    id: def.id,
    label: def.label,
    short_label: def.shortLabel,
    months: def.months,
    max_day: def.maxDay,
    available_max_day: courseTrackMaxDay(def.id, courseDayCount()),
    goal: def.goal,
  }
}

export function enrollUser(opts: {
  userId: number
  startDate?: string
  note?: string
  courseId?: string
  track?: CourseTrackId | string
}) {
  const courseId = opts.courseId || COMIC_COURSE_ID
  // 含 withdrawn：避免退课后再次报名撞唯一索引
  const existing = findEnrollmentRow(opts.userId, courseId)
  const ts = now()
  // 随到随学：新学员默认从今天开课；已有学员保留原 start_date，除非显式传入
  const startDate = (opts.startDate || shanghaiDateString()).slice(0, 10)
  const track = opts.track != null ? normalizeCourseTrack(opts.track) : undefined
  if (existing) {
    const patch: Record<string, unknown> = {
      status: 'active',
      note: opts.note != null ? opts.note : existing.note,
      updatedAt: ts,
    }
    if (opts.startDate) {
      patch.startDate = String(opts.startDate).slice(0, 10)
    } else if (!existing.startDate) {
      patch.startDate = startDate
    }
    if (track) patch.track = track
    else if (!existing.track) patch.track = DEFAULT_COURSE_TRACK
    db.update(schema.courseEnrollments).set(patch).where(eq(schema.courseEnrollments.id, existing.id)).run()
    return getEnrollment(opts.userId, courseId)!
  }
  const result = db.insert(schema.courseEnrollments).values({
    userId: opts.userId,
    courseId,
    track: track || DEFAULT_COURSE_TRACK,
    startDate,
    status: 'active',
    note: opts.note || null,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(result.lastInsertRowid)
  const [row] = db.select().from(schema.courseEnrollments).where(eq(schema.courseEnrollments.id, id)).all()
  return row!
}

/** 启动：全部报名记录缺省班次归入 1 个月班 */
export function syncCourseEnrollmentTracks(courseId = COMIC_COURSE_ID) {
  const result = sqlite.prepare(`
    UPDATE course_enrollments
    SET track = ?, updated_at = ?
    WHERE course_id = ?
      AND (track IS NULL OR TRIM(track) = '' OR track NOT IN ('month1','month2','month3'))
  `).run(DEFAULT_COURSE_TRACK, now(), courseId)
  return Number(result.changes) || 0
}

/** 管理员：设置学员班次 */
export function setEnrollmentTrack(userId: number, trackRaw: string, courseId = COMIC_COURSE_ID) {
  if (!isCourseTrackId(trackRaw)) {
    throw new Error('班次无效，可选：month1 / month2 / month3')
  }
  const enrollment = enrollUser({ userId, courseId, track: trackRaw })
  return enrollment
}

/**
 * 课表插入第17–21天（过肩/对话调度）后，原第18天及以后整体 +4。
 * 一次性迁移：用标记表防重复执行（旧判断 maxDay>=36 在学员未到第36天时会反复 +4）。
 */
export function migrateCourseSubmissionDaysForOtsInsert(courseId = COMIC_COURSE_ID) {
  if (courseDayCount() < 39) return 0
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS course_schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `)
  const flag = 'ots_insert_day_shift_v1'
  const existed = sqlite.prepare(`
    SELECT 1 AS ok FROM course_schema_migrations WHERE id = ? LIMIT 1
  `).get(flag) as { ok: number } | undefined
  if (existed?.ok) return 0
  const result = sqlite.prepare(`
    UPDATE course_task_submissions
    SET day = day + 4, updated_at = ?
    WHERE course_id = ? AND day >= 18
  `).run(now(), courseId)
  sqlite.prepare(`
    INSERT OR IGNORE INTO course_schema_migrations (id, applied_at) VALUES (?, ?)
  `).run(flag, now())
  return Number(result.changes) || 0
}

/**
 * 第23–36天插入光/构图/情绪专项后，原第23天及以后整体 +14 → 现第37–55天。
 */
export function migrateCourseSubmissionDaysForSpecialsInsert(courseId = COMIC_COURSE_ID) {
  if (courseDayCount() < 55) return 0
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS course_schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `)
  const flag = 'specials_d23_36_shift_v1'
  const existed = sqlite.prepare(`
    SELECT 1 AS ok FROM course_schema_migrations WHERE id = ? LIMIT 1
  `).get(flag) as { ok: number } | undefined
  if (existed?.ok) return 0
  const result = sqlite.prepare(`
    UPDATE course_task_submissions
    SET day = day + 14, updated_at = ?
    WHERE course_id = ? AND day >= 23
  `).run(now(), courseId)
  sqlite.prepare(`
    INSERT OR IGNORE INTO course_schema_migrations (id, applied_at) VALUES (?, ?)
  `).run(flag, now())
  return Number(result.changes) || 0
}

/**
 * 第29–30天插入月末收官后，原第29天及以后整体 +2 → 情绪专项起第31天、干货起第39天。
 */
export function migrateCourseSubmissionDaysForMonth1WrapInsert(courseId = COMIC_COURSE_ID) {
  if (courseDayCount() < 57) return 0
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS course_schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `)
  const flag = 'month1_wrap_d29_30_shift_v1'
  const existed = sqlite.prepare(`
    SELECT 1 AS ok FROM course_schema_migrations WHERE id = ? LIMIT 1
  `).get(flag) as { ok: number } | undefined
  if (existed?.ok) return 0
  const result = sqlite.prepare(`
    UPDATE course_task_submissions
    SET day = day + 2, updated_at = ?
    WHERE course_id = ? AND day >= 29
  `).run(now(), courseId)
  sqlite.prepare(`
    INSERT OR IGNORE INTO course_schema_migrations (id, applied_at) VALUES (?, ?)
  `).run(flag, now())
  return Number(result.changes) || 0
}

/**
 * 随到随学后不再对齐全营开营日。
 * 保留函数供启动脚本调用，始终返回 0。
 */
export function syncCourseEnrollmentStartDates(_courseId = COMIC_COURSE_ID) {
  return 0
}

/** 启动时给示例学员报名（用户存在才写） */
export function ensureDemoCourseEnrollment() {
  const demo = findUserByUsernameOrPhone('18937726125')
  if (!demo) return null
  return enrollUser({
    userId: demo.id,
    note: 'demo: 18937726125',
  })
}

function listSubmissions(enrollmentId: number) {
  return db.select().from(schema.courseTaskSubmissions).where(
    eq(schema.courseTaskSubmissions.enrollmentId, enrollmentId),
  ).all()
}

function taskDone(subs: ReturnType<typeof listSubmissions>, day: number, taskKey: string) {
  return subs.some((s) => s.day === day && s.taskKey === taskKey && submissionCountsAsComplete(s.status, day))
}

function dayProgress(dayDef: CourseDayDef, subs: ReturnType<typeof listSubmissions>) {
  const tasks = visibleHomeworkTasks(dayDef)
  const dayNum = dayDef.day
  const gradeOn = dayUsesGrade(dayNum)
  const requiredTasks = tasks.filter((t) => resolveTaskTier(dayNum, t) === 'required')
  const optionalTasks = tasks.filter((t) => resolveTaskTier(dayNum, t) === 'optional')
  const requiredDone = requiredTasks.filter((t) => taskDone(subs, dayNum, t.key)).length
  const optionalDone = optionalTasks.filter((t) => taskDone(subs, dayNum, t.key)).length
  const done = tasks.filter((t) => taskDone(subs, dayNum, t.key)).length
  // 无作业日（如第29天作品集准备日）视为已完成；有评级后只卡必做；此前全部作业都要交
  const complete = gradeOn
    ? requiredTasks.length === 0 || requiredDone >= requiredTasks.length
    : tasks.length === 0 || done >= tasks.length
  const grade = computeDayGrade({
    day: dayNum,
    requiredTotal: requiredTasks.length,
    requiredDone,
    optionalDone,
  })
  return {
    total: tasks.length,
    done,
    complete,
    grade_enabled: gradeOn,
    required_total: requiredTasks.length,
    required_done: requiredDone,
    optional_total: optionalTasks.length,
    optional_done: optionalDone,
    grade,
    grade_next: gradeOn
      ? (grade === 'A+'
        ? null
        : grade === 'A'
          ? { target: 'A+', need_optional: Math.max(0, COURSE_GRADE_OPTIONAL_FOR_A_PLUS - optionalDone) }
          : grade === 'B'
            ? { target: 'A', need_optional: Math.max(0, COURSE_GRADE_OPTIONAL_FOR_A - optionalDone) }
            : { target: 'B', need_required: Math.max(0, requiredTasks.length - requiredDone) })
      : null,
  }
}

/** 老用户第1天视为已完成；2026-11-01 起开通的账号按作业提交 */
function isDayLearningComplete(
  dayNum: number,
  subs: ReturnType<typeof listSubmissions>,
  requireDay1Homework = false,
) {
  if (dayNum <= 1 && !requireDay1Homework) return true
  const def = getCourseDay(dayNum)
  if (!def) return true
  return dayProgress(def, subs).complete
}

/**
 * 指定学员：前 N 天「当天任务完成 → 立刻解锁下一天」，可一天连做多天。
 * 第 N 天做完后不再靠完成抢开第 N+1 天，改回跟日历。
 * 当前仅刘雨（id=48 / 15660037916）。
 */
export const COURSE_BINGE_UNLOCK_THROUGH_DAY = 10
const COURSE_BINGE_UNLOCK_USER_IDS = new Set<number>([48])
const COURSE_BINGE_UNLOCK_USERNAMES = new Set<string>(['15660037916'])

export function userHasCourseBingeUnlock(userId: number, username?: string | null) {
  if (COURSE_BINGE_UNLOCK_USER_IDS.has(Number(userId))) return true
  const name = String(username || '').trim()
  return !!name && COURSE_BINGE_UNLOCK_USERNAMES.has(name)
}

/** 从第1天起连续完成到第几天（0=第1天未完成） */
export function consecutiveCompletedThroughDay(
  subs: ReturnType<typeof listSubmissions>,
  requireDay1Homework: boolean,
  throughDay = COURSE_BINGE_UNLOCK_THROUGH_DAY,
): number {
  const last = Math.max(1, Math.min(courseDayCount(), throughDay))
  let n = 0
  for (let d = 1; d <= last; d += 1) {
    if (!isDayLearningComplete(d, subs, requireDay1Homework)) break
    n = d
  }
  return n
}

/**
 * 学员有效开课日 = max(日历日, 完成推进日)。
 * 完成推进：连续完成到 k → 解锁 min(throughDay, k+1)；完成第 throughDay 天后不再抢开更后日。
 */
export function resolveEffectiveCourseDay(opts: {
  userId: number
  username?: string | null
  startDate: string
  trackCap: number
  subs: ReturnType<typeof listSubmissions>
  requireDay1Homework: boolean
  today?: string
}): {
  calendarDay: number
  currentDay: number
  binge: {
    enabled: boolean
    through_day: number
    completed_through: number
    unlocked_by_progress: number
  }
} {
  const trackCap = Math.max(1, opts.trackCap)
  const calendarDay = Math.min(computeCurrentDay(opts.startDate, opts.today), trackCap)
  const enabled = userHasCourseBingeUnlock(opts.userId, opts.username)
  if (!enabled) {
    return {
      calendarDay,
      currentDay: calendarDay,
      binge: {
        enabled: false,
        through_day: COURSE_BINGE_UNLOCK_THROUGH_DAY,
        completed_through: 0,
        unlocked_by_progress: calendarDay,
      },
    }
  }
  const completedThrough = consecutiveCompletedThroughDay(
    opts.subs,
    opts.requireDay1Homework,
    COURSE_BINGE_UNLOCK_THROUGH_DAY,
  )
  const unlockedByProgress = Math.min(COURSE_BINGE_UNLOCK_THROUGH_DAY, completedThrough + 1)
  const currentDay = Math.min(trackCap, Math.max(calendarDay, unlockedByProgress))
  return {
    calendarDay,
    currentDay,
    binge: {
      enabled: true,
      through_day: COURSE_BINGE_UNLOCK_THROUGH_DAY,
      completed_through: completedThrough,
      unlocked_by_progress: unlockedByProgress,
    },
  }
}

/** 已开课日中尚未完成的天数（老用户不含第1天） */
export function listIncompleteCourseDays(
  currentDay: number,
  subs: ReturnType<typeof listSubmissions>,
  requireDay1Homework = false,
  waivedDays: number[] = [],
): number[] {
  const waived = new Set((waivedDays || []).map((d) => Math.floor(Number(d))).filter((d) => d > 0))
  const out: number[] = []
  const last = Math.max(1, Math.min(courseDayCount(), currentDay))
  const from = requireDay1Homework ? 1 : 2
  for (let d = from; d <= last; d += 1) {
    if (waived.has(d)) continue
    if (!isDayLearningComplete(d, subs, requireDay1Homework)) out.push(d)
  }
  return out
}

/**
 * 学员可查看/交作业的最大课程日。
 * 未完成 < 2：跟日历到 currentDay；
 * 未完成 ≥ 2：最多开放到「第 2 个未完成日」，其后新课全部锁定。
 */
export function maxStudentContentDay(
  currentDay: number,
  subs: ReturnType<typeof listSubmissions>,
  requireDay1Homework = false,
  waivedDays: number[] = [],
): number {
  const incomplete = listIncompleteCourseDays(currentDay, subs, requireDay1Homework, waivedDays)
  if (incomplete.length < COURSE_BACKLOG_LOCK_AT) return currentDay
  return incomplete[COURSE_BACKLOG_LOCK_AT - 1] || currentDay
}

/**
 * 学员「当日课表」日：按个人进度，不是全营日历日。
 * - 有未完成日 → 最早未完成日（正在补/正在学）
 * - 已全部完成已开放日 → 跟日历 currentDay
 */
export function resolveStudentStudyDay(userId: number): {
  studyDay: number
  calendarDay: number
  maxContentDay: number
  incompleteDays: number[]
} | null {
  const enrollment = getEnrollment(userId)
  if (!enrollment) return null
  const trackCap = enrollmentTrackCap(enrollment)
  const startDate = enrollmentStartDate(enrollment)
  const requireDay1Homework = userMustCompleteDay1(userId)
  const subs = listSubmissions(enrollment.id)
  const [me] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  const { calendarDay, currentDay } = resolveEffectiveCourseDay({
    userId,
    username: me?.username,
    startDate,
    trackCap,
    subs,
    requireDay1Homework,
  })
  const waivedDays = userWaivedCourseDays(me?.username)
  const incompleteDays = listIncompleteCourseDays(currentDay, subs, requireDay1Homework, waivedDays)
  const maxContentDay = Math.min(
    maxStudentContentDay(currentDay, subs, requireDay1Homework, waivedDays),
    trackCap,
  )
  const preferred = userPreferredCourseDay(me?.username)
  const studyDay = preferred && incompleteDays.includes(preferred)
    ? preferred
    : (incompleteDays.length > 0 ? incompleteDays[0]! : currentDay)
  return {
    studyDay: Math.max(1, Math.min(trackCap, studyDay)),
    calendarDay,
    maxContentDay,
    incompleteDays,
  }
}

export function courseBacklogLockMessage(incompleteDays: number[]): string {
  const tip = incompleteDays
    .slice(0, COURSE_BACKLOG_LOCK_AT)
    .map((d) => `第${d}天`)
    .join('、')
  // 文案与产品约定一致：累计未完成达到阈值即提示先补完
  if (!tip) return `已累计${COURSE_BACKLOG_LOCK_AT}天未完成。请先完成`
  return `已累计${COURSE_BACKLOG_LOCK_AT}天未完成（${tip}）。请先完成`
}

/** 开营日 + (day-1) → 该课程日对应的上海日历日 YYYY-MM-DD */
export function courseDayCalendarDate(startDate: string, day: number): string {
  const base = parseDateOnly(String(startDate).slice(0, 10))
  base.setUTCDate(base.getUTCDate() + Math.max(0, day - 1))
  const y = base.getUTCFullYear()
  const m = String(base.getUTCMonth() + 1).padStart(2, '0')
  const d = String(base.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function shanghaiDayUtcRange(dateStr: string): { start: string; end: string } {
  const start = new Date(`${dateStr}T00:00:00+08:00`)
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000)
  return { start: start.toISOString(), end: end.toISOString() }
}

/** 当前账号在「该课程日对应日历日」内生成的视频 */
export function listUserVideosForCourseDay(userId: number, startDate: string, day: number, limit = 40) {
  const dateStr = courseDayCalendarDate(startDate, day)
  const { start, end } = shanghaiDayUtcRange(dateStr)
  const rows = db.select().from(schema.videoGenerations).where(
    eq(schema.videoGenerations.userId, userId),
  ).orderBy(desc(schema.videoGenerations.id)).limit(120).all()

  const items = rows
    .filter((r) => !r.deletedAt)
    .filter((r) => {
      const t = String(r.createdAt || '')
      return t >= start && t < end
    })
    .slice(0, limit)
    .map((r) => ({
      id: r.id,
      status: r.status,
      duration: r.duration,
      prompt: r.prompt || '',
      video_url: videoPlayPath(r),
      created_at: r.createdAt,
      completed_at: r.completedAt,
    }))

  return { date: dateStr, items, count: items.length }
}

/**
 * 学员：仅「当天及以前」开放完整详情与交作业；未来日只返回标题。
 * 另：累计 ≥2 天未完成时，锁定其后新课（须先补完）。
 * 讲师（revealAll）：可查看全部日期完整课程；交作业仍仅限当天及以前，且不受补课锁限制预览。
 */
function serializeDayPublic(
  dayDef: CourseDayDef,
  currentDay: number,
  subs: ReturnType<typeof listSubmissions>,
  opts?: {
    userId?: number
    startDate?: string
    includeVideos?: boolean
    revealAll?: boolean
    /** 学员因补课规则可看到的最大日；默认=currentDay */
    maxContentDay?: number
    backlogReason?: string | null
    /** 2026-11-01 起开通的账号第1天必须交作业 */
    requireDay1Homework?: boolean
    /** 轻量日卡：不带任务正文/示例/提交素材（/course/me 用） */
    lite?: boolean
    /** 个性化跳过日（视为已完成） */
    waivedDays?: number[]
  },
) {
  const calendarOpened = dayDef.day <= currentDay
  const maxContentDay = opts?.maxContentDay ?? currentDay
  const backlogBlocked = !opts?.revealAll && calendarOpened && dayDef.day > maxContentDay
  const canSubmit = calendarOpened && !backlogBlocked
  const contentUnlocked = !!opts?.revealAll || canSubmit
  const progress = dayProgress(dayDef, subs)
  const waiveDay1 = dayDef.day === 1 && !opts?.requireDay1Homework
  const waiveOverride = !!(opts?.waivedDays || []).includes(dayDef.day)
  if (waiveDay1 || waiveOverride) {
    progress.complete = true
    if (progress.total > 0) progress.done = progress.total
  }
  const calendarDate = opts?.startDate
    ? courseDayCalendarDate(opts.startDate, dayDef.day)
    : null
  const lite = !!opts?.lite
  const dayVideos = (!lite && contentUnlocked && opts?.includeVideos && opts.userId && opts.startDate)
    ? listUserVideosForCourseDay(opts.userId, opts.startDate, dayDef.day)
    : null

  if (!contentUnlocked) {
    const isBacklog = backlogBlocked
    return {
      day: dayDef.day,
      title: isBacklog ? `第 ${dayDef.day} 天 · 请先补完未完成日` : `第 ${dayDef.day} 天 · 待解锁`,
      theme: null as string | null,
      difficulty: null as number | null,
      summary: null,
      day_requirement: null,
      focus: [] as string[],
      unlocked: false,
      can_submit: false,
      is_today: dayDef.day === currentDay,
      is_future: dayDef.day > currentDay,
      lock_kind: isBacklog ? 'backlog' as const : 'schedule' as const,
      locked_reason: isBacklog
        ? (opts?.backlogReason || courseBacklogLockMessage(listIncompleteCourseDays(currentDay, subs, !!opts?.requireDay1Homework)))
        : '尚未开课：开课日可见完整任务与剧本',
      calendar_date: calendarDate,
      progress: (() => {
        const base = dayProgress(dayDef, waiveDay1 ? subs : [])
        if (waiveDay1) {
          return {
            ...base,
            done: base.total,
            required_done: base.required_total,
            optional_done: base.optional_total,
            complete: true,
            grade: dayUsesGrade(dayDef.day) ? 'B' as const : null,
            grade_next: null,
          }
        }
        return {
          ...base,
          done: 0,
          required_done: 0,
          optional_done: 0,
          complete: false,
          grade: null,
          grade_next: null,
        }
      })(),
      task_count: 0,
      tasks: [] as ReturnType<typeof serializeTask>[],
      examples: [] as Array<{ title: string; caption: string; image_url: string; thumb_url: string; video_url: string; group: string; prompt: string; forbid_prompt: string }>,
      materials: [] as Array<{ title: string; url: string; filename?: string }>,
      materials_note: null as string | null,
      day_videos: null,
    }
  }

  const taskCount = visibleDayTasks(dayDef).filter((t) => t && t.key).length
  if (lite) {
    return {
      day: dayDef.day,
      title: dayDef.title,
      theme: dayDef.theme,
      difficulty: dayDef.difficulty,
      summary: null,
      day_requirement: null,
      focus: [] as string[],
      unlocked: true,
      can_submit: canSubmit,
      is_today: dayDef.day === currentDay,
      is_future: dayDef.day > currentDay,
      lock_kind: null as 'backlog' | 'schedule' | null,
      locked_reason: canSubmit
        ? null as string | null
        : '讲师预览：学员未到开课日暂不可交作业',
      calendar_date: calendarDate,
      progress: canSubmit ? progress : (waiveDay1
        ? { ...progress, done: progress.total, complete: true }
        : { ...progress, done: 0, required_done: 0, optional_done: 0, complete: false, grade: null, grade_next: null }),
      task_count: taskCount,
      tasks: [] as ReturnType<typeof serializeTask>[],
      examples: [] as Array<{ title: string; caption: string; image_url: string; thumb_url: string; video_url: string; group: string; prompt: string; forbid_prompt: string }>,
      materials: [] as Array<{ title: string; url: string; filename?: string }>,
      materials_note: null as string | null,
      day_videos: null,
    }
  }

  return {
    day: dayDef.day,
    title: dayDef.title,
    theme: dayDef.theme,
    difficulty: dayDef.difficulty,
    summary: dayDef.summary,
    day_requirement: dayDef.dayRequirement,
    focus: dayDef.focus,
    unlocked: true,
    can_submit: canSubmit,
    is_today: dayDef.day === currentDay,
    is_future: dayDef.day > currentDay,
    lock_kind: null as 'backlog' | 'schedule' | null,
    locked_reason: canSubmit
      ? null as string | null
      : '讲师预览：学员未到开课日暂不可交作业',
    calendar_date: calendarDate,
    progress: canSubmit ? progress : (waiveDay1
      ? { total: dayDef.tasks.length, done: dayDef.tasks.length, complete: true }
      : { total: dayDef.tasks.length, done: 0, complete: false }),
    task_count: taskCount,
    tasks: visibleDayTasks(dayDef)
      .filter((t): t is CourseTaskDef => !!t && !!t.key)
      .map((t) => serializeTask(t, dayDef.day, subs, {
        canSubmit,
        userId: opts?.userId,
      })),
    examples: (dayDef.examples || []).map((ex) => ({
      title: ex.title,
      caption: ex.caption,
      image_url: ex.imageUrl,
      thumb_url: exampleThumbUrl(ex.imageUrl),
      video_url: ex.videoUrl || '',
      group: ex.group || '',
      prompt: ex.prompt || '',
      forbid_prompt: ex.forbidPrompt || '',
    })),
    materials: (dayDef.materials || []).map((m) => ({
      title: m.title,
      url: m.url,
      filename: m.filename || undefined,
    })),
    materials_note: dayDef.materialsNote || null,
    day_videos: dayVideos,
  }
}

/** 播放源优先本地成片 / 可信 OSS；绝不下发上游临时链（否则前端白名单直接变「无预览」） */
function videoPlayPath(row: {
  id?: number
  videoUrl?: string | null
  minioUrl?: string | null
  localPath?: string | null
}) {
  const local = sanitizeUserFacingLocalPath(row.localPath)
  if (local) return local
  const trusted =
    sanitizeUserFacingMediaUrl(row.minioUrl)
    || sanitizeUserFacingMediaUrl(row.videoUrl)
  if (trusted) return trusted
  // 已完成但未落盘：同源代理播放（服务端再拉上游），避免讲师/学员侧「已完成」却无画面
  const id = Number(row.id)
  const remote = String(row.videoUrl || '').trim()
  if (Number.isFinite(id) && id > 0 && /^https?:\/\//i.test(remote)) {
    return `/api/media/download-video/${id}`
  }
  return null
}

function hydrateSubmissionResources(
  userId: number,
  resourceType: string | null | undefined,
  ids: number[],
) {
  if (!ids.length) return [] as Array<{
    id: number
    kind: string
    label: string
    status?: string | null
    duration?: number | null
    media_url?: string | null
    prompt?: string | null
  }>
  const type = String(resourceType || '')
  if (type === 'video_generation' || type === 'video') {
    const rows = db.select().from(schema.videoGenerations).where(and(
      eq(schema.videoGenerations.userId, userId),
      inArray(schema.videoGenerations.id, ids),
    )).all()
    const byId = new Map(rows.map((r) => [r.id, r]))
    return ids.map((id) => {
      const r = byId.get(id)
      if (!r) return { id, kind: 'video', label: `视频 #${id}`, media_url: null }
      return {
        id,
        kind: 'video',
        label: `视频 #${id}`,
        status: r.status,
        duration: r.duration,
        media_url: videoPlayPath(r),
        prompt: r.prompt || '',
      }
    })
  }
  if (type === 'image' || type === 'image_generation') {
    const rows = db.select().from(schema.imageGenerations).where(
      inArray(schema.imageGenerations.id, ids),
    ).all()
    const byId = new Map(rows.map((r) => [r.id, r]))
    return ids.map((id) => {
      const r = byId.get(id)
      if (!r) return { id, kind: 'image', label: `图片 #${id}`, media_url: null }
      return {
        id,
        kind: 'image',
        label: `图片 #${id}`,
        status: r.status,
        media_url: imagePlayPath(r),
        prompt: r.prompt || '',
      }
    })
  }
  if (type === 'subtitle_erase') {
    const rows = db.select().from(schema.subtitleEraseJobs).where(and(
      eq(schema.subtitleEraseJobs.userId, userId),
      inArray(schema.subtitleEraseJobs.id, ids),
    )).all()
    const byId = new Map(rows.map((r) => [r.id, r]))
    return ids.map((id) => {
      const r = byId.get(id)
      if (!r) return { id, kind: 'subtitle_erase', label: `去字幕 #${id}`, media_url: null }
      return {
        id,
        kind: 'subtitle_erase',
        label: `去字幕 #${id}`,
        status: r.status,
        duration: r.durationSec,
        media_url: r.outputVideoPath || r.sourceVideoPath || null,
      }
    })
  }
  if (type === 'tts') {
    const rows = db.select().from(schema.ttsGenerations).where(and(
      eq(schema.ttsGenerations.userId, userId),
      inArray(schema.ttsGenerations.id, ids),
    )).all()
    const byId = new Map(rows.map((r) => [r.id, r]))
    return ids.map((id) => {
      const r = byId.get(id)
      if (!r) return { id, kind: 'tts', label: `配音 #${id}`, media_url: null }
      return {
        id,
        kind: 'tts',
        label: `配音 #${id}`,
        status: r.status,
        duration: r.durationSec,
        media_url: r.audioPath || null,
        prompt: (r.text || '').slice(0, 80),
      }
    })
  }
  if (type === 'music') {
    const rows = db.select().from(schema.musicGenerations).where(and(
      eq(schema.musicGenerations.userId, userId),
      inArray(schema.musicGenerations.id, ids),
    )).all()
    const byId = new Map(rows.map((r) => [r.id, r]))
    return ids.map((id) => {
      const r = byId.get(id)
      if (!r) return { id, kind: 'music', label: `音乐 #${id}`, media_url: null }
      return {
        id,
        kind: 'music',
        label: `音乐 #${id}`,
        status: r.status,
        duration: r.durationSec,
        media_url: r.audioPath || null,
        prompt: (r.prompt || '').slice(0, 80),
      }
    })
  }
  if (type === 'upload_video') {
    // ids 仅占位；真实路径在 meta.uploaded_videos，由 serializeTask 合并
    return ids.map((id, i) => ({
      id,
      kind: 'video',
      label: `上传成片 #${i + 1}`,
      media_url: null,
    }))
  }
  return ids.map((id) => ({ id, kind: type || 'unknown', label: `#${id}`, media_url: null }))
}

function hydrateUploadedVideos(meta: Record<string, any> | null | undefined) {
  const raw = Array.isArray(meta?.uploaded_videos) ? meta!.uploaded_videos : []
  return raw.map((item: any, i: number) => {
    const path = String(item?.path || item?.url || '').trim().replace(/^\/+/, '')
    const name = String(item?.name || '').trim() || `上传成片 #${i + 1}`
    const url = path ? (path.startsWith('static/') ? `/${path}` : `/${path}`) : null
    return {
      id: i + 1,
      kind: 'video',
      label: name,
      media_url: url,
      status: 'uploaded',
      prompt: null as string | null,
    }
  }).filter((x: { media_url: string | null }) => !!x.media_url)
}

/** 校验作品集上传路径归属当前学员 */
export function assertCoursePortfolioUploadPaths(userId: number, paths: string[], need: number) {
  const cleaned = paths
    .map((p) => String(p || '').trim().replace(/^\/+/, ''))
    .filter(Boolean)
  if (cleaned.length < need) throw new Error(`请至少上传 ${need} 条自己剪辑后的成片`)
  if (cleaned.length > 6) throw new Error('作品集最多上传 6 条成片')
  const prefix = `static/course-portfolio/${userId}/`
  for (const rel of cleaned) {
    if (!rel.startsWith(prefix)) throw new Error('只能提交本页上传的剪辑成片')
    if (rel.includes('..') || rel.includes('\\')) throw new Error('上传路径无效')
    const abs = getAbsolutePath(rel)
    if (!fs.existsSync(abs)) throw new Error(`文件不存在：${rel}`)
  }
  return cleaned
}

/** 作品集剪辑成片上传到学员专属目录 */
export async function saveCoursePortfolioUpload(userId: number, file: File) {
  const mime = String(file.type || '').toLowerCase()
  const lowerName = String(file.name || '').toLowerCase()
  const isVideo = mime.startsWith('video/')
    || lowerName.endsWith('.mp4')
    || lowerName.endsWith('.mov')
    || lowerName.endsWith('.webm')
    || lowerName.endsWith('.m4v')
  if (!isVideo) throw new Error('仅支持 MP4 / MOV / WebM / M4V 视频')
  if (file.size > 512 * 1024 * 1024) throw new Error('单个成片不能超过 512MB')
  const buffer = await file.arrayBuffer()
  const path = await saveUploadedFile(buffer, `course-portfolio/${userId}`, file.name)
  return {
    path,
    url: `/${path}`,
    name: file.name.replace(/\.[^.]+$/, '') || '剪辑成片',
  }
}

function serializeTask(
  task: CourseTaskDef,
  day: number,
  subs: ReturnType<typeof listSubmissions>,
  opts?: { canSubmit?: boolean; userId?: number },
) {
  let sub = subs.find((s) => s.day === day && s.taskKey === task.key)
  if (sub && String(sub.status) === 'checking') {
    const rescued = rescueStaleCheckingSubmission(sub)
    if (rescued && rescued.id === sub.id) sub = rescued
  }
  const canSubmit = opts?.canSubmit !== false
  const resourceIds = sub ? parseIdList(sub.resourceIds) : []
  const status = String(sub?.status || '')
  const autoCheck = dayUsesAutoCheck(day)
  const meta = parseSubmissionMeta(sub?.meta)
  const resources = (sub && opts?.userId)
    ? (String(sub.resourceType || '') === 'upload_video'
      ? hydrateUploadedVideos(meta)
      : hydrateSubmissionResources(opts.userId, sub.resourceType, resourceIds))
    : []
  const autoMeta = meta.auto_check && typeof meta.auto_check === 'object'
    ? (meta.auto_check as Record<string, unknown>)
    : null
  const countsDone = !!sub && submissionCountsAsComplete(status, day)
  const submittedVisible = !!sub && status !== 'rejected' && status !== 'needs_revision'
  return {
    key: task.key,
    type: task.type,
    title: task.title,
    brief: task.brief,
    requirement: task.requirement,
    style: task.style || null,
    require_count: task.requireCount || 1,
    duration_sec: task.durationSec || null,
    min_video_sec: task.portfolioUpload
      ? null
      : (task.type === 'video' ? taskHomeworkMinVideoSec(day, task) : null),
    portfolio_upload: !!task.portfolioUpload,
    starter_prompt: task.starterPrompt || null,
    source_link: task.sourceLink || null,
    deep_link: task.deepLink,
    lock_in: task.lockIn,
    can_submit: canSubmit,
    requires_homework: task.homework !== false && !(task.type === 'image' && day >= COURSE_HOMEWORK_VIDEO_ONLY_FROM_DAY),
    auto_check_enabled: autoCheck,
    tier: resolveTaskTier(day, task),
    submitted: submittedVisible || countsDone,
    counts_as_done: countsDone,
    submission: sub
      ? {
          id: sub.id,
          status,
          resource_type: sub.resourceType,
          resource_ids: resourceIds,
          resources,
          note: sub.note,
          submitted_at: sub.submittedAt,
          review_match: sub.reviewMatch === 'match' || sub.reviewMatch === 'mismatch' ? sub.reviewMatch : null,
          review_note: sub.reviewNote || null,
          reviewed_at: sub.reviewedAt || null,
          check_status: autoCheck ? status : null,
          check_eta_minutes: status === 'checking' ? COURSE_CHECK_ETA_MINUTES : null,
          check_message: status === 'checking'
            ? `作业检查中，预计约 ${COURSE_CHECK_ETA_MINUTES} 分钟`
            : status === 'needs_revision'
              ? (sub.reviewNote || '请对照本条练习要点再交一版')
              : status === 'passed'
                ? (sub.reviewNote || '已通过系统检查')
                : (autoMeta?.reason ? String(autoMeta.reason) : null),
        }
      : null,
  }
}

export function getCourseOverview(userId: number, viewer?: CourseViewer) {
  const enrollment = getOrCreateActiveEnrollment(userId)
  if (!enrollment) {
    return {
      error: 'not_enrolled' as const,
      message: '未报名实战营（已移出团队则不会自动恢复）',
    }
  }
  const startDate = enrollmentStartDate(enrollment)
  const trackInfo = serializeTrack(enrollment)
  const trackCap = trackInfo.available_max_day
  const subs = listSubmissions(enrollment.id)
  const [me] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  const instructor = isCourseInstructor(viewer || {
    id: me?.id,
    username: me?.username,
    role: me?.role,
    displayName: me?.displayName || undefined,
  })
  const requireDay1Homework = userMustCompleteDay1(userId)
  const waivedDays = instructor ? [] : userWaivedCourseDays(me?.username)
  const preferredDay = instructor ? null : userPreferredCourseDay(me?.username)
  const { calendarDay, currentDay, binge } = resolveEffectiveCourseDay({
    userId,
    username: me?.username,
    startDate,
    trackCap,
    subs,
    requireDay1Homework,
  })
  const incompleteDays = listIncompleteCourseDays(currentDay, subs, requireDay1Homework, waivedDays)
  const maxContentDay = instructor
    ? currentDay
    : Math.min(maxStudentContentDay(currentDay, subs, requireDay1Homework, waivedDays), trackCap)
  const backlogReason = incompleteDays.length >= COURSE_BACKLOG_LOCK_AT
    ? courseBacklogLockMessage(incompleteDays)
    : null
  const trackDays = COMIC_COURSE_DAYS.filter((d) => d.day <= trackCap)
  // 概览只回轻量日卡（进度/解锁）；完整任务正文由 /course/days/:day 按需加载
  const days = trackDays.map((d) => serializeDayPublic(d, currentDay, subs, {
    userId,
    startDate,
    includeVideos: false,
    revealAll: instructor,
    maxContentDay,
    backlogReason,
    requireDay1Homework,
    lite: true,
    waivedDays,
  }))
  const completedDays = days.filter((d: any) => d.can_submit !== false && d.progress?.complete).length
  const today = days.find((d: any) => d.day === currentDay) || null
  const nextTrackPreview = buildNextTrackPreview(trackInfo.id, { force: instructor })
  return {
    course: {
      id: COMIC_COURSE_ID,
      title: COMIC_COURSE_TITLE,
      tagline: COMIC_COURSE_TAGLINE,
      total_days: trackCap,
      planned_total_days: trackInfo.max_day,
      pacing: 'self',
      camp_start_date: startDate,
      legacy_camp_start_date: COMIC_COURSE_CAMP_START_DATE,
      homework_duration: getCourseHomeworkDurationSettings(),
      schedule_pause: getCoursePausePublicStatus(),
      binge_unlock: binge.enabled
        ? {
            enabled: true,
            through_day: binge.through_day,
            completed_through: binge.completed_through,
            unlocked_by_progress: binge.unlocked_by_progress,
            message: `前${binge.through_day}天：当天任务完成后即可解锁下一天，可一天连学多天。`,
          }
        : { enabled: false },
      auto_check_from_day: COURSE_AUTO_CHECK_FROM_DAY,
      auto_check_eta_minutes: COURSE_CHECK_ETA_MINUTES,
      grade_from_day: COURSE_GRADE_FROM_DAY,
      grade_optional_for_a: COURSE_GRADE_OPTIONAL_FOR_A,
      grade_optional_for_a_plus: COURSE_GRADE_OPTIONAL_FOR_A_PLUS,
      tracks: COURSE_TRACKS.map((t) => ({
        id: t.id,
        label: t.label,
        short_label: t.shortLabel,
        months: t.months,
        max_day: t.maxDay,
        goal: t.goal,
      })),
      phases: COMIC_COURSE_PHASES.map((p) => ({
        id: p.id,
        name: p.name,
        days: p.days,
        day_from: p.dayFrom,
        day_to: p.dayTo,
        goal: p.goal,
        topics: [...p.topics],
      })),
    },
    enrollment: {
      id: enrollment.id,
      start_date: startDate,
      status: enrollment.status,
      track: trackInfo.id,
      track_label: trackInfo.label,
      track_short_label: trackInfo.short_label,
      track_max_day: trackInfo.max_day,
      current_day: currentDay,
      calendar_day: calendarDay,
      today_date: shanghaiDateString(),
      max_content_day: maxContentDay,
    },
    stats: {
      completed_days: completedDays,
      submitted_tasks: subs.filter((s) => s.status !== 'rejected').length,
      total_tasks: trackDays.reduce((n, d) => n + visibleHomeworkTasks(d).length, 0),
    },
    backlog: {
      lock_at: COURSE_BACKLOG_LOCK_AT,
      incomplete_days: incompleteDays,
      locked: !instructor && incompleteDays.length >= COURSE_BACKLOG_LOCK_AT && maxContentDay < currentDay,
      max_content_day: maxContentDay,
      message: backlogReason,
    },
    is_instructor: instructor,
    /** 全员（非讲师）：点开已完成日只提示「已完成」，不进详情 */
    block_completed_days: !instructor && userBlocksCompletedCourseDays(me?.username),
    /** 个性化默认打开日（若可学） */
    preferred_day: preferredDay,
    waived_days: waivedDays,
    today,
    days,
    next_track_preview: nextTrackPreview,
  }
}

/**
 * 第二个月续学吸引（第29/30天展示进阶班宣传海报，不再列文字课表）。
 * - 1个月班学员：第29/30天可见
 * - 讲师/管理员：无论本人班次都可预览
 */
function buildNextTrackPreview(trackId: CourseTrackId, opts?: { force?: boolean }) {
  if (trackId !== 'month1' && !opts?.force) return null
  const month2 = getCourseTrack('month2')
  return {
    track_id: month2.id,
    track_label: month2.label,
    track_short_label: month2.shortLabel,
    headline: 'AI漫剧进阶班',
    pitch: '从「能出片」到「能成片」：表演情绪、专项强化、精品剪辑与毕业短片。',
    day_from: 31,
    day_to: Math.min(month2.maxDay, courseDayCount()),
    poster_url: '/course/month2-poster.png',
    days: [] as Array<{ day: number; title: string }>,
  }
}

export function getCourseDayDetail(userId: number, day: number, viewer?: CourseViewer) {
  const enrollment = getOrCreateActiveEnrollment(userId)
  if (!enrollment) return { error: 'not_enrolled' as const, message: '未报名实战营' }
  const startDate = enrollmentStartDate(enrollment)
  const trackInfo = serializeTrack(enrollment)
  const trackCap = trackInfo.available_max_day
  const dayDef = getCourseDay(day)
  if (!dayDef || day > trackCap) return { error: 'not_found' as const }
  const subs = listSubmissions(enrollment.id)
  const [me] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  const instructor = isCourseInstructor(viewer || {
    id: me?.id,
    username: me?.username,
    role: me?.role,
    displayName: me?.displayName || undefined,
  })
  const requireDay1Homework = userMustCompleteDay1(userId)
  const waivedDays = instructor ? [] : userWaivedCourseDays(me?.username)
  const { calendarDay, currentDay } = resolveEffectiveCourseDay({
    userId,
    username: me?.username,
    startDate,
    trackCap,
    subs,
    requireDay1Homework,
  })
  const incompleteDays = listIncompleteCourseDays(currentDay, subs, requireDay1Homework, waivedDays)
  const maxContentDay = instructor
    ? currentDay
    : Math.min(maxStudentContentDay(currentDay, subs, requireDay1Homework, waivedDays), trackCap)
  const backlogReason = incompleteDays.length >= COURSE_BACKLOG_LOCK_AT
    ? courseBacklogLockMessage(incompleteDays)
    : null
  const card = serializeDayPublic(dayDef, currentDay, subs, {
    userId,
    startDate,
    includeVideos: true,
    revealAll: instructor,
    maxContentDay,
    backlogReason,
    requireDay1Homework,
    waivedDays,
  })
  const blockCompleted = !instructor && userBlocksCompletedCourseDays(me?.username)
  if (blockCompleted && card.can_submit !== false && card.unlocked !== false && card.progress?.complete) {
    return {
      error: 'completed' as const,
      message: '已完成',
      day: {
        day: card.day,
        title: card.title,
        unlocked: true,
        can_submit: false,
        is_today: card.is_today,
        is_future: false,
        progress: card.progress,
        task_count: 0,
        tasks: [],
        examples: [],
        materials: [],
        materials_note: null,
        day_videos: null,
      },
      enrollment: {
        id: enrollment.id,
        start_date: startDate,
        status: enrollment.status,
        track: trackInfo.id,
        track_label: trackInfo.label,
        track_short_label: trackInfo.short_label,
        track_max_day: trackInfo.max_day,
        current_day: currentDay,
        calendar_day: calendarDay,
        today_date: shanghaiDateString(),
        max_content_day: maxContentDay,
      },
      block_completed_days: true,
    }
  }
  return {
    error: null,
    day: card,
    next_track_preview: (day === 30 || day >= 28 || instructor)
      ? buildNextTrackPreview(trackInfo.id, { force: instructor })
      : null,
    enrollment: {
      id: enrollment.id,
      start_date: startDate,
      status: enrollment.status,
      track: trackInfo.id,
      track_label: trackInfo.label,
      track_short_label: trackInfo.short_label,
      track_max_day: trackInfo.max_day,
      current_day: currentDay,
      calendar_day: calendarDay,
      today_date: shanghaiDateString(),
      max_content_day: maxContentDay,
    },
    backlog: {
      lock_at: COURSE_BACKLOG_LOCK_AT,
      incomplete_days: incompleteDays,
      locked: !instructor && incompleteDays.length >= COURSE_BACKLOG_LOCK_AT && maxContentDay < currentDay,
      max_content_day: maxContentDay,
      message: backlogReason,
    },
    course: {
      id: COMIC_COURSE_ID,
      title: COMIC_COURSE_TITLE,
      tagline: COMIC_COURSE_TAGLINE,
      total_days: trackCap,
      planned_total_days: trackInfo.max_day,
      pacing: 'self',
      camp_start_date: startDate,
    },
  }
}

/** 此刻之前生成的视频一律视为已交过作业 */
const COURSE_VIDEO_SUBMIT_CUTOFF_MS = Date.parse('2026-11-07T10:31:00+08:00')

/** created_at 无时区时按 UTC 解析（与 SQLite strftime 口径一致） */
function parseCreatedAtMs(raw: unknown): number {
  const s = String(raw || '').trim()
  if (!s) return Number.NaN
  const iso = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(s) ? s : `${s.replace(' ', 'T')}Z`
  return Date.parse(iso)
}

/** 截止时刻前生成、但讲师特批当天可交的视频 id（仍须是当天生成） */
const COURSE_VIDEO_SUBMIT_CUTOFF_EXEMPT_IDS = new Set<number>([12162])

/** 交作业只能用「上海今天」生成、且在截止时刻之后生成的记录（规则不对学员展示） */
function homeworkFreshToday(createdAt: unknown, opts?: { videoId?: number }): boolean {
  const t = parseCreatedAtMs(createdAt)
  if (!Number.isFinite(t)) return false
  const exempt = opts?.videoId != null && COURSE_VIDEO_SUBMIT_CUTOFF_EXEMPT_IDS.has(opts.videoId)
  if (t < COURSE_VIDEO_SUBMIT_CUTOFF_MS && !exempt) return false
  const { start, end } = shanghaiDayUtcRange(shanghaiDateString())
  return t >= Date.parse(start) && t < Date.parse(end)
}

function videoSubmittable(row: { id: number; createdAt: unknown }): boolean {
  return homeworkFreshToday(row.createdAt, { videoId: row.id })
}

function jobDone(status: unknown): boolean {
  const s = String(status || '').toLowerCase()
  return s === 'completed' || s === 'success' || s === 'succeeded' || s === 'done'
}

/** keepIds：本任务当前已交的视频，重新提交时保留不变的不再校验生成日期 / 最短时长 */
function assertOwnedVideos(
  userId: number,
  ids: number[],
  need: number,
  minDurationSec: number,
  keepIds: number[] = [],
  opts?: { allowHistorical?: boolean },
) {
  const minSec = Number(minDurationSec)
  if (ids.length < need) throw new Error(`请选择至少 ${need} 条本站成片`)
  const rows = db.select().from(schema.videoGenerations).where(and(
    eq(schema.videoGenerations.userId, userId),
    inArray(schema.videoGenerations.id, ids),
  )).all()
  if (rows.length !== ids.length) throw new Error('只能提交你自己账号下的本站视频记录')
  for (const row of rows) {
    if (row.deletedAt) throw new Error(`视频 #${row.id} 已删除`)
    if (String(row.status) !== 'completed') throw new Error(`视频 #${row.id} 尚未完成，不能交作业`)
    if (keepIds.includes(row.id)) continue
    if (!opts?.allowHistorical && !videoSubmittable(row)) throw new Error(`视频 #${row.id} 不可用于交作业`)
    if (Number.isFinite(minSec) && minSec > 0) {
      const dur = Number(row.duration) || 0
      if (dur + DURATION_EPS < minSec) {
        throw new Error(`本任务要求 ≥${minSec} 秒：视频 #${row.id} 只有 ${dur} 秒，请换一条满时长的成片再交`)
      }
    }
  }
  return rows
}

function assertOwnedToolJobs(
  userId: number,
  type: string,
  ids: number[],
  need: number,
  keepIds: number[] = [],
) {
  if (ids.length < need) throw new Error(`请选择至少 ${need} 条本站记录`)
  const checkFresh = (row: { id: number; createdAt: unknown; status?: unknown; deletedAt?: unknown }) => {
    if ((row as { deletedAt?: unknown }).deletedAt) throw new Error(`记录 #${row.id} 已删除`)
    if (row.status != null && !jobDone(row.status)) throw new Error(`记录 #${row.id} 尚未完成，不能交作业`)
    if (keepIds.includes(row.id)) return
    if (!homeworkFreshToday(row.createdAt)) throw new Error(`记录 #${row.id} 不可用于交作业`)
  }
  if (type === 'subtitle_erase') {
    const rows = db.select().from(schema.subtitleEraseJobs).where(and(
      eq(schema.subtitleEraseJobs.userId, userId),
      inArray(schema.subtitleEraseJobs.id, ids),
    )).all()
    if (rows.length !== ids.length) throw new Error('只能提交你自己的去字幕任务')
    for (const row of rows) checkFresh(row)
    return rows
  }
  if (type === 'tts') {
    const rows = db.select().from(schema.ttsGenerations).where(and(
      eq(schema.ttsGenerations.userId, userId),
      inArray(schema.ttsGenerations.id, ids),
    )).all()
    if (rows.length !== ids.length) throw new Error('只能提交你自己的配音记录')
    for (const row of rows) checkFresh(row)
    return rows
  }
  if (type === 'music') {
    const rows = db.select().from(schema.musicGenerations).where(and(
      eq(schema.musicGenerations.userId, userId),
      inArray(schema.musicGenerations.id, ids),
    )).all()
    if (rows.length !== ids.length) throw new Error('只能提交你自己的音乐记录')
    for (const row of rows) checkFresh(row)
    return rows
  }
  throw new Error('未知任务类型')
}

export function submitCourseTask(opts: {
  userId: number
  day: number
  taskKey: string
  resourceIds?: number[]
  uploadedPaths?: string[]
  uploadedNames?: string[]
  note?: string
}) {
  const enrollment = getEnrollment(opts.userId) || enrollUser({ userId: opts.userId, track: DEFAULT_COURSE_TRACK })
  const trackCap = enrollmentTrackCap(enrollment)
  if (opts.day > trackCap) {
    const t = getCourseTrack(enrollment.track)
    throw new Error(`当前为「${t.shortLabel}」，最多学到第${trackCap}天；升级班次后可继续`)
  }
  const subsForGate = listSubmissions(enrollment.id)
  const requireDay1Homework = userMustCompleteDay1(opts.userId)
  const [submitter] = db.select().from(schema.users).where(eq(schema.users.id, opts.userId)).all()
  const { currentDay } = resolveEffectiveCourseDay({
    userId: opts.userId,
    username: submitter?.username,
    startDate: enrollmentStartDate(enrollment),
    trackCap,
    subs: subsForGate,
    requireDay1Homework,
  })
  if (opts.day > currentDay) throw new Error('未到开课日，不能提交未来任务')
  const waivedDays = userWaivedCourseDays(submitter?.username)
  const maxContentDay = Math.min(
    maxStudentContentDay(currentDay, subsForGate, requireDay1Homework, waivedDays),
    trackCap,
  )
  if (opts.day > maxContentDay) {
    throw new Error(courseBacklogLockMessage(listIncompleteCourseDays(currentDay, subsForGate, requireDay1Homework, waivedDays)))
  }
  const task = getCourseTask(opts.day, opts.taskKey)
  if (!task) throw new Error('任务不存在')
  if (task.type === 'image' && opts.day >= COURSE_HOMEWORK_VIDEO_ONLY_FROM_DAY) {
    throw new Error('自第11天起作业只交视频；资产图练习不用交作业')
  }

  const ids = parseIdList(opts.resourceIds)
  const need = task.requireCount || 1
  let resourceType: string | null = task.type

  const existing = db.select().from(schema.courseTaskSubmissions).where(and(
    eq(schema.courseTaskSubmissions.enrollmentId, enrollment.id),
    eq(schema.courseTaskSubmissions.day, opts.day),
    eq(schema.courseTaskSubmissions.taskKey, opts.taskKey),
  )).all()[0]
  const keepPrev = existing
    && existing.status !== 'rejected'
    && existing.status !== 'needs_revision'
  const prevIds = keepPrev ? parseIdList(existing.resourceIds) : []

  let uploadedVideos: Array<{ path: string; name: string }> = []
  if (task.portfolioUpload) {
    const paths = assertCoursePortfolioUploadPaths(opts.userId, opts.uploadedPaths || [], need)
    const names = Array.isArray(opts.uploadedNames) ? opts.uploadedNames : []
    uploadedVideos = paths.map((path, i) => ({
      path,
      name: String(names[i] || '').trim() || `剪辑成片${i + 1}`,
    }))
    resourceType = 'upload_video'
  } else if (task.type === 'video') {
    assertOwnedVideos(
      opts.userId,
      ids,
      need,
      taskHomeworkMinVideoSec(opts.day, task),
      prevIds,
    )
    resourceType = 'video_generation'
  } else if (task.type === 'image') {
    assertOwnedImages(opts.userId, ids, need, prevIds)
    resourceType = 'image_generation'
  } else if (task.type === 'subtitle_erase' || task.type === 'tts' || task.type === 'music') {
    assertOwnedToolJobs(opts.userId, task.type, ids, need, prevIds)
    resourceType = task.type
  } else if (task.type === 'checklist') {
    resourceType = 'checklist'
  } else {
    throw new Error('不支持的任务类型')
  }

  const ts = now()
  if (ids.length && !task.portfolioUpload) {
    assertResourcesNotReused(enrollment.id, resourceType || task.type, ids, existing?.id)
  }

  const prevType = String(existing?.resourceType || '')
  const replacedKeys = new Set(replacedResourceKeys(existing?.meta))
  if (prevType && prevType !== 'checklist' && keepPrev && !task.portfolioUpload) {
    for (const id of prevIds) {
      if (!(prevType === resourceType && ids.includes(id))) replacedKeys.add(resourceKey(prevType, id))
    }
  }

  const autoCheck = dayUsesAutoCheck(opts.day)
  const payload = {
    status: autoCheck ? 'checking' : 'submitted',
    resourceType,
    resourceIds: JSON.stringify(task.portfolioUpload ? uploadedVideos.map((_, i) => i + 1) : ids),
    note: opts.note?.trim() || null,
    meta: JSON.stringify({
      task_type: task.type,
      lock_in: true,
      auto_check_enabled: autoCheck,
      ...(task.portfolioUpload ? { uploaded_videos: uploadedVideos, portfolio_upload: true } : {}),
      ...(autoCheck ? { auto_check: { eta_minutes: COURSE_CHECK_ETA_MINUTES, queued_at: ts } } : {}),
      ...(replacedKeys.size ? { replaced_keys: [...replacedKeys] } : {}),
    }),
    reviewMatch: null,
    reviewNote: null,
    reviewedBy: null,
    reviewedAt: null,
    updatedAt: ts,
  }

  let saved: typeof schema.courseTaskSubmissions.$inferSelect
  if (existing) {
    db.update(schema.courseTaskSubmissions).set(payload).where(
      eq(schema.courseTaskSubmissions.id, existing.id),
    ).run()
    saved = db.select().from(schema.courseTaskSubmissions).where(
      eq(schema.courseTaskSubmissions.id, existing.id),
    ).all()[0]!
  } else {
    const result = db.insert(schema.courseTaskSubmissions).values({
      enrollmentId: enrollment.id,
      userId: opts.userId,
      courseId: COMIC_COURSE_ID,
      day: opts.day,
      taskKey: opts.taskKey,
      submittedAt: ts,
      ...payload,
    }).run()
    const id = Number(result.lastInsertRowid)
    saved = db.select().from(schema.courseTaskSubmissions).where(
      eq(schema.courseTaskSubmissions.id, id),
    ).all()[0]!
  }

  if (autoCheck && saved?.id) {
    scheduleCourseHomeworkAutoCheck(saved.id)
  }
  return saved
}

export function reviewCourseTask(opts: {
  studentUserId: number
  reviewerId: number
  day: number
  taskKey: string
  match: string
  note?: string
}) {
  const match = String(opts.match || '').trim()
  if (match !== 'match' && match !== 'mismatch') {
    throw new Error('请选择「与课程相符」或「与课程不符」')
  }
  const enrollment = getEnrollment(opts.studentUserId)
  if (!enrollment) throw new Error('该学员尚未报名')
  const task = getCourseTask(opts.day, opts.taskKey)
  if (!task) throw new Error('任务不存在')
  const existing = db.select().from(schema.courseTaskSubmissions).where(and(
    eq(schema.courseTaskSubmissions.enrollmentId, enrollment.id),
    eq(schema.courseTaskSubmissions.day, opts.day),
    eq(schema.courseTaskSubmissions.taskKey, opts.taskKey),
  )).all()[0]
  if (!existing || existing.status === 'rejected' || existing.status === 'needs_revision') {
    throw new Error('该任务尚未有效提交，不能点评')
  }
  if (existing.status === 'checking') throw new Error('系统检查中，请稍后再点评')
  const ts = now()
  db.update(schema.courseTaskSubmissions).set({
    reviewMatch: match,
    reviewNote: opts.note?.trim() || null,
    reviewedBy: opts.reviewerId,
    reviewedAt: ts,
    updatedAt: ts,
  }).where(eq(schema.courseTaskSubmissions.id, existing.id)).run()
  return db.select().from(schema.courseTaskSubmissions).where(
    eq(schema.courseTaskSubmissions.id, existing.id),
  ).all()[0]
}

/** 交作业可选视频：今天生成且已完成；第1–9天 ≥10s，第10天起 ≥13s；已交过作业的记录不再出现 */
export function listEligibleVideos(
  userId: number,
  limit = 40,
  minDurationSec?: number,
  except?: { day?: number; taskKey?: string },
) {
  const task = except?.day && except?.taskKey ? getCourseTask(except.day, except.taskKey) : null
  // 有 except 任务时以任务门槛为准（含临时不限时长）；前端传入的 min_duration 可能仍是旧的 duration_sec
  const minSec = task
    ? taskHomeworkMinVideoSec(except!.day || 0, task)
    : (Number.isFinite(Number(minDurationSec)) && Number(minDurationSec) > 0
      ? Number(minDurationSec)
      : homeworkMinVideoSec(except?.day || 0, null))
  const n = Math.min(80, Math.max(1, limit))
  const rows = db.select().from(schema.videoGenerations).where(and(
    eq(schema.videoGenerations.userId, userId),
    eq(schema.videoGenerations.status, 'completed'),
  )).orderBy(desc(schema.videoGenerations.id)).limit(Math.min(200, n * 4)).all()

  const enrollment = getEnrollment(userId)
  const exceptId = enrollment ? exceptSubmissionId(enrollment.id, except) : undefined
  const used = enrollment
    ? collectUsedResourceKeys(enrollment.id, exceptId)
    : new Set<string>()
  const current = exceptId
    ? listSubmissions(enrollment!.id).find((s) => s.id === exceptId)
    : undefined
  const keepIds = current && current.status !== 'rejected' && current.resourceType === 'video_generation'
    ? parseIdList(current.resourceIds)
    : []

  return rows
    .filter((r) => !r.deletedAt)
    .filter((r) => keepIds.includes(r.id) || videoSubmittable(r))
    .filter((r) => keepIds.includes(r.id) || (Number(r.duration) || 0) + DURATION_EPS >= minSec)
    .filter((r) => !used.has(resourceKey('video_generation', r.id)))
    .slice(0, n)
    .map((r) => {
      const style = String(r.style || '').trim()
      const isRemake = style === 'viral_remake'
      const isWedding = style === 'wedding_film'
      return {
        id: r.id,
        kind: 'video',
        duration: r.duration,
        prompt: isWedding ? '婚礼微电影' : isRemake ? '视频复刻' : (r.prompt || '').slice(0, 120),
        status: r.status,
        video_url: videoPlayPath(r),
        media_url: videoPlayPath(r),
        created_at: r.createdAt,
        completed_at: r.completedAt,
        label: isWedding ? `婚礼 #${r.id}` : isRemake ? `复刻 #${r.id}` : `视频 #${r.id}`,
      }
    })
}

function imagePlayPath(row: {
  imageUrl?: string | null
  minioUrl?: string | null
  localPath?: string | null
}) {
  return (
    sanitizeUserFacingLocalPath(row.localPath)
    || sanitizeUserFacingMediaUrl(row.minioUrl)
    || sanitizeUserFacingMediaUrl(row.imageUrl)
    || null
  )
}

/** 交作业可选图片：按扣费流水归属；再兜底活动日志 generation_id；已交过作业的记录不再出现 */
export function listEligibleImages(
  userId: number,
  limit = 40,
  except?: { day?: number; taskKey?: string },
  includeUsed = false,
) {
  const n = Math.min(80, Math.max(1, limit))
  const fetchN = includeUsed ? n : Math.min(200, n * 4)
  let rows: Array<{
    id: number
    prompt: string | null
    status: string | null
    image_url: string | null
    minio_url: string | null
    local_path: string | null
    created_at: string
    completed_at: string | null
  }> = []
  try {
    rows = sqlite.prepare(`
      SELECT ig.id, ig.prompt, ig.status, ig.image_url, ig.minio_url, ig.local_path,
             ig.created_at, ig.completed_at
      FROM image_generations ig
      WHERE ig.status = 'completed'
        AND (
          ig.credit_transaction_id IN (
            SELECT id FROM credit_transactions WHERE user_id = ?
          )
          OR ig.id IN (
            SELECT CAST(json_extract(metadata, '$.generation_id') AS INTEGER)
            FROM activity_logs
            WHERE user_id = ?
              AND json_extract(metadata, '$.generation_id') IS NOT NULL
          )
        )
      ORDER BY ig.id DESC
      LIMIT ?
    `).all(userId, userId, fetchN) as typeof rows
  } catch {
    rows = sqlite.prepare(`
      SELECT ig.id, ig.prompt, ig.status, ig.image_url, ig.minio_url, ig.local_path,
             ig.created_at, ig.completed_at
      FROM image_generations ig
      INNER JOIN credit_transactions ct ON ct.id = ig.credit_transaction_id
      WHERE ig.status = 'completed' AND ct.user_id = ?
      ORDER BY ig.id DESC
      LIMIT ?
    `).all(userId, fetchN) as typeof rows
  }

  const enrollment = includeUsed ? null : getEnrollment(userId)
  const exceptId = enrollment ? exceptSubmissionId(enrollment.id, except) : undefined
  const used = enrollment
    ? collectUsedResourceKeys(enrollment.id, exceptId)
    : new Set<string>()
  const current = exceptId
    ? listSubmissions(enrollment!.id).find((s) => s.id === exceptId)
    : undefined
  const keepIds = current && current.status !== 'rejected' && current.resourceType === 'image_generation'
    ? parseIdList(current.resourceIds)
    : []

  return rows
    .filter((r) => includeUsed || keepIds.includes(r.id) || homeworkFreshToday(r.created_at))
    .filter((r) => includeUsed || !used.has(resourceKey('image_generation', r.id)))
    .slice(0, n)
    .map((r) => ({
    id: r.id,
    kind: 'image',
    prompt: (r.prompt || '').slice(0, 120),
    status: r.status,
    media_url: r.image_url || r.minio_url || r.local_path || null,
    image_url: r.image_url || r.minio_url || r.local_path || null,
    created_at: r.created_at,
    completed_at: r.completed_at,
    label: `图片 #${r.id}`,
  }))
}

function assertOwnedImages(userId: number, ids: number[], need: number, keepIds: number[] = []) {
  if (ids.length < need) throw new Error(`请选择至少 ${need} 张本站图片`)
  const eligible = new Set(listEligibleImages(userId, 200, undefined, true).map((x) => x.id))
  for (const id of ids) {
    if (!eligible.has(id)) throw new Error(`图片 #${id} 不是你的本站生成记录，或尚未完成`)
  }
  const rows = db.select().from(schema.imageGenerations).where(
    inArray(schema.imageGenerations.id, ids),
  ).all()
  if (rows.length !== ids.length) throw new Error('只能提交本站已完成的图片记录')
  for (const row of rows) {
    if (String(row.status) !== 'completed') throw new Error(`图片 #${row.id} 尚未完成`)
    if (!imagePlayPath(row)) throw new Error(`图片 #${row.id} 缺少可预览地址`)
    if (keepIds.includes(row.id)) continue
    if (!homeworkFreshToday(row.createdAt)) throw new Error(`图片 #${row.id} 不可用于交作业`)
  }
  return rows
}

/** 查找「实战营」团队 id */
export function findCourseTeamId(): number | null {
  const [row] = db.select().from(schema.teams).where(eq(schema.teams.name, COURSE_TEAM_NAME)).all()
  return row?.id ?? null
}

/** 确保实战营团队成员都有报名记录（排行榜 / 讲师可见）；仅新建时默认 1 个月班，不覆盖已设班次 */
export function ensureCourseTeamMembersEnrolled() {
  const teamId = findCourseTeamId()
  if (!teamId) return [] as number[]
  const members = listTeamMembers(teamId)
  for (const m of members) {
    const existing = getEnrollment(m.user_id)
    if (existing) {
      enrollUser({ userId: m.user_id, note: existing.note || `team:${COURSE_TEAM_NAME}` })
    } else {
      enrollUser({ userId: m.user_id, note: `team:${COURSE_TEAM_NAME}`, track: DEFAULT_COURSE_TRACK })
    }
  }
  return members.map((m) => m.user_id)
}

export function listEligibleToolJobs(
  userId: number,
  type: 'subtitle_erase' | 'tts' | 'music',
  limit = 30,
  except?: { day?: number; taskKey?: string },
) {
  const n = Math.min(80, Math.max(1, limit))
  const enrollment = getEnrollment(userId)
  const exceptId = enrollment ? exceptSubmissionId(enrollment.id, except) : undefined
  const used = enrollment
    ? collectUsedResourceKeys(enrollment.id, exceptId)
    : new Set<string>()
  const current = exceptId
    ? listSubmissions(enrollment!.id).find((s) => s.id === exceptId)
    : undefined
  const keepIds = current && current.status !== 'rejected' && current.resourceType === type
    ? parseIdList(current.resourceIds)
    : []
  const fetchN = Math.min(200, n * 4)
  const keep = (id: number, createdAt: unknown, status?: unknown, deletedAt?: unknown) => {
    if (deletedAt) return false
    if (status != null && !jobDone(status) && !keepIds.includes(id)) return false
    if (!keepIds.includes(id) && !homeworkFreshToday(createdAt)) return false
    if (used.has(resourceKey(type, id))) return false
    return true
  }

  if (type === 'subtitle_erase') {
    return db.select().from(schema.subtitleEraseJobs).where(
      eq(schema.subtitleEraseJobs.userId, userId),
    ).orderBy(desc(schema.subtitleEraseJobs.id)).limit(fetchN).all()
      .filter((r) => keep(r.id, r.createdAt, r.status, r.deletedAt))
      .slice(0, n)
      .map((r) => ({
        id: r.id,
        kind: 'subtitle_erase',
        status: r.status,
        created_at: r.createdAt,
        label: `去字幕 #${r.id}`,
        media_url: r.outputVideoPath || r.sourceVideoPath || null,
        video_url: r.outputVideoPath || r.sourceVideoPath || null,
        duration: r.durationSec,
      }))
  }
  if (type === 'tts') {
    return db.select().from(schema.ttsGenerations).where(
      eq(schema.ttsGenerations.userId, userId),
    ).orderBy(desc(schema.ttsGenerations.id)).limit(fetchN).all()
      .filter((r) => keep(r.id, r.createdAt, r.status))
      .slice(0, n)
      .map((r) => ({
        id: r.id,
        kind: 'tts',
        status: r.status,
        created_at: r.createdAt,
        label: `配音 #${r.id}`,
        media_url: r.audioPath || null,
        prompt: (r.text || '').slice(0, 80),
        duration: r.durationSec,
      }))
  }
  return db.select().from(schema.musicGenerations).where(
    eq(schema.musicGenerations.userId, userId),
  ).orderBy(desc(schema.musicGenerations.id)).limit(fetchN).all()
    .filter((r) => keep(r.id, r.createdAt, r.status))
    .slice(0, n)
    .map((r) => ({
      id: r.id,
      kind: 'music',
      status: r.status,
      created_at: r.createdAt,
      order_no: (r as any).orderNo || null,
      label: `音乐 #${r.id}`,
      media_url: r.audioPath || null,
      prompt: (r.prompt || '').slice(0, 80),
      duration: r.durationSec,
    }))
}

export function listCourseLeaderboard(limit = 50) {
  ensureCourseTeamMembersEnrolled()
  const teamId = findCourseTeamId()
  if (!teamId) {
    return [] as Array<{
      rank: number
      user_id: number
      display_name: string
      username: string
      start_date: string
      submitted_tasks: number
      current_day: number
      team: string
    }>
  }

  const rows = sqlite.prepare(`
    SELECT u.id as user_id,
           u.username,
           u.display_name,
           COALESCE(COUNT(CASE WHEN s.status != 'rejected' THEN 1 END), 0) as submitted_tasks
    FROM team_members tm
    JOIN users u ON u.id = tm.user_id
    LEFT JOIN course_enrollments e
      ON e.user_id = u.id AND e.course_id = ? AND e.status = 'active'
    LEFT JOIN course_task_submissions s ON s.enrollment_id = e.id
    WHERE tm.team_id = ?
    GROUP BY u.id
    ORDER BY submitted_tasks DESC, u.id ASC
    LIMIT ?
  `).all(COMIC_COURSE_ID, teamId, Math.min(100, Math.max(1, limit))) as Array<{
    user_id: number
    username: string
    display_name: string | null
    submitted_tasks: number
  }>

  return rows.map((r, i) => {
    const enrollment = getEnrollment(r.user_id)
    const startDate = enrollmentStartDate(enrollment)
    const trackCap = enrollmentTrackCap(enrollment)
    const subs = enrollment ? listSubmissions(enrollment.id) : []
    const { currentDay } = resolveEffectiveCourseDay({
      userId: r.user_id,
      username: r.username,
      startDate,
      trackCap,
      subs,
      requireDay1Homework: userMustCompleteDay1(r.user_id),
    })
    return {
      rank: i + 1,
      user_id: r.user_id,
      display_name: r.display_name || r.username,
      username: r.username,
      start_date: startDate,
      submitted_tasks: Number(r.submitted_tasks) || 0,
      current_day: currentDay,
      team: COURSE_TEAM_NAME,
    }
  })
}

/** 讲师：实战营团队成员（自动报名）及进度 */
export function listInstructorStudents() {
  ensureCourseTeamMembersEnrolled()
  const teamId = findCourseTeamId()

  const rows = teamId
    ? sqlite.prepare(`
        SELECT e.id as enrollment_id,
               e.start_date as start_date,
               u.id as user_id,
               u.username,
               u.display_name,
               COALESCE(COUNT(CASE WHEN s.status != 'rejected' THEN 1 END), 0) as submitted_tasks
        FROM team_members tm
        JOIN users u ON u.id = tm.user_id
        LEFT JOIN course_enrollments e
          ON e.user_id = u.id AND e.course_id = ? AND e.status = 'active'
        LEFT JOIN course_task_submissions s ON s.enrollment_id = e.id
        WHERE tm.team_id = ?
        GROUP BY u.id
        ORDER BY submitted_tasks DESC, u.id ASC
      `).all(COMIC_COURSE_ID, teamId) as Array<{
        enrollment_id: number | null
        start_date: string | null
        user_id: number
        username: string
        display_name: string | null
        submitted_tasks: number
      }>
    : sqlite.prepare(`
        SELECT e.id as enrollment_id,
               e.start_date as start_date,
               e.user_id,
               u.username,
               u.display_name,
               COUNT(CASE WHEN s.status != 'rejected' THEN 1 END) as submitted_tasks
        FROM course_enrollments e
        JOIN users u ON u.id = e.user_id
        LEFT JOIN course_task_submissions s ON s.enrollment_id = e.id
        WHERE e.course_id = ? AND e.status = 'active'
        GROUP BY e.id
        ORDER BY submitted_tasks DESC, e.id ASC
      `).all(COMIC_COURSE_ID) as Array<{
        enrollment_id: number | null
        start_date: string | null
        user_id: number
        username: string
        display_name: string | null
        submitted_tasks: number
      }>

  return rows.map((r) => {
    const enrollment = getEnrollment(r.user_id)
    const enrollmentId = r.enrollment_id || enrollment?.id || 0
    const startDate = enrollmentStartDate(enrollment || { startDate: r.start_date })
    const trackInfo = serializeTrack(enrollment)
    const trackCap = trackInfo.available_max_day
    const subs = enrollmentId ? listSubmissions(enrollmentId) : []
    const requireDay1Homework = userMustCompleteDay1(r.user_id)
    const { currentDay: cappedDay } = resolveEffectiveCourseDay({
      userId: r.user_id,
      username: r.username,
      startDate,
      trackCap,
      subs,
      requireDay1Homework,
    })
    let completedDays = 0
    for (const dayDef of COMIC_COURSE_DAYS) {
      if (dayDef.day > cappedDay) break
      const prog = dayProgress(dayDef, subs)
      if ((dayDef.day === 1 && !requireDay1Homework) || prog.complete) completedDays += 1
    }
    return {
      enrollment_id: enrollmentId,
      user_id: r.user_id,
      username: r.username,
      display_name: r.display_name || r.username,
      start_date: startDate,
      track: trackInfo.id,
      track_label: trackInfo.label,
      track_short_label: trackInfo.short_label,
      track_max_day: trackInfo.max_day,
      current_day: cappedDay,
      submitted_tasks: Number(r.submitted_tasks) || 0,
      completed_days: completedDays,
      total_days: trackCap,
      team: COURSE_TEAM_NAME,
    }
  })
}

/** 后台：学员班次列表（实战营团队 + 已报名） */
export function listAdminCourseEnrollments() {
  ensureCourseTeamMembersEnrolled()
  syncCourseEnrollmentTracks()
  const items = listInstructorStudents()
  const counts: Record<string, number> = { month1: 0, month2: 0, month3: 0 }
  for (const row of items) {
    const id = normalizeCourseTrack((row as any).track)
    counts[id] = (counts[id] || 0) + 1
  }
  return {
    tracks: COURSE_TRACKS.map((t) => ({
      id: t.id,
      label: t.label,
      short_label: t.shortLabel,
      months: t.months,
      max_day: t.maxDay,
      goal: t.goal,
      count: counts[t.id] || 0,
    })),
    items,
    total: items.length,
  }
}

/** 讲师：查看学员近期生成视频（不限是否已交作业） */
export function listInstructorStudentVideos(studentUserId: number, limit = 40) {
  const rows = db.select().from(schema.videoGenerations).where(and(
    eq(schema.videoGenerations.userId, studentUserId),
    eq(schema.videoGenerations.status, 'completed'),
  )).orderBy(desc(schema.videoGenerations.id)).limit(Math.min(80, Math.max(1, limit))).all()

  return rows
    .filter((r) => !r.deletedAt)
    .map((r) => ({
      id: r.id,
      kind: 'video',
      duration: r.duration,
      prompt: r.prompt || '',
      status: r.status,
      video_url: videoPlayPath(r),
      media_url: videoPlayPath(r),
      created_at: r.createdAt,
      completed_at: r.completedAt,
      label: `视频 #${r.id}`,
    }))
}

/** 讲师查看某学员完整课程（含提交素材预览） */
export function getInstructorStudentOverview(studentUserId: number) {
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, studentUserId)).all()
  if (!user) return { error: 'not_found' as const }
  const overview = getCourseOverview(studentUserId)
  // 讲师视角：该学员班次内每一天都带视频与提交资源
  const enrollment = getEnrollment(studentUserId)
  if (!enrollment) return { error: 'not_enrolled' as const, user: { id: user.id, username: user.username, display_name: user.displayName } }
  const startDate = enrollmentStartDate(enrollment)
  const trackCap = enrollmentTrackCap(enrollment)
  const subs = listSubmissions(enrollment.id)
  const requireDay1Homework = userMustCompleteDay1(studentUserId)
  const { currentDay } = resolveEffectiveCourseDay({
    userId: studentUserId,
    username: user.username,
    startDate,
    trackCap,
    subs,
    requireDay1Homework,
  })
  // 讲师学员总览同样用轻量日卡；某天详情走 getInstructorStudentDay
  const days = COMIC_COURSE_DAYS.filter((d) => d.day <= trackCap).map((d) => serializeDayPublic(d, currentDay, subs, {
    userId: studentUserId,
    startDate,
    includeVideos: false,
    revealAll: true,
    requireDay1Homework,
    lite: true,
  }))
  return {
    error: null as null,
    student: {
      id: user.id,
      username: user.username,
      display_name: user.displayName || user.username,
      track: overview.enrollment?.track,
      track_label: overview.enrollment?.track_label,
    },
    overview: {
      ...overview,
      days,
      today: days.find((d: any) => d.day === currentDay) || null,
    },
  }
}

export function getInstructorStudentDay(studentUserId: number, day: number) {
  // 讲师查看学员日程：强制展开全部课程内容
  const detail = getCourseDayDetail(studentUserId, day, { role: 'admin' })
  if (detail.error) return detail
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, studentUserId)).all()
  return {
    ...detail,
    student: user
      ? { id: user.id, username: user.username, display_name: user.displayName || user.username }
      : null,
  }
}
