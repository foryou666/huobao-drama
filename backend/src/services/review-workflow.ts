/**
 * OPC 审片：流程引擎（会签/或签）+ 项目成员 ACL + 报表
 */
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { getOpcTeamId, isOpcReviewUser, listTeamMembers, userHasTeamAccess, canManageTeamMembers } from './teams.js'
import { getSharedTeamIds } from './drama-shares.js'
import { updateReviewSubmissionStatus } from './episode-review.js'

export type ReviewDramaRole = 'admin' | 'editor' | 'reviewer' | 'viewer' | 'external'
export type ReviewSignMode = 'or' | 'and'
export type ReviewFlowTaskStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

const ROLE_DEFAULTS: Record<ReviewDramaRole, {
  canUpload: boolean
  canDownload: boolean
  canShare: boolean
  canDelete: boolean
  canManageFlow: boolean
}> = {
  admin: { canUpload: true, canDownload: true, canShare: true, canDelete: true, canManageFlow: true },
  editor: { canUpload: true, canDownload: true, canShare: true, canDelete: true, canManageFlow: false },
  reviewer: { canUpload: false, canDownload: true, canShare: false, canDelete: false, canManageFlow: false },
  viewer: { canUpload: false, canDownload: false, canShare: false, canDelete: false, canManageFlow: false },
  external: { canUpload: false, canDownload: false, canShare: false, canDelete: false, canManageFlow: false },
}

function mapMember(row: typeof schema.reviewDramaMembers.$inferSelect, user?: typeof schema.users.$inferSelect | null) {
  return {
    id: row.id,
    drama_id: row.dramaId,
    user_id: row.userId,
    username: user?.username || '',
    display_name: user?.displayName || user?.username || '',
    role: row.role as ReviewDramaRole,
    can_upload: !!row.canUpload,
    can_download: !!row.canDownload,
    can_share: !!row.canShare,
    can_delete: !!row.canDelete,
    can_manage_flow: !!row.canManageFlow,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  }
}

export function listReviewDramaMembers(dramaId: number) {
  const rows = db.select().from(schema.reviewDramaMembers)
    .where(eq(schema.reviewDramaMembers.dramaId, dramaId))
    .orderBy(schema.reviewDramaMembers.id)
    .all()
  const userIds = rows.map(r => r.userId)
  const users = userIds.length
    ? db.select().from(schema.users).where(inArray(schema.users.id, userIds)).all()
    : []
  const userMap = new Map(users.map(u => [u.id, u]))
  return rows.map(r => mapMember(r, userMap.get(r.userId)))
}

export function upsertReviewDramaMember(input: {
  dramaId: number
  userId: number
  role?: ReviewDramaRole | string
  canUpload?: boolean
  canDownload?: boolean
  canShare?: boolean
  canDelete?: boolean
  canManageFlow?: boolean
}) {
  const role = (['admin', 'editor', 'reviewer', 'viewer', 'external'].includes(String(input.role))
    ? String(input.role)
    : 'reviewer') as ReviewDramaRole
  const defaults = ROLE_DEFAULTS[role]
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, input.userId)).all()
  if (!user) throw new Error('用户不存在')

  const [existing] = db.select().from(schema.reviewDramaMembers)
    .where(and(
      eq(schema.reviewDramaMembers.dramaId, input.dramaId),
      eq(schema.reviewDramaMembers.userId, input.userId),
    ))
    .all()
  const ts = now()
  const values = {
    role,
    canUpload: input.canUpload ?? defaults.canUpload,
    canDownload: input.canDownload ?? defaults.canDownload,
    canShare: input.canShare ?? defaults.canShare,
    canDelete: input.canDelete ?? defaults.canDelete,
    canManageFlow: input.canManageFlow ?? defaults.canManageFlow,
    updatedAt: ts,
  }
  if (!existing) {
    db.insert(schema.reviewDramaMembers).values({
      dramaId: input.dramaId,
      userId: input.userId,
      ...values,
      createdAt: ts,
    }).run()
  } else {
    db.update(schema.reviewDramaMembers).set(values)
      .where(eq(schema.reviewDramaMembers.id, existing.id))
      .run()
  }
  return listReviewDramaMembers(input.dramaId).find(m => m.user_id === input.userId)!
}

