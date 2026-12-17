/**
 * OPC 审片：整集上传版本 + 本系统镜头召回 + 时间点批注 / 圈点
 */
import { createHash, randomBytes } from 'node:crypto'
import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'

export type ReviewSubmissionStatus = string
export type ReviewSharePermission = 'view' | 'comment'
export type ReviewCommentVisibility = 'internal' | 'external'

const BUILTIN_STATUSES: Array<{ key: string; label: string; color: string; sortOrder: number }> = [
  { key: 'pending', label: '待审', color: '#f59e0b', sortOrder: 10 },
  { key: 'first_pass', label: '一审通过', color: '#38bdf8', sortOrder: 20 },
  { key: 'second_pass', label: '二审通过', color: '#818cf8', sortOrder: 30 },
  { key: 'approved', label: '已通过', color: '#22c55e', sortOrder: 40 },
  { key: 'rejected', label: '已驳回', color: '#ef4444', sortOrder: 50 },
]

function hashSharePassword(password: string) {
  return createHash('sha256').update(`mt-opc:${password}`).digest('hex')
}

function parseTagsJson(raw?: string | null): string[] {
  if (!raw) return []
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.map(x => String(x)).filter(Boolean) : []
  } catch {
    return []
  }
}

function pushActivityLog(input: {
  dramaId: number
  episodeId?: number | null
  submissionId?: number | null
  actorId?: number | null
  actorName?: string | null
  action: string
  detail?: string | null
}) {
  db.insert(schema.reviewActivityLogs).values({
    dramaId: input.dramaId,
    episodeId: input.episodeId ?? null,
    submissionId: input.submissionId ?? null,
    actorId: input.actorId ?? null,
    actorName: input.actorName ?? null,
    action: input.action,
    detail: input.detail ?? null,
    createdAt: now(),
  }).run()
}

function pushNotification(input: {
  userId: number
  dramaId?: number | null
  episodeId?: number | null
  submissionId?: number | null
  type: string
  title: string
  body?: string | null
  path?: string | null
}) {
  if (!input.userId) return
  db.insert(schema.reviewNotifications).values({
    userId: input.userId,
    dramaId: input.dramaId ?? null,
    episodeId: input.episodeId ?? null,
    submissionId: input.submissionId ?? null,
    type: input.type,
    title: input.title,
    body: input.body ?? null,
    path: input.path ?? null,
    createdAt: now(),
  }).run()
}

