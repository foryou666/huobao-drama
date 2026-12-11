import { Hono } from 'hono'
import { requireAuth, getAuthUser, type AuthUser, type AuthVariables } from '../middleware/auth.js'
import { success, badRequest, forbidden, notFound } from '../utils/response.js'
import {
  ensureOpcTeam,
  getOpcTeamId,
  getReviewAccessTeamIds,
  isOpcReviewUser,
  canEnterReview,
  listTeamMembers,
} from '../services/teams.js'
import { listUserAccessibleDramaIds } from '../services/drama-shares.js'
import { loadDramaById } from '../services/team-access.js'
import {
  createCommentTag,
  createReviewComment,
  createReviewPackage,
  createReviewShare,
  createReviewSubmission,
  createStatusDef,
  deleteCommentTag,
  deleteStatusDef,
  ensureDramaStatusDefs,
  exportSubmissionComments,
  getEpisodeReviewBundle,
  getReviewDramaSettings,
  getReviewDramaSummary,
  getReviewPackage,
  getReviewResourceDramaId,
  listActivityLogs,
  listCommentTags,
  listDeletedSubmissionsForDrama,
  listEpisodesForReviewDrama,
  listPendingReviewBoard,
  listReviewComments,
  listReviewDramas,
  listReviewNotifications,
  listReviewPackages,
  listReviewSharesForDrama,
  markReviewNotificationsRead,
  purgeReviewSubmission,
  restoreReviewSubmission,
  revokeReviewShare,
  setReviewCommentResolved,
  setReviewProjectStar,
  softDeleteReviewComment,
  softDeleteReviewPackage,
  softDeleteReviewSubmission,
  updateReviewDramaSettings,
  updateReviewSubmissionMeta,
  updateReviewSubmissionStatus,
  type ReviewSubmissionStatus,
} from '../services/episode-review.js'
import {
  createFlowTemplate,
  decideFlowTask,
  deleteFlowTemplate,
  ensureDefaultFlowTemplate,
  getFlowInstance,
  getReviewAcl,
  getReviewReports,
  listFlowTemplates,
  listMyFlowTasks,
  listReviewDramaMembers,
  listSubmissionFlows,
  removeReviewDramaMember,
  startSubmissionFlow,
  upsertReviewDramaMember,
} from '../services/review-workflow.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', requireAuth)

/**
 * 频道准入：默认所有登录用户均可进入在线审片。
 * 项目级可见性仍由 visibleDramaIdsFor / assertDramaVisibleOr404 把守。
 */
function assertOpc(c: Parameters<typeof getAuthUser>[0]) {
  const user = getAuthUser(c)
  if (!canEnterReview(user.id, user.role)) {
    return { ok: false as const, response: forbidden(c, '当前账号暂不能使用在线审片') }
  }
  return { ok: true as const, user }
}

/**
 * 当前用户在「在线审片」可见的项目 id 集。
 * 与本站项目权限保持一致：普通用户 = 其所属团队项目 + 分享给其团队的项目；
 * 平台 admin 保留「查看全部项目」的权限（返回 null 表示不限制）。
 */
function visibleDramaIdsFor(user: AuthUser): Set<number> | null {
  if (user.role === 'admin') return null
  return listUserAccessibleDramaIds(user)
}

/** 单项目访问校验：无权访问返回 forbidden */
function assertDramaVisible(
  c: Parameters<typeof getAuthUser>[0],
  user: AuthUser,
  dramaId: number,
): Response | null {
  const visible = visibleDramaIdsFor(user)
  if (!visible) return null
  if (visible.has(dramaId)) return null
  return forbidden(c, '无权访问该项目')
}

/** 单项目访问校验：项目不存在返回 notFound，无权访问返回 forbidden */
function assertDramaVisibleOr404(
  c: Parameters<typeof getAuthUser>[0],
  user: AuthUser,
  dramaId: number,
): Response | null {
  const drama = loadDramaById(dramaId)
  if (!drama || drama.deletedAt) return notFound(c, '项目不存在')
  return assertDramaVisible(c, user, dramaId)
}

/**
 * 按审片子资源 id 反查所属项目并校验可见性。
 * 子资源归属项目由服务层给出；查不到归属时不做限制（交给后续逻辑处理）。
 */
