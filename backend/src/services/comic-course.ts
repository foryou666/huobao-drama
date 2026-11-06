import { and, desc, eq, inArray, ne } from 'drizzle-orm'
import { db, schema, sqlite } from '../db/index.js'
import { now } from '../utils/response.js'
import {
  COMIC_COURSE_CAMP_START_DATE,
  COMIC_COURSE_DAYS,
  COMIC_COURSE_ID,
  COMIC_COURSE_OPEN_THROUGH_DAY,
  COMIC_COURSE_OPEN_THROUGH_EFFECTIVE_FROM,
  COMIC_COURSE_PHASES,
  COMIC_COURSE_TAGLINE,
  COMIC_COURSE_TITLE,
  COURSE_HOMEWORK_VIDEO_ONLY_FROM_DAY,
  courseDayCount,
  getCourseDay,
  getCourseTask,
  visibleDayTasks,
  visibleHomeworkTasks,
  type CourseDayDef,
  type CourseTaskDef,
} from '../data/comic-course-curriculum.js'
import { canManageTeamMembers, getUserTeams, listTeamMembers } from './teams.js'

const MIN_VIDEO_DURATION = 14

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

/** 报名日起算的第几天（含第 1 天），上限为课表总天数；可被 OPEN_THROUGH_DAY 手动封顶 */
export function computeCurrentDay(startDate: string, today = shanghaiDateString()): number {
  const start = parseDateOnly(startDate)
  const end = parseDateOnly(today)
  const diff = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1
  if (diff < 1) return 1
  let day = Math.min(courseDayCount(), diff)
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

function collectUsedResourceKeys(enrollmentId: number, exceptSubId?: number) {
  const used = new Set<string>()
  for (const s of listSubmissions(enrollmentId)) {
    if (s.status === 'rejected') continue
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
      throw new Error(`记录 #${id} 已用于其他作业，每条图片或视频只能提交一次`)
    }
  }
}

export function findUserByUsernameOrPhone(usernameOrPhone: string) {
  const key = String(usernameOrPhone || '').trim()
  if (!key) return null
  const [row] = db.select().from(schema.users).where(eq(schema.users.username, key)).all()
  return row || null
}

export function getEnrollment(userId: number, courseId = COMIC_COURSE_ID) {
  const [row] = db.select().from(schema.courseEnrollments).where(and(
    eq(schema.courseEnrollments.userId, userId),
    eq(schema.courseEnrollments.courseId, courseId),
  )).all()
  return row || null
}

/** 实战营进度开营日：全员同一天，避免晚报名的人卡在 Day1 */
export function courseCampStartDate() {
  return COMIC_COURSE_CAMP_START_DATE
}