function publicVideoUrl(pathOrUrl?: string | null): string | null {
  const raw = String(pathOrUrl || '').trim()
  if (!raw) return null
  if (/^https?:\/\//i.test(raw) || raw.startsWith('/')) return raw
  return `/${raw.replace(/^\/+/, '')}`
}

function mapSubmission(row: typeof schema.episodeReviewSubmissions.$inferSelect) {
  return {
    id: row.id,
    drama_id: row.dramaId,
    episode_id: row.episodeId,
    version: row.version,
    title: row.title,
    video_path: row.videoPath,
    video_url: publicVideoUrl(row.videoUrl || row.videoPath),
    thumbnail_url: publicVideoUrl(row.thumbnailUrl),
    duration_sec: row.durationSec != null ? Number(row.durationSec) : null,
    status: row.status as ReviewSubmissionStatus,
    note: row.note,
    color_mark: row.colorMark || null,
    package_id: row.packageId ?? null,
    uploaded_by: row.uploadedBy,
    uploaded_by_name: row.uploadedByName,
    reviewed_by: row.reviewedBy,
    reviewed_by_name: row.reviewedByName,
    reviewed_at: row.reviewedAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  }
}

export function ensureDramaStatusDefs(dramaId: number) {
  const existing = db.select().from(schema.reviewStatusDefs)
    .where(eq(schema.reviewStatusDefs.dramaId, dramaId))
    .all()
  if (existing.length) {
    return existing
      .sort((a, b) => (a.sortOrder - b.sortOrder) || (a.id - b.id))
      .map(r => ({
        id: r.id,
        drama_id: r.dramaId,
        key: r.key,
        label: r.label,
        color: r.color,
        sort_order: r.sortOrder,
        is_builtin: !!r.isBuiltin,
      }))
  }
  const ts = now()
  for (const s of BUILTIN_STATUSES) {
    db.insert(schema.reviewStatusDefs).values({
      dramaId,
      key: s.key,
      label: s.label,
      color: s.color,
      sortOrder: s.sortOrder,
      isBuiltin: true,
      createdAt: ts,
    }).run()
  }
  return ensureDramaStatusDefs(dramaId)
}

export function getReviewDramaSettings(dramaId: number) {
  const [row] = db.select().from(schema.reviewDramaSettings)
    .where(eq(schema.reviewDramaSettings.dramaId, dramaId))
    .all()
  return {
    drama_id: dramaId,
    color_mark: row?.colorMark || null,
    brand_name: row?.brandName || null,
    brand_logo: row?.brandLogo || null,
  }
}

export function updateReviewDramaSettings(dramaId: number, patch: {
  color_mark?: string | null
  brand_name?: string | null
  brand_logo?: string | null
}) {
  const ts = now()
  const [row] = db.select().from(schema.reviewDramaSettings)
    .where(eq(schema.reviewDramaSettings.dramaId, dramaId))
    .all()
  if (!row) {
    db.insert(schema.reviewDramaSettings).values({
      dramaId,
      colorMark: patch.color_mark ?? null,
      brandName: patch.brand_name ?? null,
      brandLogo: patch.brand_logo ?? null,
      updatedAt: ts,
    }).run()
  } else {
    db.update(schema.reviewDramaSettings).set({
      colorMark: patch.color_mark !== undefined ? patch.color_mark : row.colorMark,
      brandName: patch.brand_name !== undefined ? patch.brand_name : row.brandName,
      brandLogo: patch.brand_logo !== undefined ? patch.brand_logo : row.brandLogo,
      updatedAt: ts,
    }).where(eq(schema.reviewDramaSettings.dramaId, dramaId)).run()
  }
  return getReviewDramaSettings(dramaId)
}

export function listStarredDramaIds(userId: number): Set<number> {
  const rows = db.select().from(schema.reviewProjectStars)
    .where(eq(schema.reviewProjectStars.userId, userId))
    .all()
  return new Set(rows.map(r => r.dramaId))
}

export function setReviewProjectStar(userId: number, dramaId: number, starred: boolean) {
  if (starred) {
    const existing = db.select().from(schema.reviewProjectStars)
      .where(and(
        eq(schema.reviewProjectStars.userId, userId),
        eq(schema.reviewProjectStars.dramaId, dramaId),
      ))
      .all()[0]
    if (!existing) {
      db.insert(schema.reviewProjectStars).values({
        userId,
        dramaId,
        createdAt: now(),
      }).run()
    }
  } else {
    db.delete(schema.reviewProjectStars)
      .where(and(
        eq(schema.reviewProjectStars.userId, userId),
        eq(schema.reviewProjectStars.dramaId, dramaId),
      ))
      .run()
  }
  return { drama_id: dramaId, starred: !!starred }
}

/**
 * 在线审片项目列表。
 * - visibleDramaIds：调用方按本站项目权限算出的可见集；传入后只返回其中项目
 *   （admin 传 null 表示保留「查看全部项目」的权限）
 */
export function listReviewDramas(userId?: number | null, visibleDramaIds?: Set<number> | null) {
  const dramas = db.select().from(schema.dramas)
    .where(isNull(schema.dramas.deletedAt))
    .orderBy(desc(schema.dramas.updatedAt))
    .all()
    .filter(d => !visibleDramaIds || visibleDramaIds.has(d.id))

  const teams = db.select().from(schema.teams).all()
  const teamMap = new Map(teams.map(t => [t.id, t.name]))
  const starred = userId ? listStarredDramaIds(userId) : new Set<number>()

  const episodeRows = db.select({
    dramaId: schema.episodes.dramaId,
    count: sql<number>`count(*)`,
  }).from(schema.episodes)
    .where(isNull(schema.episodes.deletedAt))
    .groupBy(schema.episodes.dramaId)
    .all()
  const episodeCountMap = new Map(episodeRows.map(r => [r.dramaId, Number(r.count) || 0]))

  const submissionRows = db.select({
    dramaId: schema.episodeReviewSubmissions.dramaId,
    count: sql<number>`count(*)`,
  }).from(schema.episodeReviewSubmissions)
    .where(isNull(schema.episodeReviewSubmissions.deletedAt))
    .groupBy(schema.episodeReviewSubmissions.dramaId)
    .all()
  const submissionCountMap = new Map(submissionRows.map(r => [r.dramaId, Number(r.count) || 0]))

  const pendingRows = db.select({
    dramaId: schema.episodeReviewSubmissions.dramaId,
    count: sql<number>`count(*)`,
  }).from(schema.episodeReviewSubmissions)
    .where(and(
      isNull(schema.episodeReviewSubmissions.deletedAt),
      eq(schema.episodeReviewSubmissions.status, 'pending'),
    ))
    .groupBy(schema.episodeReviewSubmissions.dramaId)
    .all()
  const pendingMap = new Map(pendingRows.map(r => [r.dramaId, Number(r.count) || 0]))

  const settings = db.select().from(schema.reviewDramaSettings).all()
  const settingsMap = new Map(settings.map(s => [s.dramaId, s]))

  return dramas.map(d => {
    const teamName = d.teamId != null ? (teamMap.get(d.teamId) || null) : null
    const setting = settingsMap.get(d.id)
    return {
      id: d.id,
      title: d.title,
      status: d.status,
      total_episodes: d.totalEpisodes,
      episode_count: episodeCountMap.get(d.id) || 0,
      submission_count: submissionCountMap.get(d.id) || 0,
      pending_count: pendingMap.get(d.id) || 0,
      team_id: d.teamId ?? null,
      team_name: teamName,
      owner_label: teamName || '内部项目',
      ownership: 'internal',
      starred: starred.has(d.id),
      color_mark: setting?.colorMark || null,
      brand_name: setting?.brandName || null,
      active_at: d.updatedAt,
      updated_at: d.updatedAt,
      created_at: d.createdAt,
      thumbnail: publicVideoUrl(d.thumbnail),
    }
  })
}

export function getReviewDramaSummary(dramaId: number, userId?: number | null) {
  const [drama] = db.select().from(schema.dramas)
    .where(and(eq(schema.dramas.id, dramaId), isNull(schema.dramas.deletedAt)))
    .all()
  if (!drama) return null

  const [team] = drama.teamId != null
    ? db.select().from(schema.teams).where(eq(schema.teams.id, drama.teamId)).all()
    : [null]
  const episodes = listEpisodesForReviewDrama(dramaId)
  const fileCount = episodes.filter(e => e.latest_submission).length
  const starred = userId ? listStarredDramaIds(userId).has(dramaId) : false
  const settings = getReviewDramaSettings(dramaId)
  const statuses = ensureDramaStatusDefs(dramaId)

  return {
    id: drama.id,
    title: drama.title,
    status: drama.status,
    team_id: drama.teamId ?? null,
    team_name: team?.name || null,
    owner_label: team?.name || '内部项目',
    starred,
    episode_count: episodes.length,
    file_count: fileCount,
    submission_count: episodes.reduce((n, e) => n + (e.submission_count || 0), 0),
    pending_count: episodes.filter(e => e.latest_submission?.status === 'pending').length,
    color_mark: settings.color_mark,
    brand_name: settings.brand_name,
    brand_logo: settings.brand_logo,
    statuses,
    updated_at: drama.updatedAt,
    created_at: drama.createdAt,
    thumbnail: publicVideoUrl(drama.thumbnail),
  }
}

export function listSystemShotsForEpisode(episodeId: number) {
  const storyboards = db.select().from(schema.storyboards)
    .where(and(eq(schema.storyboards.episodeId, episodeId), isNull(schema.storyboards.deletedAt)))
    .orderBy(schema.storyboards.storyboardNumber)
    .all()

  const sbIds = storyboards.map(s => s.id)
  const videoBySb = new Map<number, typeof schema.videoGenerations.$inferSelect>()
  if (sbIds.length) {
    const videos = db.select().from(schema.videoGenerations)
      .where(and(
        isNull(schema.videoGenerations.deletedAt),
        eq(schema.videoGenerations.status, 'completed'),
        inArray(schema.videoGenerations.storyboardId, sbIds),
      ))
      .orderBy(desc(schema.videoGenerations.id))
      .all()
    for (const v of videos) {
      const sid = Number(v.storyboardId)
      if (!videoBySb.has(sid)) videoBySb.set(sid, v)
    }
  }

  const shots = storyboards.map(sb => {
    const gen = videoBySb.get(sb.id)
    const videoUrl = publicVideoUrl(sb.videoUrl)
      || publicVideoUrl(gen?.localPath)
      || publicVideoUrl(gen?.minioUrl)
      || publicVideoUrl(gen?.videoUrl)
    const thumb = publicVideoUrl(sb.firstFrameImage)
      || publicVideoUrl(sb.composedImage)
      || publicVideoUrl(gen?.imageUrl)
    return {
      storyboard_id: sb.id,
      storyboard_number: sb.storyboardNumber,
      title: sb.title || `镜头 ${sb.storyboardNumber}`,
      clip_source: sb.clipSource || null,
      has_video: !!videoUrl,
      video_url: videoUrl,
      thumbnail_url: thumb,
      duration: sb.duration || gen?.duration || null,
      generation_id: gen?.id ?? null,
      provider: gen?.provider || null,
      model: gen?.model || null,
      status: sb.status || null,
    }
  })

  const withVideo = shots.filter(s => s.has_video)
  return {
    shots,
    shot_count: shots.length,
    system_shot_count: withVideo.length,
    has_system_shots: withVideo.length > 0,
  }
}

export function listSubmissionsForEpisode(episodeId: number) {
  return db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.episodeId, episodeId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .orderBy(desc(schema.episodeReviewSubmissions.version), desc(schema.episodeReviewSubmissions.id))
    .all()
    .map(mapSubmission)
}

export function listEpisodesForReviewDrama(dramaId: number) {
  const episodes = db.select().from(schema.episodes)
    .where(and(eq(schema.episodes.dramaId, dramaId), isNull(schema.episodes.deletedAt)))
    .orderBy(schema.episodes.episodeNumber)
    .all()

  return episodes.map(ep => {
    const system = listSystemShotsForEpisode(ep.id)
    const submissions = listSubmissionsForEpisode(ep.id)
    const latest = submissions[0] || null
    const displayName = latest?.title || `第${ep.episodeNumber}集.mp4`
    return {
      id: ep.id,
      episode_number: ep.episodeNumber,
      title: ep.title,
      status: ep.status,
      display_name: displayName,
      system_shot_count: system.system_shot_count,
      shot_count: system.shot_count,
      has_system_shots: system.has_system_shots,
      latest_submission: latest
        ? {
            id: latest.id,
            version: latest.version,
            status: latest.status,
            video_url: latest.video_url,
            thumbnail_url: latest.thumbnail_url,
            duration_sec: latest.duration_sec,
            created_at: latest.created_at,
            title: latest.title,
          }
        : null,
      submission_count: submissions.length,
    }
  })
}

export function createReviewSubmission(input: {
  dramaId: number
  episodeId: number
  videoPath: string
  videoUrl?: string | null
  thumbnailUrl?: string | null
  durationSec?: number | null
  title?: string | null
  uploadedBy?: number | null
  uploadedByName?: string | null
}) {
  const path = String(input.videoPath || '').trim()
  if (!path) throw new Error('请上传整集视频')

  const [ep] = db.select().from(schema.episodes)
    .where(and(
      eq(schema.episodes.id, input.episodeId),
      eq(schema.episodes.dramaId, input.dramaId),
      isNull(schema.episodes.deletedAt),
    ))
    .all()
  if (!ep) throw new Error('分集不存在')

  const system = listSystemShotsForEpisode(input.episodeId)
  if (system.system_shot_count <= 2) throw new Error('素材镜头生成记录不符合要求')

  const maxRow = db.select({
    n: sql<number>`max(${schema.episodeReviewSubmissions.version})`,
  }).from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.episodeId, input.episodeId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .all()[0]
  const version = Math.max(1, Number(maxRow?.n || 0) + 1)
  const ts = now()
  const durationSec = input.durationSec != null && Number.isFinite(Number(input.durationSec))
    ? Math.max(0, Number(input.durationSec))
    : null
  const res = db.insert(schema.episodeReviewSubmissions).values({
    dramaId: input.dramaId,
    episodeId: input.episodeId,
    version,
    title: input.title?.trim() || `第${ep.episodeNumber}集.mp4`,
    videoPath: path.replace(/^\//, ''),
    videoUrl: input.videoUrl || publicVideoUrl(path),
    thumbnailUrl: input.thumbnailUrl ? String(input.thumbnailUrl).replace(/^\//, '') : null,
    durationSec,
    status: 'pending',
    uploadedBy: input.uploadedBy ?? null,
    uploadedByName: input.uploadedByName ?? null,
    createdAt: ts,
    updatedAt: ts,
  }).run()

  const id = Number(res.lastInsertRowid)
  return listSubmissionsForEpisode(input.episodeId).find(s => s.id === id)!
}

export function softDeleteReviewSubmission(submissionId: number) {
  const [row] = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.id, submissionId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .all()
  if (!row) throw new Error('审片版本不存在')
  const ts = now()
  db.update(schema.episodeReviewSubmissions).set({
    deletedAt: ts,
    updatedAt: ts,
  }).where(eq(schema.episodeReviewSubmissions.id, submissionId)).run()
  return { deleted: true, id: submissionId }
}

export function restoreReviewSubmission(submissionId: number) {
  const [row] = db.select().from(schema.episodeReviewSubmissions)
    .where(eq(schema.episodeReviewSubmissions.id, submissionId))
    .all()
  if (!row) throw new Error('审片版本不存在')
  if (!row.deletedAt) return mapSubmission(row)
  const ts = now()
  db.update(schema.episodeReviewSubmissions).set({
    deletedAt: null,
    updatedAt: ts,
  }).where(eq(schema.episodeReviewSubmissions.id, submissionId)).run()
  const [updated] = db.select().from(schema.episodeReviewSubmissions)
    .where(eq(schema.episodeReviewSubmissions.id, submissionId))
    .all()
  return mapSubmission(updated!)
}

export function purgeReviewSubmission(submissionId: number) {
  const [row] = db.select().from(schema.episodeReviewSubmissions)
    .where(eq(schema.episodeReviewSubmissions.id, submissionId))
    .all()
  if (!row) throw new Error('审片版本不存在')
  if (!row.deletedAt) throw new Error('请先移入回收站再彻底删除')
  db.delete(schema.episodeReviewComments)
    .where(eq(schema.episodeReviewComments.submissionId, submissionId))
    .run()
  db.update(schema.episodeReviewShares).set({
    revokedAt: now(),
    updatedAt: now(),
  }).where(and(
    eq(schema.episodeReviewShares.submissionId, submissionId),
    isNull(schema.episodeReviewShares.revokedAt),
  )).run()
  db.delete(schema.episodeReviewSubmissions)
    .where(eq(schema.episodeReviewSubmissions.id, submissionId))
    .run()
  return { purged: true, id: submissionId }
}

export function listDeletedSubmissionsForDrama(dramaId: number) {
  const rows = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.dramaId, dramaId),
      isNotNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .orderBy(desc(schema.episodeReviewSubmissions.deletedAt), desc(schema.episodeReviewSubmissions.id))
    .all()

  const episodeIds = [...new Set(rows.map(r => r.episodeId))]
  const episodes = episodeIds.length
    ? db.select().from(schema.episodes).where(inArray(schema.episodes.id, episodeIds)).all()
    : []
  const epMap = new Map(episodes.map(e => [e.id, e]))

  return rows.map(row => {
    const ep = epMap.get(row.episodeId)
    return {
      ...mapSubmission(row),
      deleted_at: row.deletedAt,
      episode_number: ep?.episodeNumber ?? null,
      episode_title: ep?.title ?? null,
    }
  })
}

/**
 * 待审看板。visibleDramaIds 传入时只返回该可见集内的项目（admin 传 null = 全部）
 */
export function listPendingReviewBoard(limit = 80, visibleDramaIds?: Set<number> | null) {
  const lim = Math.max(1, Math.min(200, Number(limit) || 80))
  const rows = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      isNull(schema.episodeReviewSubmissions.deletedAt),
      eq(schema.episodeReviewSubmissions.status, 'pending'),
    ))
    .orderBy(desc(schema.episodeReviewSubmissions.updatedAt), desc(schema.episodeReviewSubmissions.id))
    .limit(lim)
    .all()
    .filter(r => !visibleDramaIds || visibleDramaIds.has(r.dramaId))

  const dramaIds = [...new Set(rows.map(r => r.dramaId))]
  const episodeIds = [...new Set(rows.map(r => r.episodeId))]
  const dramas = dramaIds.length
    ? db.select().from(schema.dramas).where(inArray(schema.dramas.id, dramaIds)).all()
    : []
  const episodes = episodeIds.length
    ? db.select().from(schema.episodes).where(inArray(schema.episodes.id, episodeIds)).all()
    : []
  const dramaMap = new Map(dramas.map(d => [d.id, d]))
  const epMap = new Map(episodes.map(e => [e.id, e]))

  return rows.map(row => {
    const drama = dramaMap.get(row.dramaId)
    const ep = epMap.get(row.episodeId)
    return {
      ...mapSubmission(row),
      drama_title: drama?.title || `项目#${row.dramaId}`,
      episode_number: ep?.episodeNumber ?? null,
      episode_title: ep?.title ?? null,
      path: `/review/${row.dramaId}/${row.episodeId}`,
    }
  })
}