function assertResourceDramaVisible(
  c: Parameters<typeof getAuthUser>[0],
  user: AuthUser,
  kind: 'submission' | 'comment' | 'comment_tag' | 'package' | 'share' | 'flow_template' | 'flow_instance' | 'flow_task',
  resourceId: number,
): Response | null {
  const dramaId = getReviewResourceDramaId(kind, resourceId)
  if (!dramaId) return null
  return assertDramaVisible(c, user, dramaId)
}

// GET /review/access
app.get('/access', (c) => {
  const user = getAuthUser(c)
  ensureOpcTeam()
  const teamId = getOpcTeamId()
  const allowed = canEnterReview(user.id, user.role)
  const accessTeamIds = getReviewAccessTeamIds()
  const accessTeamMemberCount = accessTeamIds
    .reduce((n, id) => n + listTeamMembers(id).length, 0)
  return success(c, {
    can_use_review: allowed,
    opc_team_id: teamId,
    opc_team_name: 'OPC',
    review_team_ids: accessTeamIds,
    review_team_member_count: accessTeamMemberCount,
    // OPC 名册只对审片团队成员与平台管理员可见，其余用户不返回成员清单
    members: isOpcReviewUser(user.id, user.role) && teamId ? listTeamMembers(teamId) : [],
    capabilities: {
      custom_status: true,
      color_mark: true,
      comment_reply: true,
      comment_tags: true,
      comment_visibility: true,
      share_password: true,
      share_watermark: true,
      version_compare: true,
      opinion_export: true,
      packages: true,
      notifications: true,
      activity_log: true,
      brand: true,
      workflow: true,
      role_acl: true,
      reports: true,
      remote_monitor: false,
      pr_plugin: false,
    },
  })
})

// GET /review/todo
app.get('/todo', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const status = c.req.query('status') || 'pending'
  const items = listMyFlowTasks(gate.user.id, {
    status: status === 'all' ? undefined : status,
    limit: Number(c.req.query('limit') || 80),
  })
  return success(c, {
    items,
    total: items.length,
    pending: listMyFlowTasks(gate.user.id, { status: 'pending', limit: 200 }).length,
  })
})

// GET /review/reports
app.get('/reports', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaIdRaw = c.req.query('drama_id')
  const dramaId = dramaIdRaw ? Number(dramaIdRaw) : null
  const target = Number.isFinite(dramaId as number) && (dramaId as number) > 0 ? dramaId : null
  if (target != null) {
    const denied = assertDramaVisibleOr404(c, gate.user, target)
    if (denied) return denied
  }
  return success(c, getReviewReports(target, visibleDramaIdsFor(gate.user)))
})

// POST /review/todo/:id/decide
app.post('/todo/:id/decide', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => ({}))
  const decision = String(body.decision || '').trim()
  if (decision !== 'approved' && decision !== 'rejected') return badRequest(c, 'decision 须为 approved 或 rejected')
  const denied = assertResourceDramaVisible(c, gate.user, 'flow_task', id)
  if (denied) return denied
  try {
    const instance = decideFlowTask({
      taskId: id,
      userId: gate.user.id,
      userName: gate.user.displayName || gate.user.username,
      decision,
      note: body.note != null ? String(body.note) : null,
    })
    return success(c, { instance })
  } catch (err: any) {
    return badRequest(c, err?.message || '处理失败')
  }
})

// GET /review/dramas
app.get('/dramas', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const items = listReviewDramas(gate.user.id, visibleDramaIdsFor(gate.user))
  return success(c, {
    items,
    summary: {
      total: items.length,
      internal: items.length,
      external: 0,
      starred: items.filter(i => i.starred).length,
      pending: items.reduce((n, i) => n + (i.pending_count || 0), 0),
    },
  })
})

// GET /review/pending
app.get('/pending', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const limit = Number(c.req.query('limit') || 80)
  const items = listPendingReviewBoard(limit, visibleDramaIdsFor(gate.user))
  return success(c, { items, total: items.length })
})

// GET /review/notifications
app.get('/notifications', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const limit = Number(c.req.query('limit') || 50)
  const items = listReviewNotifications(gate.user.id, limit)
  return success(c, {
    items,
    unread: items.filter(i => !i.read_at).length,
  })
})

// POST /review/notifications/read
app.post('/notifications/read', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const body = await c.req.json().catch(() => ({}))
  const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter((n: number) => n > 0) : null
  return success(c, markReviewNotificationsRead(gate.user.id, ids))
})