export function enrollUser(opts: {
  userId: number
  startDate?: string
  note?: string
  courseId?: string
}) {
  const courseId = opts.courseId || COMIC_COURSE_ID
  const existing = getEnrollment(opts.userId, courseId)
  const ts = now()
  const startDate = (opts.startDate || COMIC_COURSE_CAMP_START_DATE).slice(0, 10)
  if (existing) {
    const patch: Record<string, unknown> = {
      status: 'active',
      note: opts.note != null ? opts.note : existing.note,
      updatedAt: ts,
    }
    // 对齐到全营开营日（晚报名不应少解锁天数）
    if (String(existing.startDate || '').slice(0, 10) !== COMIC_COURSE_CAMP_START_DATE) {
      patch.startDate = COMIC_COURSE_CAMP_START_DATE
    }
    db.update(schema.courseEnrollments).set(patch).where(eq(schema.courseEnrollments.id, existing.id)).run()
    return getEnrollment(opts.userId, courseId)!
  }
  const result = db.insert(schema.courseEnrollments).values({
    userId: opts.userId,
    courseId,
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

/** 启动时把全部报名记录的开营日对齐到全营开营日 */
export function syncCourseEnrollmentStartDates(courseId = COMIC_COURSE_ID) {
  const result = db.update(schema.courseEnrollments).set({
    startDate: COMIC_COURSE_CAMP_START_DATE,
    updatedAt: now(),
  }).where(and(
    eq(schema.courseEnrollments.courseId, courseId),
    ne(schema.courseEnrollments.startDate, COMIC_COURSE_CAMP_START_DATE),
  )).run()
  return Number(result.changes) || 0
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
  return subs.some((s) => s.day === day && s.taskKey === taskKey && s.status !== 'rejected')
}

function dayProgress(dayDef: CourseDayDef, subs: ReturnType<typeof listSubmissions>) {
  const tasks = visibleHomeworkTasks(dayDef)
  const total = tasks.length
  const done = tasks.filter((t) => taskDone(subs, dayDef.day, t.key)).length
  return { total, done, complete: total > 0 && done >= total }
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

/** 已开课日中尚未完成的天数（老用户不含第1天） */
export function listIncompleteCourseDays(
  currentDay: number,
  subs: ReturnType<typeof listSubmissions>,
  requireDay1Homework = false,
): number[] {
  const out: number[] = []
  const last = Math.max(1, Math.min(courseDayCount(), currentDay))
  const from = requireDay1Homework ? 1 : 2
  for (let d = from; d <= last; d += 1) {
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
): number {
  const incomplete = listIncompleteCourseDays(currentDay, subs, requireDay1Homework)
  if (incomplete.length < COURSE_BACKLOG_LOCK_AT) return currentDay
  return incomplete[COURSE_BACKLOG_LOCK_AT - 1] || currentDay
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
      video_url: r.videoUrl || r.minioUrl || r.localPath || null,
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
  },
) {
  const calendarOpened = dayDef.day <= currentDay
  const maxContentDay = opts?.maxContentDay ?? currentDay
  const backlogBlocked = !opts?.revealAll && calendarOpened && dayDef.day > maxContentDay
  const canSubmit = calendarOpened && !backlogBlocked
  const contentUnlocked = !!opts?.revealAll || canSubmit
  const progress = dayProgress(dayDef, subs)
  const waiveDay1 = dayDef.day === 1 && !opts?.requireDay1Homework
  if (waiveDay1) {
    progress.complete = true
    if (progress.total > 0) progress.done = progress.total
  }
  const calendarDate = opts?.startDate
    ? courseDayCalendarDate(opts.startDate, dayDef.day)
    : null
  const dayVideos = (contentUnlocked && opts?.includeVideos && opts.userId && opts.startDate)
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
      progress: waiveDay1
        ? { total: dayDef.tasks.length, done: dayDef.tasks.length, complete: true }
        : { total: dayDef.tasks.length, done: 0, complete: false },
      tasks: [] as ReturnType<typeof serializeTask>[],
      examples: [] as Array<{ title: string; caption: string; image_url: string; thumb_url: string; video_url: string; group: string; prompt: string; forbid_prompt: string }>,
      materials: [] as Array<{ title: string; url: string; filename?: string }>,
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
    day_videos: dayVideos,
  }
}

function videoPlayPath(row: {
  videoUrl?: string | null
  minioUrl?: string | null
  localPath?: string | null
}) {
  return row.videoUrl || row.minioUrl || row.localPath || null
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
        media_url: r.imageUrl || r.minioUrl || r.localPath || null,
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
  return ids.map((id) => ({ id, kind: type || 'unknown', label: `#${id}`, media_url: null }))
}

function serializeTask(
  task: CourseTaskDef,
  day: number,
  subs: ReturnType<typeof listSubmissions>,
  opts?: { canSubmit?: boolean; userId?: number },
) {
  const sub = subs.find((s) => s.day === day && s.taskKey === task.key)
  const canSubmit = opts?.canSubmit !== false
  const resourceIds = sub ? parseIdList(sub.resourceIds) : []
  const resources = (sub && opts?.userId)
    ? hydrateSubmissionResources(opts.userId, sub.resourceType, resourceIds)
    : []
  return {
    key: task.key,
    type: task.type,
    title: task.title,
    brief: task.brief,
    requirement: task.requirement,
    style: task.style || null,
    require_count: task.requireCount || 1,
    duration_sec: task.durationSec || null,
    starter_prompt: task.starterPrompt || null,
    source_link: task.sourceLink || null,
    deep_link: task.deepLink,
    lock_in: task.lockIn,
    can_submit: canSubmit,
    requires_homework: task.homework !== false && !(task.type === 'image' && day >= COURSE_HOMEWORK_VIDEO_ONLY_FROM_DAY),
    submitted: !!sub && sub.status !== 'rejected',
    submission: sub
      ? {
          id: sub.id,
          status: sub.status,
          resource_type: sub.resourceType,
          resource_ids: resourceIds,
          resources,
          note: sub.note,
          submitted_at: sub.submittedAt,
          review_match: sub.reviewMatch === 'match' || sub.reviewMatch === 'mismatch' ? sub.reviewMatch : null,
          review_note: sub.reviewNote || null,
          reviewed_at: sub.reviewedAt || null,
        }
      : null,
  }
}

export function getCourseOverview(userId: number, viewer?: CourseViewer) {
  let enrollment = getEnrollment(userId)
  if (!enrollment) {
    enrollment = enrollUser({ userId, note: 'auto-enroll on first visit' })
  } else {
    enrollment = enrollUser({ userId }) // 对齐全营开营日
  }
  const campStart = COMIC_COURSE_CAMP_START_DATE
  const currentDay = computeCurrentDay(campStart)
  const subs = listSubmissions(enrollment.id)
  const [me] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  const instructor = isCourseInstructor(viewer || {
    id: me?.id,
    username: me?.username,
    role: me?.role,
    displayName: me?.displayName || undefined,
  })
  const requireDay1Homework = userMustCompleteDay1(userId)
  const incompleteDays = listIncompleteCourseDays(currentDay, subs, requireDay1Homework)
  const maxContentDay = instructor ? currentDay : maxStudentContentDay(currentDay, subs, requireDay1Homework)
  const backlogReason = incompleteDays.length >= COURSE_BACKLOG_LOCK_AT
    ? courseBacklogLockMessage(incompleteDays)
    : null
  // 课表列表不带视频；今天详情带当天生成视频；讲师可看全部日期详情
  const days = COMIC_COURSE_DAYS.map((d) => serializeDayPublic(d, currentDay, subs, {
    userId,
    startDate: campStart,
    includeVideos: d.day === currentDay && d.day <= maxContentDay,
    revealAll: instructor,
    maxContentDay,
    backlogReason,
    requireDay1Homework,
  }))
  const completedDays = days.filter((d: any) => d.can_submit !== false && d.progress?.complete).length
  const today = days.find((d: any) => d.day === currentDay) || null
  return {
    course: {
      id: COMIC_COURSE_ID,
      title: COMIC_COURSE_TITLE,
      tagline: COMIC_COURSE_TAGLINE,
      total_days: courseDayCount(),
      camp_start_date: campStart,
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
      start_date: campStart,
      status: enrollment.status,
      current_day: currentDay,
      today_date: shanghaiDateString(),
      max_content_day: maxContentDay,
    },
    stats: {
      completed_days: completedDays,
      submitted_tasks: subs.filter((s) => s.status !== 'rejected').length,
      total_tasks: COMIC_COURSE_DAYS.reduce((n, d) => n + visibleHomeworkTasks(d).length, 0),
    },
    backlog: {
      lock_at: COURSE_BACKLOG_LOCK_AT,
      incomplete_days: incompleteDays,
      locked: !instructor && incompleteDays.length >= COURSE_BACKLOG_LOCK_AT && maxContentDay < currentDay,
      max_content_day: maxContentDay,
      message: backlogReason,
    },
    is_instructor: instructor,
    today,
    days,
  }
}

export function getCourseDayDetail(userId: number, day: number, viewer?: CourseViewer) {
  let enrollment = getEnrollment(userId)
  if (!enrollment) enrollment = enrollUser({ userId, note: 'auto-enroll on first visit' })
  else enrollment = enrollUser({ userId })
  const campStart = COMIC_COURSE_CAMP_START_DATE
  const currentDay = computeCurrentDay(campStart)
  const dayDef = getCourseDay(day)
  if (!dayDef) return { error: 'not_found' as const }
  const subs = listSubmissions(enrollment.id)
  const [me] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  const instructor = isCourseInstructor(viewer || {
    id: me?.id,
    username: me?.username,
    role: me?.role,
    displayName: me?.displayName || undefined,
  })
  const requireDay1Homework = userMustCompleteDay1(userId)
  const incompleteDays = listIncompleteCourseDays(currentDay, subs, requireDay1Homework)
  const maxContentDay = instructor ? currentDay : maxStudentContentDay(currentDay, subs, requireDay1Homework)
  const backlogReason = incompleteDays.length >= COURSE_BACKLOG_LOCK_AT
    ? courseBacklogLockMessage(incompleteDays)
    : null
  const card = serializeDayPublic(dayDef, currentDay, subs, {
    userId,
    startDate: campStart,
    includeVideos: true,
    revealAll: instructor,
    maxContentDay,
    backlogReason,
    requireDay1Homework,
  })
  return {
    error: null,
    day: card,
    enrollment: {
      id: enrollment.id,
      start_date: campStart,
      status: enrollment.status,
      current_day: currentDay,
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
      total_days: courseDayCount(),
      camp_start_date: campStart,
    },
  }
}

function assertOwnedVideos(userId: number, ids: number[], need: number, _minDurationSec = MIN_VIDEO_DURATION) {
  void _minDurationSec
  if (ids.length < need) throw new Error(`请选择至少 ${need} 条本站成片`)
  const rows = db.select().from(schema.videoGenerations).where(and(
    eq(schema.videoGenerations.userId, userId),
    inArray(schema.videoGenerations.id, ids),
  )).all()
  if (rows.length !== ids.length) throw new Error('只能提交你自己账号下的本站视频记录')
  for (const row of rows) {
    if (row.deletedAt) throw new Error(`视频 #${row.id} 已删除`)
    if (String(row.status) !== 'completed') throw new Error(`视频 #${row.id} 尚未完成，不能交作业`)
  }
  return rows
}

function assertOwnedToolJobs(userId: number, type: string, ids: number[], need: number) {
  if (ids.length < need) throw new Error(`请选择至少 ${need} 条本站记录`)
  if (type === 'subtitle_erase') {
    const rows = db.select().from(schema.subtitleEraseJobs).where(and(
      eq(schema.subtitleEraseJobs.userId, userId),
      inArray(schema.subtitleEraseJobs.id, ids),
    )).all()
    if (rows.length !== ids.length) throw new Error('只能提交你自己的去字幕任务')
    return rows
  }
  if (type === 'tts') {
    const rows = db.select().from(schema.ttsGenerations).where(and(
      eq(schema.ttsGenerations.userId, userId),
      inArray(schema.ttsGenerations.id, ids),
    )).all()
    if (rows.length !== ids.length) throw new Error('只能提交你自己的配音记录')
    return rows
  }
  if (type === 'music') {
    const rows = db.select().from(schema.musicGenerations).where(and(
      eq(schema.musicGenerations.userId, userId),
      inArray(schema.musicGenerations.id, ids),
    )).all()
    if (rows.length !== ids.length) throw new Error('只能提交你自己的音乐记录')
    return rows
  }
  throw new Error('未知任务类型')
}

export function submitCourseTask(opts: {
  userId: number
  day: number
  taskKey: string
  resourceIds?: number[]
  note?: string
}) {
  const enrollment = getEnrollment(opts.userId) || enrollUser({ userId: opts.userId })
  const currentDay = computeCurrentDay(COMIC_COURSE_CAMP_START_DATE)
  if (opts.day > currentDay) throw new Error('未到开课日，不能提交未来任务')
  const subsForGate = listSubmissions(enrollment.id)
  const requireDay1Homework = userMustCompleteDay1(opts.userId)
  const maxContentDay = maxStudentContentDay(currentDay, subsForGate, requireDay1Homework)
  if (opts.day > maxContentDay) {
    throw new Error(courseBacklogLockMessage(listIncompleteCourseDays(currentDay, subsForGate, requireDay1Homework)))
  }
  const task = getCourseTask(opts.day, opts.taskKey)
  if (!task) throw new Error('任务不存在')
  if (task.type === 'image' && opts.day >= COURSE_HOMEWORK_VIDEO_ONLY_FROM_DAY) {
    throw new Error('自第11天起作业只交视频；资产图练习不用交作业')
  }

  const ids = parseIdList(opts.resourceIds)
  const need = task.requireCount || 1
  let resourceType: string | null = task.type

  if (task.type === 'video') {
    assertOwnedVideos(opts.userId, ids, need, task.durationSec || MIN_VIDEO_DURATION)
    resourceType = 'video_generation'
  } else if (task.type === 'image') {
    assertOwnedImages(opts.userId, ids, need)
    resourceType = 'image_generation'
  } else if (task.type === 'subtitle_erase' || task.type === 'tts' || task.type === 'music') {
    assertOwnedToolJobs(opts.userId, task.type, ids, need)
    resourceType = task.type
  } else if (task.type === 'checklist') {
    resourceType = 'checklist'
  } else {
    throw new Error('不支持的任务类型')
  }

  const ts = now()
  const existing = db.select().from(schema.courseTaskSubmissions).where(and(
    eq(schema.courseTaskSubmissions.enrollmentId, enrollment.id),
    eq(schema.courseTaskSubmissions.day, opts.day),
    eq(schema.courseTaskSubmissions.taskKey, opts.taskKey),
  )).all()[0]

  if (ids.length) {
    assertResourcesNotReused(enrollment.id, resourceType || task.type, ids, existing?.id)
  }

  const payload = {
    status: 'submitted',
    resourceType,
    resourceIds: JSON.stringify(ids),
    note: opts.note?.trim() || null,
    meta: JSON.stringify({ task_type: task.type, lock_in: true }),
    reviewMatch: null,
    reviewNote: null,
    reviewedBy: null,
    reviewedAt: null,
    updatedAt: ts,
  }

  if (existing) {
    db.update(schema.courseTaskSubmissions).set(payload).where(
      eq(schema.courseTaskSubmissions.id, existing.id),
    ).run()
    return db.select().from(schema.courseTaskSubmissions).where(
      eq(schema.courseTaskSubmissions.id, existing.id),
    ).all()[0]
  }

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
  return db.select().from(schema.courseTaskSubmissions).where(
    eq(schema.courseTaskSubmissions.id, id),
  ).all()[0]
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
  if (!existing || existing.status === 'rejected') throw new Error('该任务尚未提交，不能点评')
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

/** 交作业可选视频：已完成即可，不限制秒数；已交过作业的记录不再出现 */
export function listEligibleVideos(
  userId: number,
  limit = 40,
  _minDurationSec?: number,
  except?: { day?: number; taskKey?: string },
) {
  void _minDurationSec
  const n = Math.min(80, Math.max(1, limit))
  const rows = db.select().from(schema.videoGenerations).where(and(
    eq(schema.videoGenerations.userId, userId),
    eq(schema.videoGenerations.status, 'completed'),
  )).orderBy(desc(schema.videoGenerations.id)).limit(Math.min(200, n * 4)).all()

  const enrollment = getEnrollment(userId)
  const used = enrollment
    ? collectUsedResourceKeys(enrollment.id, exceptSubmissionId(enrollment.id, except))
    : new Set<string>()

  return rows
    .filter((r) => !r.deletedAt)
    .filter((r) => !used.has(resourceKey('video_generation', r.id)))
    .slice(0, n)
    .map((r) => {
      const isRemake = String(r.style || '') === 'viral_remake'
      return {
        id: r.id,
        kind: 'video',
        duration: r.duration,
        prompt: isRemake ? '一键复刻成片' : (r.prompt || '').slice(0, 120),
        status: r.status,
        video_url: videoPlayPath(r),
        media_url: videoPlayPath(r),
        created_at: r.createdAt,
        completed_at: r.completedAt,
        label: isRemake ? `复刻 #${r.id}` : `视频 #${r.id}`,
      }
    })
}

function imagePlayPath(row: {
  imageUrl?: string | null
  minioUrl?: string | null
  localPath?: string | null
}) {
  return row.imageUrl || row.minioUrl || row.localPath || null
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
  const used = enrollment
    ? collectUsedResourceKeys(enrollment.id, exceptSubmissionId(enrollment.id, except))
    : new Set<string>()

  return rows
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

function assertOwnedImages(userId: number, ids: number[], need: number) {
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
  }
  return rows
}

/** 查找「实战营」团队 id */
export function findCourseTeamId(): number | null {
  const [row] = db.select().from(schema.teams).where(eq(schema.teams.name, COURSE_TEAM_NAME)).all()
  return row?.id ?? null
}

/** 确保实战营团队成员都有报名记录（排行榜 / 讲师可见） */
export function ensureCourseTeamMembersEnrolled() {
  const teamId = findCourseTeamId()
  if (!teamId) return [] as number[]
  const members = listTeamMembers(teamId)
  for (const m of members) {
    enrollUser({ userId: m.user_id, note: `team:${COURSE_TEAM_NAME}` })
  }
  return members.map((m) => m.user_id)
}

export function listEligibleToolJobs(userId: number, type: 'subtitle_erase' | 'tts' | 'music', limit = 30) {
  if (type === 'subtitle_erase') {
    return db.select().from(schema.subtitleEraseJobs).where(
      eq(schema.subtitleEraseJobs.userId, userId),
    ).orderBy(desc(schema.subtitleEraseJobs.id)).limit(limit).all().map((r) => ({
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
    ).orderBy(desc(schema.ttsGenerations.id)).limit(limit).all().map((r) => ({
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
  ).orderBy(desc(schema.musicGenerations.id)).limit(limit).all().map((r) => ({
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

  const currentDay = computeCurrentDay(COMIC_COURSE_CAMP_START_DATE)
  return rows.map((r, i) => ({
    rank: i + 1,
    user_id: r.user_id,
    display_name: r.display_name || r.username,
    username: r.username,
    start_date: COMIC_COURSE_CAMP_START_DATE,
    submitted_tasks: Number(r.submitted_tasks) || 0,
    current_day: currentDay,
    team: COURSE_TEAM_NAME,
  }))
}

/** 讲师：实战营团队成员（自动报名）及进度 */
export function listInstructorStudents() {
  ensureCourseTeamMembersEnrolled()
  const teamId = findCourseTeamId()
  const currentDay = computeCurrentDay(COMIC_COURSE_CAMP_START_DATE)

  const rows = teamId
    ? sqlite.prepare(`
        SELECT e.id as enrollment_id,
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
        user_id: number
        username: string
        display_name: string | null
        submitted_tasks: number
      }>
    : sqlite.prepare(`
        SELECT e.id as enrollment_id,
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
        user_id: number
        username: string
        display_name: string | null
        submitted_tasks: number
      }>

  return rows.map((r) => {
    const enrollmentId = r.enrollment_id || getEnrollment(r.user_id)?.id || 0
    const subs = enrollmentId ? listSubmissions(enrollmentId) : []
    let completedDays = 0
    const requireDay1Homework = userMustCompleteDay1(r.user_id)
    for (const dayDef of COMIC_COURSE_DAYS) {
      if (dayDef.day > currentDay) break
      const prog = dayProgress(dayDef, subs)
      if ((dayDef.day === 1 && !requireDay1Homework) || prog.complete) completedDays += 1
    }
    return {
      enrollment_id: enrollmentId,
      user_id: r.user_id,
      username: r.username,
      display_name: r.display_name || r.username,
      start_date: COMIC_COURSE_CAMP_START_DATE,
      current_day: currentDay,
      submitted_tasks: Number(r.submitted_tasks) || 0,
      completed_days: completedDays,
      total_days: courseDayCount(),
      team: COURSE_TEAM_NAME,
    }
  })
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
  // 讲师视角：每一天都带视频与提交资源
  const enrollment = getEnrollment(studentUserId)
  if (!enrollment) return { error: 'not_enrolled' as const, user: { id: user.id, username: user.username, display_name: user.displayName } }
  const campStart = COMIC_COURSE_CAMP_START_DATE
  const currentDay = computeCurrentDay(campStart)
  const subs = listSubmissions(enrollment.id)
  const days = COMIC_COURSE_DAYS.map((d) => serializeDayPublic(d, currentDay, subs, {
    userId: studentUserId,
    startDate: campStart,
    includeVideos: true,
    revealAll: true,
    requireDay1Homework: userMustCompleteDay1(studentUserId),
  }))
  return {
    error: null as null,
    student: {
      id: user.id,
      username: user.username,
      display_name: user.displayName || user.username,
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