export function updateReviewSubmissionStatus(
  submissionId: number,
  status: ReviewSubmissionStatus,
  opts: { note?: string | null; reviewerId?: number | null; reviewerName?: string | null; colorMark?: string | null },
) {
  const key = String(status || '').trim()
  if (!key) throw new Error('无效状态')
  const [row] = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.id, submissionId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .all()
  if (!row) throw new Error('审片版本不存在')

  const defs = ensureDramaStatusDefs(row.dramaId)
  if (!defs.some(d => d.key === key) && !['pending', 'approved', 'rejected'].includes(key)) {
    throw new Error('无效状态')
  }

  const ts = now()
  db.update(schema.episodeReviewSubmissions).set({
    status: key,
    note: opts.note != null ? String(opts.note) : row.note,
    colorMark: opts.colorMark !== undefined ? opts.colorMark : row.colorMark,
    reviewedBy: opts.reviewerId ?? row.reviewedBy,
    reviewedByName: opts.reviewerName ?? row.reviewedByName,
    reviewedAt: key === 'pending' ? null : ts,
    updatedAt: ts,
  }).where(eq(schema.episodeReviewSubmissions.id, submissionId)).run()

  pushActivityLog({
    dramaId: row.dramaId,
    episodeId: row.episodeId,
    submissionId: row.id,
    actorId: opts.reviewerId,
    actorName: opts.reviewerName,
    action: 'status_change',
    detail: `${row.status} -> ${key}`,
  })
  if (row.uploadedBy && row.uploadedBy !== opts.reviewerId) {
    pushNotification({
      userId: row.uploadedBy,
      dramaId: row.dramaId,
      episodeId: row.episodeId,
      submissionId: row.id,
      type: 'status',
      title: '审片状态已更新',
      body: `成片状态变更为 ${defs.find(d => d.key === key)?.label || key}`,
      path: `/review/${row.dramaId}/${row.episodeId}`,
    })
  }

  return listSubmissionsForEpisode(row.episodeId).find(s => s.id === submissionId)!
}