// PUT /review/dramas/:dramaId/star
app.put('/dramas/:dramaId/star', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const body = await c.req.json().catch(() => ({}))
  const starred = !(body.starred === false || body.starred === 0 || body.starred === '0')
  if (!Number.isFinite(dramaId) || dramaId <= 0) return badRequest(c, '无效项目')
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  return success(c, setReviewProjectStar(gate.user.id, dramaId, starred))
})

// GET /review/dramas/:dramaId
app.get('/dramas/:dramaId', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  if (!Number.isFinite(dramaId) || dramaId <= 0) return badRequest(c, '无效项目')
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const drama = getReviewDramaSummary(dramaId, gate.user.id)
  if (!drama) return notFound(c, '项目不存在')
  return success(c, {
    drama,
    items: listEpisodesForReviewDrama(dramaId),
    packages: listReviewPackages(dramaId),
    settings: getReviewDramaSettings(dramaId),
    statuses: ensureDramaStatusDefs(dramaId),
    comment_tags: listCommentTags(dramaId),
    activity: listActivityLogs(dramaId, 40),
    members: listReviewDramaMembers(dramaId),
    flows: ensureDefaultFlowTemplate(dramaId, gate.user.id),
    acl: getReviewAcl(dramaId, gate.user.id, gate.user.role),
    report: getReviewReports(dramaId, visibleDramaIdsFor(gate.user)),
  })
})

// PUT /review/dramas/:dramaId/settings
app.put('/dramas/:dramaId/settings', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  if (!Number.isFinite(dramaId) || dramaId <= 0) return badRequest(c, '无效项目')
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const drama = getReviewDramaSummary(dramaId, gate.user.id)
  if (!drama) return notFound(c, '项目不存在')
  const body = await c.req.json().catch(() => ({}))
  return success(c, {
    settings: updateReviewDramaSettings(dramaId, {
      color_mark: body.color_mark !== undefined ? (body.color_mark == null ? null : String(body.color_mark)) : undefined,
      brand_name: body.brand_name !== undefined ? (body.brand_name == null ? null : String(body.brand_name)) : undefined,
      brand_logo: body.brand_logo !== undefined ? (body.brand_logo == null ? null : String(body.brand_logo)) : undefined,
    }),
  })
})

// POST /review/dramas/:dramaId/statuses
app.post('/dramas/:dramaId/statuses', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    return success(c, {
      items: createStatusDef(dramaId, {
        key: body.key != null ? String(body.key) : undefined,
        label: String(body.label || ''),
        color: body.color != null ? String(body.color) : null,
      }),
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '创建状态失败')
  }
})

// DELETE /review/dramas/:dramaId/statuses/:key
app.delete('/dramas/:dramaId/statuses/:key', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const key = c.req.param('key')
  try {
    return success(c, { items: deleteStatusDef(dramaId, key) })
  } catch (err: any) {
    return badRequest(c, err?.message || '删除失败')
  }
})

// POST /review/dramas/:dramaId/tags
app.post('/dramas/:dramaId/tags', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    const item = createCommentTag(dramaId, String(body.name || ''), body.color != null ? String(body.color) : null)
    return success(c, { item, items: listCommentTags(dramaId) })
  } catch (err: any) {
    return badRequest(c, err?.message || '创建标签失败')
  }
})

// DELETE /review/tags/:id
app.delete('/tags/:id', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'comment_tag', id)
  if (denied) return denied
  try {
    return success(c, deleteCommentTag(id))
  } catch (err: any) {
    return badRequest(c, err?.message || '删除失败')
  }
})

// POST /review/dramas/:dramaId/packages
app.post('/dramas/:dramaId/packages', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    const item = createReviewPackage({
      dramaId,
      title: String(body.title || ''),
      note: body.note != null ? String(body.note) : null,
      submissionIds: Array.isArray(body.submission_ids) ? body.submission_ids : [],
      createdBy: gate.user.id,
      createdByName: gate.user.displayName || gate.user.username,
    })
    return success(c, { item })
  } catch (err: any) {
    return badRequest(c, err?.message || '创建审片包失败')
  }
})

// GET /review/packages/:id
app.get('/packages/:id', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'package', id)
  if (denied) return denied
  const item = getReviewPackage(id)
  if (!item) return notFound(c, '审片包不存在')
  return success(c, { item })
})

