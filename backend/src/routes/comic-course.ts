import { Hono } from 'hono'
import { requireAdmin, requireAuth, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { success, badRequest, notFound, forbidden } from '../utils/response.js'
import {
  courseCampStartDate,
  enrollUser,
  ensureDemoCourseEnrollment,
  findUserByUsernameOrPhone,
  getCourseDayDetail,
  getCourseOverview,
  getEnrollment,
  getInstructorStudentDay,
  getInstructorStudentOverview,
  isCourseInstructor,
  listCourseLeaderboard,
  listEligibleImages,
  listEligibleToolJobs,
  listEligibleVideos,
  listInstructorStudentVideos,
  listInstructorStudents,
  listUserVideosForCourseDay,
  COURSE_TEAM_NAME,
  reviewCourseTask,
  submitCourseTask,
  userCanAccessComicCourse,
} from '../services/comic-course.js'
import { getCampTeamDayStats, getCampTeamRangeStats } from '../services/camp-team-stats.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', requireAuth)
app.use('*', async (c, next) => {
  const user = getAuthUser(c)
  if (!userCanAccessComicCourse(user.id, user.role)) {
    return forbidden(c, '实训营内容仅对实训营团队成员开放')
  }
  await next()
})

/** 课程总览：全部可预览；当天及以前可交作业 */
app.get('/me', (c) => {
  const user = getAuthUser(c)
  ensureDemoCourseEnrollment()
  return success(c, getCourseOverview(user.id, {
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
  }))
})

app.get('/days/:day', (c) => {
  const user = getAuthUser(c)
  const day = Number(c.req.param('day'))
  if (!Number.isFinite(day) || day < 1) return badRequest(c, '无效的课程日')
  const data = getCourseDayDetail(user.id, day, {
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
  })
  if (data.error === 'not_found') return notFound(c, '课程日不存在')
  return success(c, { locked: false, ...data })
})

app.post('/enroll', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({}))
  const enrollment = enrollUser({
    userId: user.id,
    startDate: body.start_date ? String(body.start_date).slice(0, 10) : undefined,
    note: body.note != null ? String(body.note) : undefined,
  })
  return success(c, { enrollment, overview: getCourseOverview(user.id) })
})

app.post('/days/:day/tasks/:taskKey/submit', async (c) => {
  const user = getAuthUser(c)
  const day = Number(c.req.param('day'))
  const taskKey = String(c.req.param('taskKey') || '').trim()
  if (!Number.isFinite(day) || !taskKey) return badRequest(c, '参数无效')
  const body = await c.req.json().catch(() => ({}))
  const ids = Array.isArray(body.resource_ids)
    ? body.resource_ids.map((x: any) => Number(x)).filter((n: number) => Number.isFinite(n) && n > 0)
    : []
  try {
    const submission = submitCourseTask({
      userId: user.id,
      day,
      taskKey,
      resourceIds: ids,
      note: body.note != null ? String(body.note) : undefined,
    })
    return success(c, {
      submission,
      overview: getCourseOverview(user.id),
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '提交失败')
  }
})

app.get('/eligible/videos', (c) => {
  const user = getAuthUser(c)
  const limit = Number(c.req.query('limit') || 40)
  const minDurationRaw = c.req.query('min_duration')
  const minDuration = minDurationRaw != null && minDurationRaw !== ''
    ? Number(minDurationRaw)
    : undefined
  const except = {
    day: Number(c.req.query('except_day') || 0) || undefined,
    taskKey: String(c.req.query('except_task') || '').trim() || undefined,
  }
  return success(c, {
    items: listEligibleVideos(user.id, limit, minDuration, except),
    min_duration: Number.isFinite(minDuration as number) ? minDuration : null,
  })
})

app.get('/eligible/images', (c) => {
  const user = getAuthUser(c)
  const limit = Number(c.req.query('limit') || 40)
  const except = {
    day: Number(c.req.query('except_day') || 0) || undefined,
    taskKey: String(c.req.query('except_task') || '').trim() || undefined,
  }
  return success(c, { items: listEligibleImages(user.id, limit, except) })
})

/** 某课程日对应日历日内，当前账号生成的视频 */
app.get('/days/:day/videos', (c) => {
  const user = getAuthUser(c)
  const day = Number(c.req.param('day'))
  if (!Number.isFinite(day) || day < 1) return badRequest(c, '无效的课程日')
  const enrollment = getEnrollment(user.id)
  if (!enrollment) return badRequest(c, '尚未报名')
  const pack = listUserVideosForCourseDay(user.id, courseCampStartDate(), day)
  return success(c, { locked: false, day, ...pack })
})

app.get('/eligible/tools/:type', (c) => {
  const user = getAuthUser(c)
  const type = String(c.req.param('type') || '')
  if (type !== 'subtitle_erase' && type !== 'tts' && type !== 'music') {
    return badRequest(c, 'type 须为 subtitle_erase / tts / music')
  }
  return success(c, { items: listEligibleToolJobs(user.id, type) })
})

app.get('/leaderboard', (c) => {
  return success(c, {
    team: COURSE_TEAM_NAME,
    items: listCourseLeaderboard(50),
  })
})

function requireInstructor(c: any) {
  const user = getAuthUser(c)
  if (!isCourseInstructor({
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
  })) {
    return false
  }
  return true
}

/** 讲师：学员列表（本站管理员 + 实战营团队管理员） */
app.get('/instructor/students', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要实战营讲师权限（本站管理员或实战营团队管理员）')
  return success(c, {
    items: listInstructorStudents(),
    instructors: ['site_admin', 'course_team_admin'],
  })
})