export function updateReviewSubmissionMeta(
  submissionId: number,
  patch: { title?: string | null; colorMark?: string | null },
) {
  const [row] = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.id, submissionId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .all()
  if (!row) throw new Error('审片版本不存在')
  const ts = now()
  db.update(schema.episodeReviewSubmissions).set({
    title: patch.title !== undefined ? (patch.title?.trim() || null) : row.title,
    colorMark: patch.colorMark !== undefined ? patch.colorMark : row.colorMark,
    updatedAt: ts,
  }).where(eq(schema.episodeReviewSubmissions.id, submissionId)).run()
  if (patch.title !== undefined) {
    pushActivityLog({
      dramaId: row.dramaId,
      episodeId: row.episodeId,
      submissionId: row.id,
      action: 'rename',
      detail: String(patch.title || ''),
    })
  }
  return listSubmissionsForEpisode(row.episodeId).find(s => s.id === submissionId)!
}

export function listReviewComments(submissionId: number, opts?: { includeExternal?: boolean }) {
  const includeExternal = opts?.includeExternal !== false
  return db.select().from(schema.episodeReviewComments)
    .where(and(
      eq(schema.episodeReviewComments.submissionId, submissionId),
      isNull(schema.episodeReviewComments.deletedAt),
    ))
    .orderBy(schema.episodeReviewComments.timeSec, schema.episodeReviewComments.id)
    .all()
    .filter(row => includeExternal || row.visibility !== 'external')
    .map(row => ({
      id: row.id,
      submission_id: row.submissionId,
      parent_id: row.parentId ?? null,
      time_sec: Number(row.timeSec) || 0,
      body: row.body,
      drawing_json: row.drawingJson || null,
      visibility: (row.visibility || 'internal') as ReviewCommentVisibility,
      tags: parseTagsJson(row.tagsJson),
      resolved: !!row.resolved,
      author_id: row.authorId,
      author_name: row.authorName,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    }))
}