// DELETE /review/packages/:id
app.delete('/packages/:id', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'package', id)
  if (denied) return denied
  try {
    return success(c, softDeleteReviewPackage(id))
  } catch (err: any) {
    return badRequest(c, err?.message || '删除失败')
  }
})

// GET /review/dramas/:dramaId/episodes
app.get('/dramas/:dramaId/episodes', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  if (!Number.isFinite(dramaId) || dramaId <= 0) return badRequest(c, '无效项目')
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const drama = getReviewDramaSummary(dramaId, gate.user.id)
  if (!drama) return notFound(c, '项目不存在')
  return success(c, {
    drama,
    items: listEpisodesForReviewDrama(dramaId),
  })
})

// GET /review/dramas/:dramaId/episodes/:episodeId
app.get('/dramas/:dramaId/episodes/:episodeId', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const episodeId = Number(c.req.param('episodeId'))
  if (!Number.isFinite(dramaId) || dramaId <= 0) return badRequest(c, '无效项目')
  if (!Number.isFinite(episodeId) || episodeId <= 0) return badRequest(c, '无效分集')
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  try {
    return success(c, getEpisodeReviewBundle(dramaId, episodeId))
  } catch (err: any) {
    return badRequest(c, err?.message || '加载失败')
  }
})

// POST /review/dramas/:dramaId/episodes/:episodeId/submissions
app.post('/dramas/:dramaId/episodes/:episodeId/submissions', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const episodeId = Number(c.req.param('episodeId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  const videoPath = String(body.video_path || body.path || '').trim()
  const videoUrl = body.video_url != null ? String(body.video_url) : null
  const thumbnailUrl = body.thumbnail_url != null ? String(body.thumbnail_url) : null
  const title = body.title != null ? String(body.title) : null
  const durationSec = body.duration_sec != null ? Number(body.duration_sec) : null
  try {
    const item = createReviewSubmission({
      dramaId,
      episodeId,
      videoPath,
      videoUrl,
      thumbnailUrl,
      durationSec,
      title,
      uploadedBy: gate.user.id,
      uploadedByName: gate.user.displayName || gate.user.username,
    })
    return success(c, { item })
  } catch (err: any) {
    return badRequest(c, err?.message || '上传登记失败')
  }
})

// DELETE /review/submissions/:id
app.delete('/submissions/:id', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  try {
    return success(c, softDeleteReviewSubmission(id))
  } catch (err: any) {
    return badRequest(c, err?.message || '删除失败')
  }
})

// POST /review/submissions/:id/restore
app.post('/submissions/:id/restore', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  try {
    return success(c, { item: restoreReviewSubmission(id) })
  } catch (err: any) {
    return badRequest(c, err?.message || '恢复失败')
  }
})

// DELETE /review/submissions/:id/purge
app.delete('/submissions/:id/purge', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  try {
    return success(c, purgeReviewSubmission(id))
  } catch (err: any) {
    return badRequest(c, err?.message || '彻底删除失败')
  }
})

// GET /review/dramas/:dramaId/trash
app.get('/dramas/:dramaId/trash', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  if (!Number.isFinite(dramaId) || dramaId <= 0) return badRequest(c, '无效项目')
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const drama = getReviewDramaSummary(dramaId, gate.user.id)
  if (!drama) return notFound(c, '项目不存在')
  return success(c, { items: listDeletedSubmissionsForDrama(dramaId) })
})

// PUT /review/submissions/:id/status
app.put('/submissions/:id/status', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  const status = String(body.status || '').trim() as ReviewSubmissionStatus
  try {
    const item = updateReviewSubmissionStatus(id, status, {
      note: body.note != null ? String(body.note) : null,
      colorMark: body.color_mark !== undefined ? (body.color_mark == null ? null : String(body.color_mark)) : undefined,
      reviewerId: gate.user.id,
      reviewerName: gate.user.displayName || gate.user.username,
    })
    return success(c, { item })
  } catch (err: any) {
    return badRequest(c, err?.message || '状态更新失败')
  }
})

// PUT /review/submissions/:id/meta
app.put('/submissions/:id/meta', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    const item = updateReviewSubmissionMeta(id, {
      title: body.title !== undefined ? (body.title == null ? null : String(body.title)) : undefined,
      colorMark: body.color_mark !== undefined ? (body.color_mark == null ? null : String(body.color_mark)) : undefined,
    })
    return success(c, { item })
  } catch (err: any) {
    return badRequest(c, err?.message || '更新失败')
  }
})