export function removeReviewDramaMember(dramaId: number, userId: number) {
  db.delete(schema.reviewDramaMembers)
    .where(and(
      eq(schema.reviewDramaMembers.dramaId, dramaId),
      eq(schema.reviewDramaMembers.userId, userId),
    ))
    .run()
  return { deleted: true, drama_id: dramaId, user_id: userId }
}

export function getReviewAcl(dramaId: number, userId: number, platformRole?: string | null) {
  const isPlatformAdmin = platformRole === 'admin'
  const opcOk = isOpcReviewUser(userId, platformRole)
  const [member] = db.select().from(schema.reviewDramaMembers)
    .where(and(
      eq(schema.reviewDramaMembers.dramaId, dramaId),
      eq(schema.reviewDramaMembers.userId, userId),
    ))
    .all()

  if (isPlatformAdmin) {
    return {
      role: 'admin' as ReviewDramaRole,
      can_upload: true,
      can_download: true,
      can_share: true,
      can_delete: true,
      can_manage_flow: true,
      can_comment: true,
      can_set_status: true,
      source: 'platform_admin',
    }
  }
  if (member) {
    const role = member.role as ReviewDramaRole
    return {
      role,
      can_upload: !!member.canUpload,
      can_download: !!member.canDownload,
      can_share: !!member.canShare,
      can_delete: !!member.canDelete,
      can_manage_flow: !!member.canManageFlow,
      can_comment: role !== 'viewer',
      can_set_status: ['admin', 'editor', 'reviewer'].includes(role),
      source: 'drama_member',
    }
  }
  // 未单独配置时：OPC 审片团队成员默认 reviewer 权限
  if (opcOk) {
    const d = ROLE_DEFAULTS.reviewer
    return {
      role: 'reviewer' as ReviewDramaRole,
      can_upload: true,
      can_download: d.canDownload,
      can_share: true,
      can_delete: false,
      can_manage_flow: false,
      can_comment: true,
      can_set_status: true,
      source: 'opc_default',
    }
  }
  // 其余用户按「本站项目权限」推导默认角色，保证进频道后能审自己有权访问的项目：
  // - 归属团队管理员 → admin（可管理审片成员，权限与团队管理员一致）
  // - 归属团队普通成员 → reviewer（可上传/批注/设状态）
  // - 仅被分享到其团队的成员 → reviewer（可批注/下载）
  const [drama] = db.select().from(schema.dramas).where(eq(schema.dramas.id, dramaId)).all()
  if (drama && !drama.deletedAt) {
    const ownerTeamId = drama.teamId
    const isOwner = ownerTeamId != null && userHasTeamAccess(userId, ownerTeamId)
    const sharedTeamIds = getSharedTeamIds(dramaId)
    const isShared = sharedTeamIds.some(tid => userHasTeamAccess(userId, tid))

    if (isOwner && canManageTeamMembers(userId, ownerTeamId!)) {
      return {
        role: 'admin' as ReviewDramaRole,
        can_upload: true,
        can_download: true,
        can_share: true,
        can_delete: true,
        can_manage_flow: true,
        can_comment: true,
        can_set_status: true,
        source: 'team_admin',
      }
    }
    if (isOwner) {
      return {
        role: 'reviewer' as ReviewDramaRole,
        can_upload: true,
        can_download: true,
        can_share: false,
        can_delete: false,
        can_manage_flow: false,
        can_comment: true,
        can_set_status: true,
        source: 'team_member',
      }
    }
    if (isShared) {
      return {
        role: 'reviewer' as ReviewDramaRole,
        can_upload: false,
        can_download: true,
        can_share: false,
        can_delete: false,
        can_manage_flow: false,
        can_comment: true,
        can_set_status: false,
        source: 'shared_member',
      }
    }
  }
  return {
    role: 'viewer' as ReviewDramaRole,
    can_upload: false,
    can_download: false,
    can_share: false,
    can_delete: false,
    can_manage_flow: false,
    can_comment: false,
    can_set_status: false,
    source: 'none',
  }
}