export function createReviewComment(input: {
  submissionId: number
  timeSec: number
  body: string
  drawingJson?: string | null
  parentId?: number | null
  visibility?: ReviewCommentVisibility | string | null
  tags?: string[] | null
  authorId?: number | null
  authorName?: string | null
}) {
  const body = String(input.body || '').trim()
  const drawing = input.drawingJson != null ? String(input.drawingJson) : null
  if (!body && !drawing) throw new Error('请填写批注意见或完成圈点')
  const [sub] = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.id, input.submissionId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .all()
  if (!sub) throw new Error('审片版本不存在')

  let parentId: number | null = null
  if (input.parentId != null && Number(input.parentId) > 0) {
    const [parent] = db.select().from(schema.episodeReviewComments)
      .where(and(
        eq(schema.episodeReviewComments.id, Number(input.parentId)),
        eq(schema.episodeReviewComments.submissionId, input.submissionId),
        isNull(schema.episodeReviewComments.deletedAt),
      ))
      .all()
    if (!parent) throw new Error('回复目标不存在')
    parentId = parent.id
  }

  const visibility: ReviewCommentVisibility = input.visibility === 'external' ? 'external' : 'internal'
  const tags = Array.isArray(input.tags) ? input.tags.map(t => String(t).trim()).filter(Boolean).slice(0, 12) : []
  const ts = now()
  const timeSec = Math.max(0, Number(input.timeSec) || 0)
  const res = db.insert(schema.episodeReviewComments).values({
    submissionId: input.submissionId,
    parentId,
    timeSec,
    body: body || '（圈点批注）',
    drawingJson: drawing,
    visibility,
    tagsJson: tags.length ? JSON.stringify(tags) : null,
    resolved: false,
    authorId: input.authorId ?? null,
    authorName: input.authorName ?? null,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(res.lastInsertRowid)

  pushActivityLog({
    dramaId: sub.dramaId,
    episodeId: sub.episodeId,
    submissionId: sub.id,
    actorId: input.authorId,
    actorName: input.authorName,
    action: parentId ? 'comment_reply' : 'comment_create',
    detail: body.slice(0, 120),
  })
  if (sub.uploadedBy && sub.uploadedBy !== input.authorId) {
    pushNotification({
      userId: sub.uploadedBy,
      dramaId: sub.dramaId,
      episodeId: sub.episodeId,
      submissionId: sub.id,
      type: 'comment',
      title: parentId ? '收到审片回复' : '收到新批注',
      body: body.slice(0, 160) || '有新的圈点批注',
      path: `/review/${sub.dramaId}/${sub.episodeId}`,
    })
  }

  return listReviewComments(input.submissionId).find(c => c.id === id)!
}

export function setReviewCommentResolved(commentId: number, resolved: boolean) {
  const [row] = db.select().from(schema.episodeReviewComments)
    .where(and(
      eq(schema.episodeReviewComments.id, commentId),
      isNull(schema.episodeReviewComments.deletedAt),
    ))
    .all()
  if (!row) throw new Error('批注不存在')
  db.update(schema.episodeReviewComments).set({
    resolved: !!resolved,
    updatedAt: now(),
  }).where(eq(schema.episodeReviewComments.id, commentId)).run()
  return listReviewComments(row.submissionId).find(c => c.id === commentId)!
}

export function softDeleteReviewComment(commentId: number) {
  const [row] = db.select().from(schema.episodeReviewComments)
    .where(and(
      eq(schema.episodeReviewComments.id, commentId),
      isNull(schema.episodeReviewComments.deletedAt),
    ))
    .all()
  if (!row) throw new Error('批注不存在')
  const ts = now()
  db.update(schema.episodeReviewComments).set({
    deletedAt: ts,
    updatedAt: ts,
  }).where(eq(schema.episodeReviewComments.id, commentId)).run()
  return { deleted: true, id: commentId }
}

export function getEpisodeReviewBundle(dramaId: number, episodeId: number) {
  const [drama] = db.select().from(schema.dramas)
    .where(and(eq(schema.dramas.id, dramaId), isNull(schema.dramas.deletedAt)))
    .all()
  if (!drama) throw new Error('项目不存在')

  const [ep] = db.select().from(schema.episodes)
    .where(and(
      eq(schema.episodes.id, episodeId),
      eq(schema.episodes.dramaId, dramaId),
      isNull(schema.episodes.deletedAt),
    ))
    .all()
  if (!ep) throw new Error('分集不存在')

  const system = listSystemShotsForEpisode(episodeId)
  const submissions = listSubmissionsForEpisode(episodeId)
  const latest = submissions[0] || null
  const comments = latest ? listReviewComments(latest.id) : []

  return {
    drama: { id: drama.id, title: drama.title },
    episode: {
      id: ep.id,
      episode_number: ep.episodeNumber,
      title: ep.title,
    },
    system_shots: system.shots,
    system_shot_count: system.system_shot_count,
    shot_count: system.shot_count,
    has_system_shots: system.has_system_shots,
    system_shots_hint: system.has_system_shots
      ? null
      : '本集暂无系统生成素材（仅供对照，不参与审片）',
    submissions,
    latest_submission: latest,
    comments,
    statuses: ensureDramaStatusDefs(dramaId),
    comment_tags: listCommentTags(dramaId),
    settings: getReviewDramaSettings(dramaId),
  }
}

function newShareToken() {
  return randomBytes(18).toString('base64url')
}

function mapShare(row: typeof schema.episodeReviewShares.$inferSelect) {
  return {
    id: row.id,
    token: row.token,
    drama_id: row.dramaId,
    episode_id: row.episodeId,
    submission_id: row.submissionId,
    package_id: row.packageId ?? null,
    permission: row.permission as ReviewSharePermission,
    title: row.title,
    has_password: !!row.passwordHash,
    allow_download: row.allowDownload !== false,
    enable_watermark: !!row.enableWatermark,
    watermark_text: row.watermarkText || null,
    enable_autoplay: !!row.enableAutoplay,
    max_view_count: row.maxViewCount ?? null,
    view_count: Number(row.viewCount) || 0,
    created_by: row.createdBy,
    created_by_name: row.createdByName,
    expires_at: row.expiresAt,
    revoked_at: row.revokedAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    path: `/s/${row.token}`,
  }
}

function assertShareActive(row: typeof schema.episodeReviewShares.$inferSelect) {
  if (row.revokedAt) throw new Error('分享链接已失效')
  if (row.expiresAt) {
    const exp = Date.parse(row.expiresAt)
    if (Number.isFinite(exp) && exp < Date.now()) throw new Error('分享链接已过期')
  }
  if (row.maxViewCount != null && Number(row.maxViewCount) > 0 && Number(row.viewCount) >= Number(row.maxViewCount)) {
    throw new Error('分享链接浏览次数已达上限')
  }
}

export function createReviewShare(input: {
  submissionId: number
  permission?: ReviewSharePermission | string | null
  expiresDays?: number | null
  title?: string | null
  password?: string | null
  allowDownload?: boolean | null
  enableWatermark?: boolean | null
  watermarkText?: string | null
  enableAutoplay?: boolean | null
  maxViewCount?: number | null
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

  const permission: ReviewSharePermission = input.permission === 'view' ? 'view' : 'comment'
  const days = input.expiresDays != null ? Number(input.expiresDays) : null
  let expiresAt: string | null = null
  if (days != null && Number.isFinite(days) && days > 0) {
    expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
  }

  const password = String(input.password || '').trim()
  const maxView = input.maxViewCount != null ? Number(input.maxViewCount) : null
  const ts = now()
  const token = newShareToken()
  const res = db.insert(schema.episodeReviewShares).values({
    token,
    dramaId: sub.dramaId,
    episodeId: sub.episodeId,
    submissionId: sub.id,
    permission,
    title: input.title?.trim() || sub.title || null,
    passwordHash: password ? hashSharePassword(password) : null,
    allowDownload: input.allowDownload !== false,
    enableWatermark: !!input.enableWatermark,
    watermarkText: input.watermarkText?.trim() || null,
    enableAutoplay: !!input.enableAutoplay,
    maxViewCount: maxView != null && Number.isFinite(maxView) && maxView > 0 ? Math.floor(maxView) : null,
    viewCount: 0,
    createdBy: input.createdBy ?? null,
    createdByName: input.createdByName ?? null,
    expiresAt,
    createdAt: ts,
    updatedAt: ts,
  }).run()

  const id = Number(res.lastInsertRowid)
  const [row] = db.select().from(schema.episodeReviewShares)
    .where(eq(schema.episodeReviewShares.id, id))
    .all()
  pushActivityLog({
    dramaId: sub.dramaId,
    episodeId: sub.episodeId,
    submissionId: sub.id,
    actorId: input.createdBy,
    actorName: input.createdByName,
    action: 'share_create',
    detail: token,
  })
  return mapShare(row!)
}

export function listReviewSharesForDrama(dramaId: number) {
  const rows = db.select().from(schema.episodeReviewShares)
    .where(and(
      eq(schema.episodeReviewShares.dramaId, dramaId),
      isNull(schema.episodeReviewShares.revokedAt),
    ))
    .orderBy(desc(schema.episodeReviewShares.id))
    .all()

  const episodeIds = [...new Set(rows.map(r => r.episodeId))]
  const submissionIds = [...new Set(rows.map(r => r.submissionId))]
  const episodes = episodeIds.length
    ? db.select().from(schema.episodes).where(inArray(schema.episodes.id, episodeIds)).all()
    : []
  const submissions = submissionIds.length
    ? db.select().from(schema.episodeReviewSubmissions).where(inArray(schema.episodeReviewSubmissions.id, submissionIds)).all()
    : []
  const epMap = new Map(episodes.map(e => [e.id, e]))
  const subMap = new Map(submissions.map(s => [s.id, s]))

  return rows.map(row => {
    const ep = epMap.get(row.episodeId)
    const sub = subMap.get(row.submissionId)
    const expired = !!(row.expiresAt && Number.isFinite(Date.parse(row.expiresAt)) && Date.parse(row.expiresAt) < Date.now())
    return {
      ...mapShare(row),
      expired,
      episode_number: ep?.episodeNumber ?? null,
      submission_version: sub?.version ?? null,
      submission_title: sub?.title ?? null,
      submission_status: sub?.status ?? null,
      submission_deleted: !!sub?.deletedAt,
    }
  })
}

export function revokeReviewShare(shareId: number) {
  const [row] = db.select().from(schema.episodeReviewShares)
    .where(eq(schema.episodeReviewShares.id, shareId))
    .all()
  if (!row) throw new Error('分享不存在')
  if (row.revokedAt) return mapShare(row)
  const ts = now()
  db.update(schema.episodeReviewShares).set({
    revokedAt: ts,
    updatedAt: ts,
  }).where(eq(schema.episodeReviewShares.id, shareId)).run()
  const [updated] = db.select().from(schema.episodeReviewShares)
    .where(eq(schema.episodeReviewShares.id, shareId))
    .all()
  return mapShare(updated!)
}

export function getPublicReviewByToken(token: string, opts?: { password?: string | null; bumpView?: boolean }) {
  const raw = String(token || '').trim()
  if (!raw) throw new Error('无效分享链接')
  const [share] = db.select().from(schema.episodeReviewShares)
    .where(eq(schema.episodeReviewShares.token, raw))
    .all()
  if (!share) throw new Error('分享不存在或已失效')
  assertShareActive(share)

  const needsPassword = !!share.passwordHash
  const unlocked = !needsPassword || (
    !!opts?.password && hashSharePassword(String(opts.password)) === share.passwordHash
  )
  if (needsPassword && !unlocked) {
    return {
      locked: true,
      share: {
        ...mapShare(share),
        token: share.token,
      },
      drama: null,
      episode: null,
      submission: null,
      comments: [],
      can_comment: false,
      allow_download: false,
    }
  }

  const [sub] = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.id, share.submissionId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .all()
  if (!sub) throw new Error('成片版本已删除')

  const [drama] = db.select().from(schema.dramas)
    .where(and(eq(schema.dramas.id, share.dramaId), isNull(schema.dramas.deletedAt)))
    .all()
  if (!drama) throw new Error('项目不存在')

  const [ep] = db.select().from(schema.episodes)
    .where(and(
      eq(schema.episodes.id, share.episodeId),
      eq(schema.episodes.dramaId, share.dramaId),
      isNull(schema.episodes.deletedAt),
    ))
    .all()
  if (!ep) throw new Error('分集不存在')

  if (opts?.bumpView !== false) {
    db.update(schema.episodeReviewShares).set({
      viewCount: (Number(share.viewCount) || 0) + 1,
      updatedAt: now(),
    }).where(eq(schema.episodeReviewShares.id, share.id)).run()
  }

  const system = listSystemShotsForEpisode(ep.id)
  const submission = mapSubmission(sub)
  const settings = getReviewDramaSettings(share.dramaId)
  const shareMapped = mapShare({
    ...share,
    viewCount: (Number(share.viewCount) || 0) + (opts?.bumpView === false ? 0 : 1),
  })

  return {
    locked: false,
    share: shareMapped,
    drama: { id: drama.id, title: drama.title, brand_name: settings.brand_name, brand_logo: settings.brand_logo },
    episode: {
      id: ep.id,
      episode_number: ep.episodeNumber,
      title: ep.title,
    },
    submission,
    comments: listReviewComments(sub.id, { includeExternal: true }),
    system_shots: system.shots,
    system_shot_count: system.system_shot_count,
    shot_count: system.shot_count,
    has_system_shots: system.has_system_shots,
    can_comment: share.permission === 'comment',
    allow_download: share.allowDownload !== false,
    watermark_text: share.enableWatermark
      ? (share.watermarkText || settings.brand_name || drama.title || '审片水印')
      : null,
    enable_autoplay: !!share.enableAutoplay,
  }
}

export function createPublicReviewComment(input: {
  token: string
  timeSec: number
  body: string
  drawingJson?: string | null
  authorName?: string | null
  password?: string | null
  parentId?: number | null
}) {
  const bundle = getPublicReviewByToken(input.token, { password: input.password, bumpView: false })
  if (bundle.locked) throw new Error('请先输入分享密码')
  if (!bundle.can_comment || !bundle.submission) throw new Error('此分享仅可查看，不可批注')
  const name = String(input.authorName || '').trim() || '访客'
  return createReviewComment({
    submissionId: bundle.submission.id,
    timeSec: input.timeSec,
    body: input.body,
    drawingJson: input.drawingJson,
    parentId: input.parentId,
    visibility: 'external',
    authorId: null,
    authorName: name.slice(0, 40),
  })
}

export function listCommentTags(dramaId: number) {
  return db.select().from(schema.reviewCommentTags)
    .where(eq(schema.reviewCommentTags.dramaId, dramaId))
    .orderBy(schema.reviewCommentTags.id)
    .all()
    .map(r => ({
      id: r.id,
      drama_id: r.dramaId,
      name: r.name,
      color: r.color,
      created_at: r.createdAt,
    }))
}

export function createCommentTag(dramaId: number, name: string, color?: string | null) {
  const label = String(name || '').trim()
  if (!label) throw new Error('标签名不能为空')
  const ts = now()
  const res = db.insert(schema.reviewCommentTags).values({
    dramaId,
    name: label.slice(0, 40),
    color: color?.trim() || '#7b61ff',
    createdAt: ts,
  }).run()
  return listCommentTags(dramaId).find(t => t.id === Number(res.lastInsertRowid))!
}

export function deleteCommentTag(tagId: number) {
  const [row] = db.select().from(schema.reviewCommentTags)
    .where(eq(schema.reviewCommentTags.id, tagId))
    .all()
  if (!row) throw new Error('标签不存在')
  db.delete(schema.reviewCommentTags).where(eq(schema.reviewCommentTags.id, tagId)).run()
  return { deleted: true, id: tagId }
}

export function createStatusDef(dramaId: number, input: { key?: string; label: string; color?: string | null }) {
  ensureDramaStatusDefs(dramaId)
  const label = String(input.label || '').trim()
  if (!label) throw new Error('状态名称不能为空')
  const key = String(input.key || label)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\u4e00-\u9fa5]+/g, '_')
    .slice(0, 40) || `status_${Date.now()}`
  const existing = db.select().from(schema.reviewStatusDefs)
    .where(and(eq(schema.reviewStatusDefs.dramaId, dramaId), eq(schema.reviewStatusDefs.key, key)))
    .all()[0]
  if (existing) throw new Error('状态 key 已存在')
  const maxSort = db.select().from(schema.reviewStatusDefs)
    .where(eq(schema.reviewStatusDefs.dramaId, dramaId))
    .all()
    .reduce((m, r) => Math.max(m, r.sortOrder || 0), 0)
  db.insert(schema.reviewStatusDefs).values({
    dramaId,
    key,
    label,
    color: input.color?.trim() || '#94a3b8',
    sortOrder: maxSort + 10,
    isBuiltin: false,
    createdAt: now(),
  }).run()
  return ensureDramaStatusDefs(dramaId)
}

export function deleteStatusDef(dramaId: number, key: string) {
  const [row] = db.select().from(schema.reviewStatusDefs)
    .where(and(eq(schema.reviewStatusDefs.dramaId, dramaId), eq(schema.reviewStatusDefs.key, key)))
    .all()
  if (!row) throw new Error('状态不存在')
  if (row.isBuiltin || ['pending', 'approved', 'rejected'].includes(row.key)) {
    throw new Error('内置状态不可删除')
  }
  db.delete(schema.reviewStatusDefs)
    .where(eq(schema.reviewStatusDefs.id, row.id))
    .run()
  return ensureDramaStatusDefs(dramaId)
}

export function exportSubmissionComments(submissionId: number, format: 'csv' | 'json' | 'html' = 'csv') {
  const [sub] = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      eq(schema.episodeReviewSubmissions.id, submissionId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .all()
  if (!sub) throw new Error('审片版本不存在')
  const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, sub.episodeId)).all()
  const comments = listReviewComments(submissionId, { includeExternal: true })
  const rows = comments.map(c => ({
    id: c.id,
    parent_id: c.parent_id,
    time_sec: c.time_sec,
    time_label: formatTimecode(c.time_sec),
    author: c.author_name || '',
    visibility: c.visibility,
    tags: (c.tags || []).join('|'),
    body: c.body,
    resolved: c.resolved ? 'yes' : 'no',
    has_drawing: c.drawing_json ? 'yes' : 'no',
    created_at: c.created_at,
  }))
  const meta = {
    drama_id: sub.dramaId,
    episode_id: sub.episodeId,
    episode_number: ep?.episodeNumber ?? null,
    submission_id: sub.id,
    version: sub.version,
    status: sub.status,
    exported_at: now(),
    count: rows.length,
  }
  if (format === 'json') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename: `review-comments-v${sub.version}.json`,
      body: JSON.stringify({ meta, items: rows }, null, 2),
    }
  }
  if (format === 'html') {
    const tr = rows.map(r => `<tr>
      <td>${escapeHtml(r.time_label)}</td>
      <td>${escapeHtml(r.author)}</td>
      <td>${escapeHtml(r.visibility)}</td>
      <td>${escapeHtml(r.tags)}</td>
      <td>${escapeHtml(r.body)}</td>
      <td>${r.resolved}</td>
    </tr>`).join('\n')
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>审片意见导出</title>
<style>body{font-family:sans-serif;padding:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:8px;font-size:13px}th{background:#f5f5f5}</style>
</head><body>
<h1>审片意见导出</h1>
<p>第${meta.episode_number || '?'}集 · v${meta.version} · ${meta.status} · ${meta.count} 条</p>
<table><thead><tr><th>时间点</th><th>作者</th><th>可见性</th><th>标签</th><th>内容</th><th>已解决</th></tr></thead>
<tbody>${tr}</tbody></table>
<script>window.onload=()=>window.print()</script>
</body></html>`
    return {
      contentType: 'text/html; charset=utf-8',
      filename: `review-comments-v${sub.version}.html`,
      body: html,
    }
  }
  const header = ['time_label', 'author', 'visibility', 'tags', 'body', 'resolved', 'has_drawing', 'created_at']
  const lines = [header.join(',')]
  for (const r of rows) {
    lines.push(header.map(k => csvEscape((r as any)[k])).join(','))
  }
  return {
    contentType: 'text/csv; charset=utf-8',
    filename: `review-comments-v${sub.version}.csv`,
    body: `\uFEFF${lines.join('\n')}`,
  }
}

function formatTimecode(sec: number) {
  const s = Math.max(0, Math.floor(Number(sec) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
  return `${m}:${String(ss).padStart(2, '0')}`
}

function csvEscape(v: any) {
  const s = String(v ?? '')
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function escapeHtml(s: string) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function listReviewNotifications(userId: number, limit = 50) {
  return db.select().from(schema.reviewNotifications)
    .where(eq(schema.reviewNotifications.userId, userId))
    .orderBy(desc(schema.reviewNotifications.id))
    .limit(Math.min(200, Math.max(1, limit)))
    .all()
    .map(r => ({
      id: r.id,
      type: r.type,
      title: r.title,
      body: r.body,
      path: r.path,
      drama_id: r.dramaId,
      episode_id: r.episodeId,
      submission_id: r.submissionId,
      read_at: r.readAt,
      created_at: r.createdAt,
    }))
}

export function markReviewNotificationsRead(userId: number, ids?: number[] | null) {
  const ts = now()
  const rows = db.select().from(schema.reviewNotifications)
    .where(eq(schema.reviewNotifications.userId, userId))
    .all()
    .filter(r => !r.readAt && (!ids?.length || ids.includes(r.id)))
  for (const r of rows) {
    db.update(schema.reviewNotifications).set({ readAt: ts })
      .where(eq(schema.reviewNotifications.id, r.id))
      .run()
  }
  return { updated: rows.length }
}

export function listActivityLogs(dramaId: number, limit = 80) {
  return db.select().from(schema.reviewActivityLogs)
    .where(eq(schema.reviewActivityLogs.dramaId, dramaId))
    .orderBy(desc(schema.reviewActivityLogs.id))
    .limit(Math.min(200, Math.max(1, limit)))
    .all()
    .map(r => ({
      id: r.id,
      drama_id: r.dramaId,
      episode_id: r.episodeId,
      submission_id: r.submissionId,
      actor_id: r.actorId,
      actor_name: r.actorName,
      action: r.action,
      detail: r.detail,
      created_at: r.createdAt,
    }))
}

export function createReviewPackage(input: {
  dramaId: number
  title: string
  note?: string | null
  submissionIds: number[]
  createdBy?: number | null
  createdByName?: string | null
}) {
  const title = String(input.title || '').trim()
  if (!title) throw new Error('请填写审片包名称')
  const ids = [...new Set((input.submissionIds || []).map(Number).filter(n => n > 0))]
  if (!ids.length) throw new Error('请选择至少一个成片版本')
  const subs = db.select().from(schema.episodeReviewSubmissions)
    .where(and(
      inArray(schema.episodeReviewSubmissions.id, ids),
      eq(schema.episodeReviewSubmissions.dramaId, input.dramaId),
      isNull(schema.episodeReviewSubmissions.deletedAt),
    ))
    .all()
  if (subs.length !== ids.length) throw new Error('存在无效成片版本')
  const ts = now()
  const res = db.insert(schema.episodeReviewPackages).values({
    dramaId: input.dramaId,
    title,
    note: input.note?.trim() || null,
    createdBy: input.createdBy ?? null,
    createdByName: input.createdByName ?? null,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const packageId = Number(res.lastInsertRowid)
  ids.forEach((sid, idx) => {
    db.insert(schema.episodeReviewPackageItems).values({
      packageId,
      submissionId: sid,
      rank: idx,
      createdAt: ts,
    }).run()
    db.update(schema.episodeReviewSubmissions).set({
      packageId,
      updatedAt: ts,
    }).where(eq(schema.episodeReviewSubmissions.id, sid)).run()
  })
  return getReviewPackage(packageId)!
}

export function listReviewPackages(dramaId: number) {
  const pkgs = db.select().from(schema.episodeReviewPackages)
    .where(and(
      eq(schema.episodeReviewPackages.dramaId, dramaId),
      isNull(schema.episodeReviewPackages.deletedAt),
    ))
    .orderBy(desc(schema.episodeReviewPackages.id))
    .all()
  return pkgs.map(p => getReviewPackage(p.id)!).filter(Boolean)
}

export function getReviewPackage(packageId: number) {
  const [pkg] = db.select().from(schema.episodeReviewPackages)
    .where(and(
      eq(schema.episodeReviewPackages.id, packageId),
      isNull(schema.episodeReviewPackages.deletedAt),
    ))
    .all()
  if (!pkg) return null
  const items = db.select().from(schema.episodeReviewPackageItems)
    .where(eq(schema.episodeReviewPackageItems.packageId, packageId))
    .orderBy(schema.episodeReviewPackageItems.rank, schema.episodeReviewPackageItems.id)
    .all()
  const subIds = items.map(i => i.submissionId)
  const subs = subIds.length
    ? db.select().from(schema.episodeReviewSubmissions).where(inArray(schema.episodeReviewSubmissions.id, subIds)).all()
    : []
  const subMap = new Map(subs.map(s => [s.id, s]))
  const episodeIds = [...new Set(subs.map(s => s.episodeId))]
  const episodes = episodeIds.length
    ? db.select().from(schema.episodes).where(inArray(schema.episodes.id, episodeIds)).all()
    : []
  const epMap = new Map(episodes.map(e => [e.id, e]))
  return {
    id: pkg.id,
    drama_id: pkg.dramaId,
    title: pkg.title,
    note: pkg.note,
    created_by: pkg.createdBy,
    created_by_name: pkg.createdByName,
    created_at: pkg.createdAt,
    updated_at: pkg.updatedAt,
    item_count: items.length,
    items: items.map(it => {
      const sub = subMap.get(it.submissionId)
      const ep = sub ? epMap.get(sub.episodeId) : null
      return {
        id: it.id,
        rank: it.rank,
        submission: sub ? mapSubmission(sub) : null,
        episode_number: ep?.episodeNumber ?? null,
        episode_title: ep?.title ?? null,
      }
    }),
  }
}

export function softDeleteReviewPackage(packageId: number) {
  const [pkg] = db.select().from(schema.episodeReviewPackages)
    .where(and(
      eq(schema.episodeReviewPackages.id, packageId),
      isNull(schema.episodeReviewPackages.deletedAt),
    ))
    .all()
  if (!pkg) throw new Error('审片包不存在')
  const ts = now()
  db.update(schema.episodeReviewPackages).set({
    deletedAt: ts,
    updatedAt: ts,
  }).where(eq(schema.episodeReviewPackages.id, packageId)).run()
  return { deleted: true, id: packageId }
}

/**
 * 反查审片子资源所属的项目 id，用于权限校验。
 * kind: submission | comment | package | share | flow_template | flow_instance
 * 查不到归属返回 null（调用方决定后续处理）。
 */
export function getReviewResourceDramaId(
  kind: 'submission' | 'comment' | 'comment_tag' | 'package' | 'share' | 'flow_template' | 'flow_instance' | 'flow_task',
  resourceId: number,
): number | null {
  if (kind === 'submission') {
    const [row] = db.select({ dramaId: schema.episodeReviewSubmissions.dramaId })
      .from(schema.episodeReviewSubmissions)
      .where(eq(schema.episodeReviewSubmissions.id, resourceId))
      .all()
    return row?.dramaId ?? null
  }
  if (kind === 'comment') {
    const [row] = db.select({ submissionId: schema.episodeReviewComments.submissionId })
      .from(schema.episodeReviewComments)
      .where(eq(schema.episodeReviewComments.id, resourceId))
      .all()
    if (!row) return null
    return getReviewResourceDramaId('submission', row.submissionId)
  }
  if (kind === 'comment_tag') {
    const [row] = db.select({ dramaId: schema.reviewCommentTags.dramaId })
      .from(schema.reviewCommentTags)
      .where(eq(schema.reviewCommentTags.id, resourceId))
      .all()
    return row?.dramaId ?? null
  }
  if (kind === 'package') {
    const [row] = db.select({ dramaId: schema.episodeReviewPackages.dramaId })
      .from(schema.episodeReviewPackages)
      .where(eq(schema.episodeReviewPackages.id, resourceId))
      .all()
    return row?.dramaId ?? null
  }
  if (kind === 'share') {
    const [row] = db.select({ submissionId: schema.episodeReviewShares.submissionId })
      .from(schema.episodeReviewShares)
      .where(eq(schema.episodeReviewShares.id, resourceId))
      .all()
    if (!row) return null
    return getReviewResourceDramaId('submission', row.submissionId)
  }
  if (kind === 'flow_template') {
    const [row] = db.select({ dramaId: schema.reviewFlowTemplates.dramaId })
      .from(schema.reviewFlowTemplates)
      .where(eq(schema.reviewFlowTemplates.id, resourceId))
      .all()
    return row?.dramaId ?? null
  }
  if (kind === 'flow_instance') {
    const [row] = db.select({ dramaId: schema.reviewFlowInstances.dramaId })
      .from(schema.reviewFlowInstances)
      .where(eq(schema.reviewFlowInstances.id, resourceId))
      .all()
    return row?.dramaId ?? null
  }
  if (kind === 'flow_task') {
    const [row] = db.select({ dramaId: schema.reviewFlowTasks.dramaId })
      .from(schema.reviewFlowTasks)
      .where(eq(schema.reviewFlowTasks.id, resourceId))
      .all()
    return row?.dramaId ?? null
  }
  return null
}