// GET /review/submissions/:id/export
app.get('/submissions/:id/export', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  const format = String(c.req.query('format') || 'csv').toLowerCase() as 'csv' | 'json' | 'html'
  try {
    const file = exportSubmissionComments(id, ['csv', 'json', 'html'].includes(format) ? format : 'csv')
    return new Response(file.body, {
      status: 200,
      headers: {
        'Content-Type': file.contentType,
        'Content-Disposition': `attachment; filename="${file.filename}"`,
      },
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '导出失败')
  }
})

// GET /review/submissions/:id/comments
app.get('/submissions/:id/comments', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, '无效版本')
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  return success(c, { items: listReviewComments(id) })
})

// POST /review/submissions/:id/comments
app.post('/submissions/:id/comments', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    const item = createReviewComment({
      submissionId: id,
      timeSec: Number(body.time_sec),
      body: String(body.body || ''),
      drawingJson: body.drawing_json != null ? String(body.drawing_json) : null,
      parentId: body.parent_id != null ? Number(body.parent_id) : null,
      visibility: body.visibility != null ? String(body.visibility) : 'internal',
      tags: Array.isArray(body.tags) ? body.tags.map(String) : null,
      authorId: gate.user.id,
      authorName: gate.user.displayName || gate.user.username,
    })
    return success(c, { item })
  } catch (err: any) {
    return badRequest(c, err?.message || '批注失败')
  }
})

// PUT /review/comments/:id/resolved
app.put('/comments/:id/resolved', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'comment', id)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  const resolved = !(body.resolved === false || body.resolved === 0 || body.resolved === '0')
  try {
    const item = setReviewCommentResolved(id, resolved)
    return success(c, { item })
  } catch (err: any) {
    return badRequest(c, err?.message || '更新失败')
  }
})

// DELETE /review/comments/:id
app.delete('/comments/:id', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'comment', id)
  if (denied) return denied
  try {
    return success(c, softDeleteReviewComment(id))
  } catch (err: any) {
    return badRequest(c, err?.message || '删除失败')
  }
})

// GET /review/dramas/:dramaId/shares
app.get('/dramas/:dramaId/shares', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  if (!Number.isFinite(dramaId) || dramaId <= 0) return badRequest(c, '无效项目')
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const drama = getReviewDramaSummary(dramaId, gate.user.id)
  if (!drama) return notFound(c, '项目不存在')
  return success(c, { items: listReviewSharesForDrama(dramaId) })
})

// POST /review/submissions/:id/shares
app.post('/submissions/:id/shares', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    const item = createReviewShare({
      submissionId: id,
      permission: body.permission != null ? String(body.permission) : 'comment',
      expiresDays: body.expires_days != null ? Number(body.expires_days) : null,
      title: body.title != null ? String(body.title) : null,
      password: body.password != null ? String(body.password) : null,
      allowDownload: body.allow_download == null ? true : !(body.allow_download === false || body.allow_download === 0 || body.allow_download === '0'),
      enableWatermark: !!(body.enable_watermark === true || body.enable_watermark === 1 || body.enable_watermark === '1'),
      watermarkText: body.watermark_text != null ? String(body.watermark_text) : null,
      enableAutoplay: !!(body.enable_autoplay === true || body.enable_autoplay === 1 || body.enable_autoplay === '1'),
      maxViewCount: body.max_view_count != null ? Number(body.max_view_count) : null,
      createdBy: gate.user.id,
      createdByName: gate.user.displayName || gate.user.username,
    })
    return success(c, { item })
  } catch (err: any) {
    return badRequest(c, err?.message || '创建分享失败')
  }
})

// DELETE /review/shares/:id
app.delete('/shares/:id', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'share', id)
  if (denied) return denied
  try {
    return success(c, { item: revokeReviewShare(id) })
  } catch (err: any) {
    return badRequest(c, err?.message || '撤销失败')
  }
})

// GET /review/dramas/:dramaId/members
app.get('/dramas/:dramaId/members', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  return success(c, {
    items: listReviewDramaMembers(dramaId),
    acl: getReviewAcl(dramaId, gate.user.id, gate.user.role),
    opc_members: (() => {
      const teamId = getOpcTeamId()
      return teamId ? listTeamMembers(teamId) : []
    })(),
  })
})