function mapNode(row: typeof schema.reviewFlowNodes.$inferSelect) {
  return {
    id: row.id,
    template_id: row.templateId,
    name: row.name,
    sort_order: row.sortOrder,
    sign_mode: row.signMode as ReviewSignMode,
    target_status: row.targetStatus,
    created_at: row.createdAt,
  }
}

function getTemplateNodes(templateId: number) {
  return db.select().from(schema.reviewFlowNodes)
    .where(eq(schema.reviewFlowNodes.templateId, templateId))
    .orderBy(schema.reviewFlowNodes.sortOrder, schema.reviewFlowNodes.id)
    .all()
    .map(mapNode)
}

export function listFlowTemplates(dramaId: number) {
  return db.select().from(schema.reviewFlowTemplates)
    .where(eq(schema.reviewFlowTemplates.dramaId, dramaId))
    .orderBy(desc(schema.reviewFlowTemplates.isDefault), schema.reviewFlowTemplates.id)
    .all()
    .map(t => ({
      id: t.id,
      drama_id: t.dramaId,
      name: t.name,
      is_default: !!t.isDefault,
      created_by: t.createdBy,
      created_at: t.createdAt,
      updated_at: t.updatedAt,
      nodes: getTemplateNodes(t.id),
    }))
}

export function ensureDefaultFlowTemplate(dramaId: number, createdBy?: number | null) {
  const existing = listFlowTemplates(dramaId)
  if (existing.length) return existing
  return [createFlowTemplate({
    dramaId,
    name: '标准审片流程',
    isDefault: true,
    createdBy,
    nodes: [
      { name: '一审', signMode: 'or', targetStatus: 'first_pass' },
      { name: '二审', signMode: 'and', targetStatus: 'second_pass' },
      { name: '终审', signMode: 'or', targetStatus: 'approved' },
    ],
  })]
}

