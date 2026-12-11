import { Hono } from 'hono'
import { requireAdmin, requireAuth, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { success, badRequest, notFound, forbidden } from '../utils/response.js'
import {
  COURSE_TRACKS,
  enrollUser,
  enrollmentStartDate,
  ensureDemoCourseEnrollment,
  findUserByUsernameOrPhone,
  getCourseDayDetail,
  addCoursePauseRange,
  cancelCoursePauseRange,
  getCourseHomeworkDurationSettings,
  getCourseOverview,
  getCoursePausePublicStatus,
  getCoursePauseSettings,
  getEnrollment,
  getInstructorStudentDay,
  getInstructorStudentOverview,
  isCourseInstructor,
  isCourseTrackId,
  listAdminCourseEnrollments,
  listCourseLeaderboard,
  listEligibleImages,
  listEligibleToolJobs,
  listEligibleVideos,
  homeworkMinVideoSec,
  listInstructorStudentVideos,
  listInstructorStudents,
  listUserVideosForCourseDay,
  COURSE_TEAM_NAME,
  COURSE_CHECK_ETA_MINUTES,
  userOnCourseTeam,
  reviewCourseTask,
  saveCoursePortfolioUpload,
  setCourseHomeworkDurationSettings,
  setEnrollmentTrack,
  submitCourseTask,
  userCanAccessComicCourse,
  addCourseCompletedBlockPhone,
  getCourseCompletedBlockSettings,
  setCourseCompletedBlockSettings,
  upsertCourseStudentOverride,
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
  const overview = getCourseOverview(user.id, {
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
  })
  if ((overview as any)?.error === 'not_enrolled') {
    return badRequest(c, (overview as any).message || '未报名实战营')
  }
  return success(c, overview)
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
  if (data.error === 'not_enrolled') return badRequest(c, data.message || '未报名实战营')
  if (data.error === 'not_found') return notFound(c, '课程日不存在')
  if (data.error === 'completed') {
    return success(c, {
      locked: true,
      completed: true,
      message: '已完成',
      ...data,
    })
  }
  return success(c, { locked: false, ...data })
})

app.post('/enroll', async (c) => {
  const user = getAuthUser(c)
  if (!userOnCourseTeam(user.id) && user.role !== 'admin') {
    return badRequest(c, '请先加入实战营团队后再报名')
  }
  const body = await c.req.json().catch(() => ({}))
  const enrollment = enrollUser({
    userId: user.id,
    startDate: body.start_date ? String(body.start_date).slice(0, 10) : undefined,
    note: body.note != null ? String(body.note) : undefined,
  })
  return success(c, { enrollment, overview: getCourseOverview(user.id) })
})