/** 讲师：查看某学员全部课程与作品 */
app.get('/instructor/students/:userId', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要实战营讲师权限')
  const userId = Number(c.req.param('userId'))
  if (!Number.isFinite(userId) || userId < 1) return badRequest(c, '无效学员')
  const data = getInstructorStudentOverview(userId)
  if (data.error === 'not_found') return notFound(c, '学员不存在')
  if (data.error === 'not_enrolled') return badRequest(c, '该学员尚未报名实战营')
  return success(c, data)
})

/** 讲师：查看某学员某一天作品 */
app.get('/instructor/students/:userId/days/:day', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要实战营讲师权限')
  const userId = Number(c.req.param('userId'))
  const day = Number(c.req.param('day'))
  if (!Number.isFinite(userId) || userId < 1) return badRequest(c, '无效学员')
  if (!Number.isFinite(day) || day < 1) return badRequest(c, '无效课程日')
  const data = getInstructorStudentDay(userId, day)
  if ((data as any).error === 'not_found') return notFound(c, '课程日不存在')
  return success(c, data)
})

/** 讲师：点评作业（相符 / 不符 + 批注，仅提示不改提交状态） */
app.post('/instructor/students/:userId/days/:day/tasks/:taskKey/review', async (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要实战营讲师权限')
  const reviewer = getAuthUser(c)
  const userId = Number(c.req.param('userId'))
  const day = Number(c.req.param('day'))
  const taskKey = String(c.req.param('taskKey') || '').trim()
  if (!Number.isFinite(userId) || userId < 1) return badRequest(c, '无效学员')
  if (!Number.isFinite(day) || day < 1 || !taskKey) return badRequest(c, '参数无效')
  const body = await c.req.json().catch(() => ({}))
  try {
    const submission = reviewCourseTask({
      studentUserId: userId,
      reviewerId: reviewer.id,
      day,
      taskKey,
      match: String(body.match || body.review_match || ''),
      note: body.note != null ? String(body.note) : (body.review_note != null ? String(body.review_note) : undefined),
    })
    return success(c, {
      submission,
      day: getInstructorStudentDay(userId, day),
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '点评失败')
  }
})

/** 讲师：查看某学员近期生成视频 */
app.get('/instructor/students/:userId/videos', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要实战营讲师权限')
  const userId = Number(c.req.param('userId'))
  if (!Number.isFinite(userId) || userId < 1) return badRequest(c, '无效学员')
  const limit = Number(c.req.query('limit') || 40)
  const items = listInstructorStudentVideos(userId, limit)
  return success(c, { user_id: userId, items, count: items.length })
})

/** 管理员：给指定用户名报名（例：18937726125） */
app.post('/admin/enroll', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const username = String(body.username || body.phone || '').trim()
  if (!username) return badRequest(c, '请提供 username')
  const target = findUserByUsernameOrPhone(username)
  if (!target) return notFound(c, `用户不存在：${username}`)
  const enrollment = enrollUser({
    userId: target.id,
    startDate: body.start_date ? String(body.start_date).slice(0, 10) : undefined,
    note: body.note != null ? String(body.note) : `admin-enroll:${username}`,
  })
  return success(c, {
    user: { id: target.id, username: target.username, display_name: target.displayName },
    enrollment,
    overview: getCourseOverview(target.id),
  })
})

/** 后台：训练营团队按日用量（生图/生视频/积分消耗/余额） */
app.get('/admin/camp-stats', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const date = String(c.req.query('date') || '').trim()
  return success(c, getCampTeamDayStats(date || undefined))
})

app.get('/admin/camp-stats/range', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const from = String(c.req.query('from') || '').trim()
  const to = String(c.req.query('to') || '').trim()
  const days = Number(c.req.query('days') || 14)
  return success(c, getCampTeamRangeStats(from || undefined, to || undefined, Number.isFinite(days) ? days : 14))
})

app.get('/admin/user/:username', requireAdmin, (c) => {
  const username = String(c.req.param('username') || '').trim()
  const target = findUserByUsernameOrPhone(username)
  if (!target) return notFound(c, `用户不存在：${username}`)
  return success(c, {
    user: { id: target.id, username: target.username, display_name: target.displayName },
    overview: getCourseOverview(target.id),
  })
})

export default app