export function createFlowTemplate(input: {
  dramaId: number
  name: string
  isDefault?: boolean
  createdBy?: number | null
  nodes?: Array<{ name: string; signMode?: ReviewSignMode | string; targetStatus?: string | null }>
}) {
  const name = String(input.name || '').trim()
  if (!name) throw new Error('请填写流程名称')
  const ts = now()
  if (input.isDefault) {
    db.update(schema.reviewFlowTemplates).set({ isDefault: false, updatedAt: ts })
      .where(eq(schema.reviewFlowTemplates.dramaId, input.dramaId))
      .run()
  }
  const res = db.insert(schema.reviewFlowTemplates).values({
    dramaId: input.dramaId,
    name,
    isDefault: !!input.isDefault,
    createdBy: input.createdBy ?? null,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const templateId = Number(res.lastInsertRowid)
  const nodes = input.nodes?.length
    ? input.nodes
    : [
      { name: '一审', signMode: 'or', targetStatus: 'first_pass' },
      { name: '终审', signMode: 'or', targetStatus: 'approved' },
    ]
  nodes.forEach((n, idx) => {
    db.insert(schema.reviewFlowNodes).values({
      templateId,
      name: String(n.name || `节点${idx + 1}`).trim(),
      sortOrder: (idx + 1) * 10,
      signMode: n.signMode === 'and' ? 'and' : 'or',
      targetStatus: n.targetStatus ? String(n.targetStatus) : null,
      createdAt: ts,
    }).run()
  })
  return listFlowTemplates(input.dramaId).find(t => t.id === templateId)!
}

export function deleteFlowTemplate(templateId: number) {
  const [tpl] = db.select().from(schema.reviewFlowTemplates)
    .where(eq(schema.reviewFlowTemplates.id, templateId))
    .all()
  if (!tpl) throw new Error('流程不存在')
  const running = db.select().from(schema.reviewFlowInstances)
    .where(and(
      eq(schema.reviewFlowInstances.templateId, templateId),
      eq(schema.reviewFlowInstances.status, 'running'),
    ))
    .all()
  if (running.length) throw new Error('仍有进行中的流程实例，无法删除')
  db.delete(schema.reviewFlowNodes).where(eq(schema.reviewFlowNodes.templateId, templateId)).run()
  db.delete(schema.reviewFlowTemplates).where(eq(schema.reviewFlowTemplates.id, templateId)).run()
  return { deleted: true, id: templateId }
}

function mapTask(row: typeof schema.reviewFlowTasks.$inferSelect, extra?: Record<string, any>) {
  return {
    id: row.id,
    instance_id: row.instanceId,
    node_id: row.nodeId,
    drama_id: row.dramaId,
    episode_id: row.episodeId,
    submission_id: row.submissionId,
    assignee_id: row.assigneeId,
    assignee_name: row.assigneeName,
    status: row.status as ReviewFlowTaskStatus,
    note: row.note,
    decided_at: row.decidedAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    ...extra,
  }
}

export function startSubmissionFlow(input: {
  submissionId: number
  templateId?: number | null
  assigneeIds: number[]
  createdBy?: number | null
  createdByName?: string | null
}) {
  const [sub] = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.id, input.submissionId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .all()
  if (!sub) throw new Error('审片版本不存在')

  const assigneeIds = [...new Set((input.assigneeIds || []).map(Number).filter(n => n > 0))]
  if (!assigneeIds.length) throw new Error('请指定至少一个审批人')

  ensureDefaultFlowTemplate(sub.dramaId, input.createdBy)
  const templates = listFlowTemplates(sub.dramaId)
  const tpl = input.templateId
    ? templates.find(t => t.id === input.templateId)
    : (templates.find(t => t.is_default) || templates[0])
  if (!tpl) throw new Error('请先创建流程模板')
  if (!tpl.nodes.length) throw new Error('流程模板没有节点')

  const running = db.select().from(schema.reviewFlowInstances)
    .where(and(
      eq(schema.reviewFlowInstances.submissionId, sub.id),
      eq(schema.reviewFlowInstances.status, 'running'),
    ))
    .all()[0]
  if (running) throw new Error('该成片已有进行中的流程')

  const firstNode = tpl.nodes[0]
  const ts = now()
  const res = db.insert(schema.reviewFlowInstances).values({
    dramaId: sub.dramaId,
    episodeId: sub.episodeId,
    submissionId: sub.id,
    templateId: tpl.id,
    currentNodeId: firstNode.id,
    status: 'running',
    createdBy: input.createdBy ?? null,
    createdByName: input.createdByName ?? null,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const instanceId = Number(res.lastInsertRowid)

  const users = db.select().from(schema.users).where(inArray(schema.users.id, assigneeIds)).all()
  const userMap = new Map(users.map(u => [u.id, u]))
  for (const uid of assigneeIds) {
    const u = userMap.get(uid)
    db.insert(schema.reviewFlowTasks).values({
      instanceId,
      nodeId: firstNode.id,
      dramaId: sub.dramaId,
      episodeId: sub.episodeId,
      submissionId: sub.id,
      assigneeId: uid,
      assigneeName: u?.displayName || u?.username || null,
      status: 'pending',
      createdAt: ts,
      updatedAt: ts,
    }).run()
    db.insert(schema.reviewNotifications).values({
      userId: uid,
      dramaId: sub.dramaId,
      episodeId: sub.episodeId,
      submissionId: sub.id,
      type: 'flow_task',
      title: `待办：${firstNode.name}`,
      body: `请审批第${sub.episodeId}集成片流程`,
      path: `/review/${sub.dramaId}/${sub.episodeId}`,
      createdAt: ts,
    }).run()
  }

  return getFlowInstance(instanceId)!
}

export function getFlowInstance(instanceId: number) {
  const [inst] = db.select().from(schema.reviewFlowInstances)
    .where(eq(schema.reviewFlowInstances.id, instanceId))
    .all()
  if (!inst) return null
  const nodes = getTemplateNodes(inst.templateId)
  const tasks = db.select().from(schema.reviewFlowTasks)
    .where(eq(schema.reviewFlowTasks.instanceId, instanceId))
    .orderBy(schema.reviewFlowTasks.id)
    .all()
    .map(t => {
      const node = nodes.find(n => n.id === t.nodeId)
      return mapTask(t, { node_name: node?.name || null, sign_mode: node?.sign_mode || 'or' })
    })
  return {
    id: inst.id,
    drama_id: inst.dramaId,
    episode_id: inst.episodeId,
    submission_id: inst.submissionId,
    template_id: inst.templateId,
    current_node_id: inst.currentNodeId,
    status: inst.status,
    created_by: inst.createdBy,
    created_by_name: inst.createdByName,
    created_at: inst.createdAt,
    updated_at: inst.updatedAt,
    completed_at: inst.completedAt,
    nodes,
    tasks,
  }
}

export function listSubmissionFlows(submissionId: number) {
  return db.select().from(schema.reviewFlowInstances)
    .where(eq(schema.reviewFlowInstances.submissionId, submissionId))
    .orderBy(desc(schema.reviewFlowInstances.id))
    .all()
    .map(i => getFlowInstance(i.id)!)
    .filter(Boolean)
}

export function listMyFlowTasks(userId: number, opts?: { status?: string; limit?: number }) {
  const limit = Math.min(200, Math.max(1, opts?.limit || 80))
  let rows = db.select().from(schema.reviewFlowTasks)
    .where(eq(schema.reviewFlowTasks.assigneeId, userId))
    .orderBy(desc(schema.reviewFlowTasks.id))
    .limit(limit)
    .all()
  if (opts?.status) rows = rows.filter(r => r.status === opts.status)

  const episodeIds = [...new Set(rows.map(r => r.episodeId))]
  const submissionIds = [...new Set(rows.map(r => r.submissionId))]
  const dramaIds = [...new Set(rows.map(r => r.dramaId))]
  const nodeIds = [...new Set(rows.map(r => r.nodeId))]

  const episodes = episodeIds.length
    ? db.select().from(schema.episodes).where(inArray(schema.episodes.id, episodeIds)).all()
    : []
  const submissions = submissionIds.length
    ? db.select().from(schema.episodeReviewSubmissions).where(inArray(schema.episodeReviewSubmissions.id, submissionIds)).all()
    : []
  const dramas = dramaIds.length
    ? db.select().from(schema.dramas).where(inArray(schema.dramas.id, dramaIds)).all()
    : []
  const nodes = nodeIds.length
    ? db.select().from(schema.reviewFlowNodes).where(inArray(schema.reviewFlowNodes.id, nodeIds)).all()
    : []

  const epMap = new Map(episodes.map(e => [e.id, e]))
  const subMap = new Map(submissions.map(s => [s.id, s]))
  const dramaMap = new Map(dramas.map(d => [d.id, d]))
  const nodeMap = new Map(nodes.map(n => [n.id, n]))

  return rows.map(r => {
    const ep = epMap.get(r.episodeId)
    const sub = subMap.get(r.submissionId)
    const drama = dramaMap.get(r.dramaId)
    const node = nodeMap.get(r.nodeId)
    return mapTask(r, {
      drama_title: drama?.title || null,
      episode_number: ep?.episodeNumber ?? null,
      submission_version: sub?.version ?? null,
      submission_status: sub?.status ?? null,
      node_name: node?.name || null,
      sign_mode: node?.signMode || 'or',
      path: `/review/${r.dramaId}/${r.episodeId}`,
    })
  })
}

function advanceOrCompleteNode(instanceId: number, nodeId: number, actor?: { id?: number | null; name?: string | null }) {
  const inst = getFlowInstance(instanceId)
  if (!inst || inst.status !== 'running') return inst
  const node = inst.nodes.find(n => n.id === nodeId)
  if (!node) return inst

  const nodeTasks = inst.tasks.filter(t => t.node_id === nodeId)
  const approved = nodeTasks.filter(t => t.status === 'approved')
  const rejected = nodeTasks.filter(t => t.status === 'rejected')
  const pending = nodeTasks.filter(t => t.status === 'pending')

  const signMode = node.sign_mode === 'and' ? 'and' : 'or'
  let nodeDone = false
  let nodeRejected = false
  if (signMode === 'or') {
    if (approved.length > 0) nodeDone = true
    if (rejected.length > 0 && approved.length === 0 && pending.length === 0) nodeRejected = true
  } else {
    if (pending.length === 0 && rejected.length === 0 && approved.length === nodeTasks.length) nodeDone = true
    if (rejected.length > 0) nodeRejected = true
  }

  const ts = now()
  if (nodeRejected) {
    for (const t of pending) {
      db.update(schema.reviewFlowTasks).set({
        status: 'cancelled',
        updatedAt: ts,
      }).where(eq(schema.reviewFlowTasks.id, t.id)).run()
    }
    db.update(schema.reviewFlowInstances).set({
      status: 'cancelled',
      updatedAt: ts,
      completedAt: ts,
    }).where(eq(schema.reviewFlowInstances.id, instanceId)).run()
    updateReviewSubmissionStatus(inst.submission_id, 'rejected', {
      note: `流程驳回于「${node.name}」`,
      reviewerId: actor?.id,
      reviewerName: actor?.name,
    })
    return getFlowInstance(instanceId)
  }

  if (!nodeDone) return getFlowInstance(instanceId)

  // cancel leftover pending on this node (or-sign)
  for (const t of pending) {
    db.update(schema.reviewFlowTasks).set({
      status: 'cancelled',
      updatedAt: ts,
    }).where(eq(schema.reviewFlowTasks.id, t.id)).run()
  }

  if (node.target_status) {
    try {
      updateReviewSubmissionStatus(inst.submission_id, node.target_status, {
        reviewerId: actor?.id,
        reviewerName: actor?.name,
      })
    } catch {
      /* 自定义状态可能未定义时忽略 */
    }
  }

  const nextNode = inst.nodes.find(n => n.sort_order > node.sort_order)
    || inst.nodes.filter(n => n.id !== node.id).find(n => n.sort_order >= node.sort_order && n.id > node.id)
  const ordered = [...inst.nodes].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  const idx = ordered.findIndex(n => n.id === node.id)
  const realNext = idx >= 0 ? ordered[idx + 1] : nextNode

  if (!realNext) {
    db.update(schema.reviewFlowInstances).set({
      status: 'completed',
      currentNodeId: null,
      updatedAt: ts,
      completedAt: ts,
    }).where(eq(schema.reviewFlowInstances.id, instanceId)).run()
    return getFlowInstance(instanceId)
  }

  // create next node tasks for previous assignees of this instance (unique)
  const assigneeIds = [...new Set(inst.tasks.map(t => t.assignee_id))]
  const users = assigneeIds.length
    ? db.select().from(schema.users).where(inArray(schema.users.id, assigneeIds)).all()
    : []
  const userMap = new Map(users.map(u => [u.id, u]))

  db.update(schema.reviewFlowInstances).set({
    currentNodeId: realNext.id,
    updatedAt: ts,
  }).where(eq(schema.reviewFlowInstances.id, instanceId)).run()

  for (const uid of assigneeIds) {
    const u = userMap.get(uid)
    db.insert(schema.reviewFlowTasks).values({
      instanceId,
      nodeId: realNext.id,
      dramaId: inst.drama_id,
      episodeId: inst.episode_id,
      submissionId: inst.submission_id,
      assigneeId: uid,
      assigneeName: u?.displayName || u?.username || null,
      status: 'pending',
      createdAt: ts,
      updatedAt: ts,
    }).run()
    db.insert(schema.reviewNotifications).values({
      userId: uid,
      dramaId: inst.drama_id,
      episodeId: inst.episode_id,
      submissionId: inst.submission_id,
      type: 'flow_task',
      title: `待办：${realNext.name}`,
      body: '流程已推进到下一节点',
      path: `/review/${inst.drama_id}/${inst.episode_id}`,
      createdAt: ts,
    }).run()
  }

  return getFlowInstance(instanceId)
}

export function decideFlowTask(input: {
  taskId: number
  userId: number
  userName?: string | null
  decision: 'approved' | 'rejected'
  note?: string | null
}) {
  const [task] = db.select().from(schema.reviewFlowTasks)
    .where(eq(schema.reviewFlowTasks.id, input.taskId))
    .all()
  if (!task) throw new Error('待办不存在')
  if (task.assigneeId !== input.userId) throw new Error('只能处理自己的待办')
  if (task.status !== 'pending') throw new Error('该待办已处理')

  const ts = now()
  db.update(schema.reviewFlowTasks).set({
    status: input.decision,
    note: input.note?.trim() || null,
    decidedAt: ts,
    updatedAt: ts,
  }).where(eq(schema.reviewFlowTasks.id, task.id)).run()

  return advanceOrCompleteNode(task.instanceId, task.nodeId, {
    id: input.userId,
    name: input.userName,
  })
}

/**
 * 审片报表。visibleDramaIds 传入时只统计该可见集内的项目（admin 传 null = 全部）
 */
export function getReviewReports(dramaId?: number | null, visibleDramaIds?: Set<number> | null) {
  const inScope = (id: number) => !visibleDramaIds || visibleDramaIds.has(id)

  const subWhere = dramaId
    ? and(isNull(schema.episodeReviewSubmissions.deletedAt), eq(schema.episodeReviewSubmissions.dramaId, dramaId))
    : isNull(schema.episodeReviewSubmissions.deletedAt)

  const submissions = db.select().from(schema.episodeReviewSubmissions)
    .where(subWhere)
    .all()
    .filter(s => inScope(s.dramaId))
  const byStatus = new Map<string, number>()
  for (const s of submissions) {
    byStatus.set(s.status, (byStatus.get(s.status) || 0) + 1)
  }

  const commentRows = db.select().from(schema.episodeReviewComments)
    .where(isNull(schema.episodeReviewComments.deletedAt))
    .all()
  let comments = commentRows
  if (dramaId) {
    const subIds = new Set(submissions.map(s => s.id))
    comments = comments.filter(c => subIds.has(c.submissionId))
  }

  const pendingTaskRows = db.select().from(schema.reviewFlowTasks)
    .where(eq(schema.reviewFlowTasks.status, 'pending'))
    .all()
    .filter(t => (!dramaId || t.dramaId === dramaId) && inScope(t.dramaId))

  const runningFlowRows = db.select().from(schema.reviewFlowInstances)
    .where(eq(schema.reviewFlowInstances.status, 'running'))
    .all()
    .filter(f => (!dramaId || f.dramaId === dramaId) && inScope(f.dramaId))

  const dramaRows = (dramaId
    ? db.select().from(schema.dramas).where(and(eq(schema.dramas.id, dramaId), isNull(schema.dramas.deletedAt))).all()
    : db.select().from(schema.dramas).where(isNull(schema.dramas.deletedAt)).all()
  ).filter(d => inScope(d.id))

  const memberCount = dramaId
    ? listReviewDramaMembers(dramaId).length
    : db.select({ count: sql<number>`count(*)` }).from(schema.reviewDramaMembers).all()[0]?.count || 0

  const opcTeamId = getOpcTeamId()
  const opcMembers = opcTeamId ? listTeamMembers(opcTeamId).length : 0

  // per-drama breakdown for global report
  const byDrama = dramaRows.map(d => {
    const subs = submissions.filter(s => s.dramaId === d.id)
    return {
      drama_id: d.id,
      title: d.title,
      submission_count: subs.length,
      pending_count: subs.filter(s => s.status === 'pending').length,
      approved_count: subs.filter(s => s.status === 'approved').length,
      rejected_count: subs.filter(s => s.status === 'rejected').length,
    }
  }).sort((a, b) => b.submission_count - a.submission_count)

  return {
    scope: dramaId ? 'drama' : 'all',
    drama_id: dramaId || null,
    summary: {
      drama_count: dramaRows.length,
      submission_count: submissions.length,
      comment_count: comments.length,
      pending_task_count: pendingTaskRows.length,
      running_flow_count: runningFlowRows.length,
      member_count: Number(memberCount) || 0,
      opc_member_count: opcMembers,
    },
    status_breakdown: [...byStatus.entries()].map(([status, count]) => ({ status, count })),
    dramas: byDrama.slice(0, 50),
  }
}