app.post('/days/:day/tasks/:taskKey/upload', async (c) => {
  const user = getAuthUser(c)
  const day = Number(c.req.param('day'))
  const taskKey = String(c.req.param('taskKey') || '').trim()
  if (!Number.isFinite(day) || !taskKey) return badRequest(c, '参数无效')
  try {
    const detail = getCourseDayDetail(user.id, day)
    if ((detail as any)?.error === 'not_found') return notFound(c, '课程日不存在或当前班次未开放')
    const task = ((detail as any)?.day?.tasks || []).find((t: any) => t?.key === taskKey)
    if (!task) return badRequest(c, '任务不存在')
    if (!task.portfolio_upload) return badRequest(c, '该任务不支持上传剪辑成片')
    if (task.can_submit === false) return badRequest(c, '当前不可交作业')
    const body = await c.req.parseBody()
    const file = body['file']
    if (!file || !(file instanceof File)) return badRequest(c, '请选择要上传的剪辑成片')
    const saved = await saveCoursePortfolioUpload(user.id, file)
    return success(c, saved)
  } catch (err: any) {
    return badRequest(c, err?.message || '上传失败')
  }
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
  const uploadedPaths = Array.isArray(body.uploaded_paths)
    ? body.uploaded_paths.map((x: any) => String(x || '').trim()).filter(Boolean)
    : []
  const uploadedNames = Array.isArray(body.uploaded_names)
    ? body.uploaded_names.map((x: any) => String(x || '').trim())
    : []
  try {
    const submission = submitCourseTask({
      userId: user.id,
      day,
      taskKey,
      resourceIds: ids,
      uploadedPaths,
      uploadedNames,
      note: body.note != null ? String(body.note) : undefined,
    })
    const st = String(submission?.status || '')
    return success(c, {
      submission: {
        ...submission,
        check_status: st === 'checking' || st === 'passed' || st === 'needs_revision' ? st : null,
        check_eta_minutes: st === 'checking' ? COURSE_CHECK_ETA_MINUTES : null,
        check_message: st === 'checking'
          ? `作业检查中，预计约 ${COURSE_CHECK_ETA_MINUTES} 分钟`
          : null,
      },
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
  const except = {
    day: Number(c.req.query('except_day') || 0) || undefined,
    taskKey: String(c.req.query('except_task') || '').trim() || undefined,
  }
  const minDuration = minDurationRaw != null && minDurationRaw !== ''
    ? Number(minDurationRaw)
    : undefined
  return success(c, {
    items: listEligibleVideos(user.id, limit, minDuration, except),
    min_duration: Number.isFinite(minDuration as number) && Number(minDuration) > 0
      ? Number(minDuration)
      : homeworkMinVideoSec(except.day || 0),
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
  const pack = listUserVideosForCourseDay(user.id, enrollmentStartDate(enrollment), day)
  return success(c, { locked: false, day, ...pack })
})

app.get('/eligible/tools/:type', (c) => {
  const user = getAuthUser(c)
  const type = String(c.req.param('type') || '')
  if (type !== 'subtitle_erase' && type !== 'tts' && type !== 'music') {
    return badRequest(c, 'type 须为 subtitle_erase / tts / music')
  }
  const except = {
    day: Number(c.req.query('except_day') || 0) || undefined,
    taskKey: String(c.req.query('except_task') || '').trim() || undefined,
  }
  return success(c, { items: listEligibleToolJobs(user.id, type, 30, except) })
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
  const trackRaw = body.track != null ? String(body.track) : 'month1'
  if (!isCourseTrackId(trackRaw)) return badRequest(c, '班次无效，可选 month1 / month2 / month3')
  const enrollment = enrollUser({
    userId: target.id,
    startDate: body.start_date ? String(body.start_date).slice(0, 10) : undefined,
    note: body.note != null ? String(body.note) : `admin-enroll:${username}`,
    track: trackRaw,
  })
  return success(c, {
    user: { id: target.id, username: target.username, display_name: target.displayName },
    enrollment,
    overview: getCourseOverview(target.id),
  })
})

/** 后台：已完成课不可再进（按手机号） */
app.get('/admin/block-completed-days', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  return success(c, { settings: getCourseCompletedBlockSettings() })
})

app.put('/admin/block-completed-days', async (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const body = await c.req.json().catch(() => ({}))
  const settings = setCourseCompletedBlockSettings({
    phones: Array.isArray(body.phones) ? body.phones : undefined,
  })
  return success(c, { settings })
})

app.post('/admin/block-completed-days/phones', async (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const body = await c.req.json().catch(() => ({}))
  const phone = String(body.phone || body.username || '').trim()
  if (!phone) return badRequest(c, '请填写手机号')
  try {
    const settings = addCourseCompletedBlockPhone(phone)
    return success(c, { settings })
  } catch (err: any) {
    return badRequest(c, err?.message || '添加失败')
  }
})

app.put('/admin/block-completed-days/override', async (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const body = await c.req.json().catch(() => ({}))
  const phone = String(body.phone || body.username || '').trim()
  if (!phone) return badRequest(c, '请填写手机号')
  try {
    const settings = upsertCourseStudentOverride(phone, {
      block_completed: body.block_completed,
      waive_days: body.waive_days ?? body.waiveDays,
      default_day: body.default_day ?? body.defaultDay,
    })
    return success(c, { settings })
  } catch (err: any) {
    return badRequest(c, err?.message || '更新失败')
  }
})

/** 后台：交作业最短时长设置 */
app.get('/admin/homework-duration', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  return success(c, { settings: getCourseHomeworkDurationSettings() })
})

app.put('/admin/homework-duration', async (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const body = await c.req.json().catch(() => ({}))
  const settings = setCourseHomeworkDurationSettings({
    early_through_day: body.early_through_day ?? body.earlyThroughDay,
    early_min_sec: body.early_min_sec ?? body.earlyMinSec,
    later_min_sec: body.later_min_sec ?? body.laterMinSec,
  })
  return success(c, { settings })
})

/** 后台：开课日历暂停（周末休息等；管理员 / 实战营管理员） */
app.get('/admin/schedule-pause', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  return success(c, {
    settings: getCoursePauseSettings(),
    status: getCoursePausePublicStatus(),
  })
})

app.post('/admin/schedule-pause', async (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({}))
  const days = Number(body.days)
  if (!Number.isFinite(days) || days < 1) return badRequest(c, '请填写暂停天数（1–30）')
  try {
    const result = addCoursePauseRange({
      days,
      from: body.from != null ? String(body.from).slice(0, 10) : undefined,
      note: body.note != null ? String(body.note) : undefined,
      createdBy: user.id,
      createdByName: user.displayName || user.username,
    })
    return success(c, {
      ...result,
      status: getCoursePausePublicStatus(),
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '设置暂停失败')
  }
})

app.post('/admin/schedule-pause/:id/cancel', async (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const id = String(c.req.param('id') || '').trim()
  if (!id) return badRequest(c, '缺少暂停记录 id')
  const body = await c.req.json().catch(() => ({}))
  const mode = String(body.mode || 'cancel') === 'end_now' ? 'end_now' : 'cancel'
  try {
    const settings = cancelCoursePauseRange(id, mode)
    return success(c, {
      settings,
      status: getCoursePausePublicStatus(),
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '取消暂停失败')
  }
})

/** 后台：三档班次定义 + 学员分配列表 */
app.get('/admin/tracks', (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  return success(c, listAdminCourseEnrollments())
})

/** 后台：把现有学员全部设为 1 个月班（须写在 :userId 之前） */
app.post('/admin/tracks/assign-all-month1', async (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const list = listAdminCourseEnrollments()
  let changed = 0
  for (const row of list.items) {
    const before = String((row as any).track || '')
    setEnrollmentTrack(row.user_id, 'month1')
    if (before !== 'month1') changed += 1
  }
  return success(c, {
    changed,
    total: list.items.length,
    ...listAdminCourseEnrollments(),
  })
})

/** 后台：设置学员班次（month1/month2/month3） */
app.post('/admin/tracks/:userId', async (c) => {
  if (!requireInstructor(c)) return forbidden(c, '需要管理员或实战营讲师权限')
  const userId = Number(c.req.param('userId'))
  if (!Number.isFinite(userId) || userId < 1) return badRequest(c, '无效学员')
  const body = await c.req.json().catch(() => ({}))
  const track = String(body.track || '').trim()
  if (!isCourseTrackId(track)) return badRequest(c, '班次无效，可选 month1 / month2 / month3')
  try {
    const enrollment = setEnrollmentTrack(userId, track)
    return success(c, {
      enrollment,
      tracks: COURSE_TRACKS,
      overview: getCourseOverview(userId),
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '设置班次失败')
  }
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