// PUT /review/dramas/:dramaId/members
app.put('/dramas/:dramaId/members', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const acl = getReviewAcl(dramaId, gate.user.id, gate.user.role)
  if (!acl.can_manage_flow && acl.role !== 'admin' && gate.user.role !== 'admin') {
    return forbidden(c, '无权限管理成员')
  }
  const body = await c.req.json().catch(() => ({}))
  try {
    const item = upsertReviewDramaMember({
      dramaId,
      userId: Number(body.user_id),
      role: body.role != null ? String(body.role) : 'reviewer',
      canUpload: body.can_upload != null ? !!(body.can_upload === true || body.can_upload === 1) : undefined,
      canDownload: body.can_download != null ? !!(body.can_download === true || body.can_download === 1) : undefined,
      canShare: body.can_share != null ? !!(body.can_share === true || body.can_share === 1) : undefined,
      canDelete: body.can_delete != null ? !!(body.can_delete === true || body.can_delete === 1) : undefined,
      canManageFlow: body.can_manage_flow != null ? !!(body.can_manage_flow === true || body.can_manage_flow === 1) : undefined,
    })
    return success(c, { item, items: listReviewDramaMembers(dramaId) })
  } catch (err: any) {
    return badRequest(c, err?.message || '保存失败')
  }
})

// DELETE /review/dramas/:dramaId/members/:userId
app.delete('/dramas/:dramaId/members/:userId', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const userId = Number(c.req.param('userId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const acl = getReviewAcl(dramaId, gate.user.id, gate.user.role)
  if (!acl.can_manage_flow && acl.role !== 'admin' && gate.user.role !== 'admin') {
    return forbidden(c, '无权限管理成员')
  }
  return success(c, removeReviewDramaMember(dramaId, userId))
})

// GET /review/dramas/:dramaId/flows
app.get('/dramas/:dramaId/flows', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  return success(c, { items: ensureDefaultFlowTemplate(dramaId, gate.user.id) })
})

// POST /review/dramas/:dramaId/flows
app.post('/dramas/:dramaId/flows', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const dramaId = Number(c.req.param('dramaId'))
  const denied = assertDramaVisibleOr404(c, gate.user, dramaId)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    const item = createFlowTemplate({
      dramaId,
      name: String(body.name || ''),
      isDefault: !!(body.is_default === true || body.is_default === 1),
      createdBy: gate.user.id,
      nodes: Array.isArray(body.nodes) ? body.nodes.map((n: any) => ({
        name: String(n.name || ''),
        signMode: n.sign_mode || n.signMode || 'or',
        targetStatus: n.target_status || n.targetStatus || null,
      })) : undefined,
    })
    return success(c, { item, items: listFlowTemplates(dramaId) })
  } catch (err: any) {
    return badRequest(c, err?.message || '创建失败')
  }
})

// DELETE /review/flows/:id
app.delete('/flows/:id', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'flow_template', id)
  if (denied) return denied
  try {
    return success(c, deleteFlowTemplate(id))
  } catch (err: any) {
    return badRequest(c, err?.message || '删除失败')
  }
})

// POST /review/submissions/:id/flow/start
app.post('/submissions/:id/flow/start', async (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    const instance = startSubmissionFlow({
      submissionId: id,
      templateId: body.template_id != null ? Number(body.template_id) : null,
      assigneeIds: Array.isArray(body.assignee_ids) ? body.assignee_ids.map(Number) : [],
      createdBy: gate.user.id,
      createdByName: gate.user.displayName || gate.user.username,
    })
    return success(c, { instance })
  } catch (err: any) {
    return badRequest(c, err?.message || '发起流程失败')
  }
})

// GET /review/submissions/:id/flows
app.get('/submissions/:id/flows', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'submission', id)
  if (denied) return denied
  return success(c, { items: listSubmissionFlows(id) })
})

// GET /review/flow-instances/:id
app.get('/flow-instances/:id', (c) => {
  const gate = assertOpc(c)
  if (!gate.ok) return gate.response
  const id = Number(c.req.param('id'))
  const denied = assertResourceDramaVisible(c, gate.user, 'flow_instance', id)
  if (denied) return denied
  const item = getFlowInstance(id)
  if (!item) return notFound(c, '流程实例不存在')
  return success(c, { item })
})

export default app
