import { db, schema, sqlite } from '../db/index.js'
import { and, desc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import { toSnakeCase } from '../utils/transform.js'
import { resolveDisplayMediaUrl, resolveDisplayMediaUrls } from '../utils/media-display-url.js'
import { thumbPathForSource } from '../utils/thumbnail.js'
import { listActiveTeamVisibleDramaIds, userCanAccessDrama } from './drama-shares.js'
import type { AuthUser } from '../middleware/auth.js'
import { sanitizeUserFacingProviderError } from '../utils/provider-error-sanitize.js'
import { sanitizeUserFacingLocalPath, sanitizeUserFacingMediaUrl } from '../utils/user-facing-media-url.js'
import { canViewAllImageStudio } from '../utils/image-studio-access.js'
import { getTeamMemberUserIdsExcludingPlatformAdmins } from './team-audit.js'
import { resolveJimengAccountFromStyle } from '../utils/jimeng-web-video-options.js'
import {
  redactOthersGenerationMeta,
  viewerMustRedactOthersGenerationMeta,
} from '../utils/generation-public-redact.js'

function parseSizeAspectRatio(size?: string | null): string {
  const raw = String(size || '').trim()
  if (raw === '1920x1080') return '16:9'
  if (raw === '1080x1920') return '9:16'
  const match = /^(\d+)\s*x\s*(\d+)$/i.exec(raw)
  if (match) {
    const w = Number(match[1])
    const h = Number(match[2])
    if (w > h) return '16:9'
    if (h > w) return '9:16'
  }
  return '16:9'
}

/** 列表接口只返回路径（避免逐条 OSS 签名） */
function parseReferenceImages(raw?: string | null) {
  if (!raw?.trim()) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(item => String(item || '').trim())
      .filter(Boolean)
      .map(path => ({ path }))
  } catch {
    return []
  }
}

export interface ImageLedgerQuery {
  user: AuthUser
  activeTeamId?: number | null
  dramaId?: number
  episodeId?: number
  status?: string
  keyword?: string
  limit?: number
  offset?: number
  mineOnly?: boolean
  studioOnly?: boolean
  userId?: number
  /** 仅管理员后台「生图记录」页开启；普通图片工作台勿传 */
  includeJimengAccount?: boolean
  /** 模型过滤：精确匹配，或 'dream' / 'dream5.0-pro' 表示即梦生图 */
  model?: string
}

function buildImageOwnerMaps() {
  const creditTxUser = new Map<number, number>()
  for (const tx of db.select({
    id: schema.creditTransactions.id,
    userId: schema.creditTransactions.userId,
  }).from(schema.creditTransactions).all()) {
    creditTxUser.set(tx.id, tx.userId)
  }

  const generationOwner = new Map<number, number>()
  for (const action of ['image.generate', 'image.generate.canvas'] as const) {
    for (const log of db.select().from(schema.activityLogs)
      .where(eq(schema.activityLogs.action, action)).all()) {
      if (!log.metadata) continue
      try {
        const meta = JSON.parse(log.metadata)
        const ids = Array.isArray(meta.generation_ids) ? meta.generation_ids : [meta.generation_id]
        for (const raw of ids) {
          const genId = Number(raw)
          if (Number.isFinite(genId) && genId > 0) {
            generationOwner.set(genId, log.userId)
          }
        }
      } catch { /* ignore */ }
    }
  }

  return { creditTxUser, generationOwner }
}

const OWNER_MAPS_TTL_MS = 60_000
let ownerMapsCache: { at: number; maps: ReturnType<typeof buildImageOwnerMaps> } | null = null

export function invalidateImageOwnerMapsCache() {
  ownerMapsCache = null
}

function getImageOwnerMaps() {
  const now = Date.now()
  if (ownerMapsCache && now - ownerMapsCache.at < OWNER_MAPS_TTL_MS) {
    return ownerMapsCache.maps
  }
  const maps = buildImageOwnerMaps()
  ownerMapsCache = { at: now, maps }
  return maps
}

function uniquePositiveIds(ids: Array<number | null | undefined>): number[] {
  return [...new Set(ids.filter((id): id is number => Number.isFinite(id as number) && (id as number) > 0))]
}

function resolveOwnerIdsForRows(rows: typeof schema.imageGenerations.$inferSelect[]): Map<number, number> {
  const out = new Map<number, number>()
  const uniqueTxIds = uniquePositiveIds(rows.map(row => row.creditTransactionId))
  if (uniqueTxIds.length) {
    const txs = db.select({
      id: schema.creditTransactions.id,
      userId: schema.creditTransactions.userId,
    }).from(schema.creditTransactions)
      .where(inArray(schema.creditTransactions.id, uniqueTxIds))
      .all()
    const txMap = new Map(txs.map(tx => [tx.id, tx.userId]))
    for (const row of rows) {
      if (!row.creditTransactionId) continue
      const uid = txMap.get(row.creditTransactionId)
      if (uid) out.set(row.id, uid)
    }
  }
  const unresolved = rows.filter(row => !out.has(row.id)).map(row => row.id)
  if (unresolved.length) {
    const placeholders = unresolved.map(() => '?').join(',')
    const logs = sqlite.prepare(`
      SELECT user_id AS userId, CAST(json_extract(metadata, '$.generation_id') AS INTEGER) AS generationId
      FROM activity_logs
      WHERE action IN ('image.generate', 'image.generate.canvas')
        AND CAST(json_extract(metadata, '$.generation_id') AS INTEGER) IN (${placeholders})
    `).all(...unresolved) as Array<{ userId: number; generationId: number }>
    for (const log of logs) {
      if (log.generationId && log.userId && !out.has(log.generationId)) {
        out.set(log.generationId, log.userId)
      }
    }
  }
  return out
}

function buildUserMap(userIds: number[]) {
  if (!userIds.length) return new Map<number, typeof schema.users.$inferSelect>()
  return new Map(
    db.select().from(schema.users).where(inArray(schema.users.id, userIds)).all()
      .map(u => [u.id, u]),
  )
}

function resolveOperatorFields(
  row: typeof schema.imageGenerations.$inferSelect,
  ownerIds: Map<number, number>,
  userMap: Map<number, typeof schema.users.$inferSelect>,
) {
  const ownerUserId = ownerIds.get(row.id) || null
  const owner = ownerUserId ? userMap.get(ownerUserId) : null
  return {
    operator_id: ownerUserId,
    operator_name: owner?.displayName || owner?.username || null,
    username: owner?.username || null,
    display_name: owner?.displayName || owner?.username || null,
  }
}

function resolveImageOwnerUserId(
  row: typeof schema.imageGenerations.$inferSelect,
  maps: ReturnType<typeof buildImageOwnerMaps>,
): number | null {
  if (row.creditTransactionId) {
    const fromTx = maps.creditTxUser.get(row.creditTransactionId)
    if (fromTx) return fromTx
  }
  return maps.generationOwner.get(row.id) ?? null
}

function buildAccessibleDramaIds(user: AuthUser, activeTeamId: number | null | undefined): Set<number> {
  return listActiveTeamVisibleDramaIds(user, activeTeamId)
}

function warmMissingThumbnails(rows: typeof schema.imageGenerations.$inferSelect[]) {
  void (async () => {
    const { ensureThumbnail } = await import('../utils/thumbnail.js')
    for (const row of rows) {
      if (row.status !== 'completed' || !row.localPath) continue
      try {
        await ensureThumbnail(row.localPath)
      } catch {
        /* ignore */
      }
    }
  })()
}

function buildImageOwnerFilterCondition(userIds: number[]): SQL {
  const ids = uniquePositiveIds(userIds)
  if (!ids.length) return sql`0 = 1`
  // 优先走 credit_transaction_id IN (...user txs)，可用索引；仅无扣费记录时才扫 activity_logs
  if (ids.length === 1) {
    const targetUserId = ids[0]
    return sql`(
      ${schema.imageGenerations.creditTransactionId} IN (
        SELECT id FROM credit_transactions WHERE user_id = ${targetUserId}
      )
      OR (
        ${schema.imageGenerations.creditTransactionId} IS NULL
        AND ${schema.imageGenerations.id} IN (
          SELECT CAST(json_extract(al.metadata, '$.generation_id') AS INTEGER)
          FROM activity_logs al
          WHERE al.action IN ('image.generate', 'image.generate.canvas')
            AND al.user_id = ${targetUserId}
            AND json_extract(al.metadata, '$.generation_id') IS NOT NULL
        )
      )
    )`
  }
  const idList = sql.join(ids.map(id => sql`${id}`), sql`, `)
  return sql`(
    ${schema.imageGenerations.creditTransactionId} IN (
      SELECT id FROM credit_transactions WHERE user_id IN (${idList})
    )
    OR (
      ${schema.imageGenerations.creditTransactionId} IS NULL
      AND ${schema.imageGenerations.id} IN (
        SELECT CAST(json_extract(al.metadata, '$.generation_id') AS INTEGER)
        FROM activity_logs al
        WHERE al.action IN ('image.generate', 'image.generate.canvas')
          AND al.user_id IN (${idList})
          AND json_extract(al.metadata, '$.generation_id') IS NOT NULL
      )
    )
  )`
}

function buildImageLedgerSqlConditions(
  query: ImageLedgerQuery,
  isAdminGlobalView: boolean,
): SQL[] {
  const conditions: SQL[] = []

  if (query.studioOnly) {
    conditions.push(or(
      isNull(schema.imageGenerations.storyboardId),
      eq(schema.imageGenerations.imageType, 'studio'),
    )!)
  }
  // 显式选了项目才按 drama_id 过滤。
  // 「查看全部」不要再用「可见剧本 ID」卡——工作室图大量 drama_id=null，
  // 否则同队成员互相看不见对方图（与视频 ledger 对齐：按团队成员归属）。
  if (query.dramaId) {
    conditions.push(eq(schema.imageGenerations.dramaId, query.dramaId))
  }
  if (query.status && query.status !== 'all') {
    if (query.status === 'processing') {
      conditions.push(or(
        eq(schema.imageGenerations.status, 'processing'),
        eq(schema.imageGenerations.status, 'pending'),
      )!)
    } else {
      conditions.push(eq(schema.imageGenerations.status, query.status))
    }
  }
  if (query.keyword?.trim()) {
    const kw = `%${query.keyword.trim().replace(/[%_]/g, '')}%`
    conditions.push(sql`lower(${schema.imageGenerations.prompt}) like lower(${kw})`)
  }
  if (query.model?.trim()) {
    const needle = query.model.trim().toLowerCase()
    if (needle === 'dream' || needle === 'dream5.0-pro' || needle === 'dream5.0 pro') {
      conditions.push(or(
        sql`lower(coalesce(${schema.imageGenerations.model}, '')) like '%dream5%'`,
        eq(schema.imageGenerations.provider, 'jimeng_web'),
      )!)
    } else {
      conditions.push(sql`lower(coalesce(${schema.imageGenerations.model}, '')) = ${needle}`)
    }
  }

  /**
   * 归属范围（与视频「只看本人 / 查看全部 / 指定成员」对齐）：
   * - 指定成员 / 只看本人：按积分归属
   * - 查看全部 + 有活跃团队：本团队非平台管理员成员的图
   * - 管理员全局查看：不限制操作者
   * - 其余：回退本人
   */
  const targetUserId = query.userId ?? (query.mineOnly ? query.user.id : null)
  if (targetUserId) {
    conditions.push(buildImageOwnerFilterCondition([targetUserId]))
  } else if (!isAdminGlobalView) {
    if (query.activeTeamId != null) {
      const memberIds = [...getTeamMemberUserIdsExcludingPlatformAdmins(query.activeTeamId)]
      if (query.user.role === 'admin' && !memberIds.includes(query.user.id)) {
        memberIds.push(query.user.id)
      }
      conditions.push(buildImageOwnerFilterCondition(memberIds))
    } else {
      conditions.push(buildImageOwnerFilterCondition([query.user.id]))
    }
  }

  if (query.episodeId && Number.isFinite(query.episodeId)) {
    conditions.push(sql`exists (
      select 1 from storyboards sb
      where sb.id = ${schema.imageGenerations.storyboardId}
        and sb.episode_id = ${query.episodeId}
    )`)
  }

  return conditions
}

function emptyImageLedgerResult(limit: number, offset: number) {
  return {
    items: [],
    stats: { total: 0, completed: 0, processing: 0, failed: 0 },
    pagination: { limit, offset, total: 0, has_more: false },
  }
}

export function listImageLedger(query: ImageLedgerQuery) {
  const limit = Math.min(Math.max(Number(query.limit || 30), 1), 100)
  const offset = Math.max(Number(query.offset || 0), 0)
  const isAdminGlobalView = canViewAllImageStudio(query.user) && (Boolean(query.userId) || !query.mineOnly)
  const accessibleDramaIds = buildAccessibleDramaIds(query.user, query.activeTeamId)

  if (query.dramaId && query.user.role !== 'admin' && !accessibleDramaIds.has(query.dramaId)) {
    return emptyImageLedgerResult(limit, offset)
  }

  const sqlConditions = buildImageLedgerSqlConditions(query, isAdminGlobalView)
  const where = sqlConditions.length ? and(...sqlConditions) : undefined

  // 翻页（offset>0）跳过全表 GROUP BY 统计，用 limit+1 判断 has_more，显著加快「加载更多」
  const needStats = offset === 0
  const stats = {
    total: 0,
    completed: 0,
    processing: 0,
    failed: 0,
  }

  if (needStats) {
    const statRows = db.select({
      status: schema.imageGenerations.status,
      n: sql<number>`count(*)`,
    }).from(schema.imageGenerations)
      .where(where)
      .groupBy(schema.imageGenerations.status)
      .all()

    for (const row of statRows) {
      const n = Number(row.n) || 0
      stats.total += n
      const status = String(row.status || '')
      if (status === 'completed') stats.completed += n
      else if (status === 'processing' || status === 'pending') stats.processing += n
      else if (status === 'failed') stats.failed += n
    }

    if (!stats.total) {
      return emptyImageLedgerResult(limit, offset)
    }
  }

  const fetchLimit = needStats ? limit : limit + 1
  const pageRaw = db.select().from(schema.imageGenerations)
    .where(where)
    .orderBy(
      desc(schema.imageGenerations.isPinned),
      sql`CASE WHEN ${schema.imageGenerations.isPinned} != 0 THEN ${schema.imageGenerations.pinnedAt} END DESC`,
      desc(schema.imageGenerations.createdAt),
      desc(schema.imageGenerations.id),
    )
    .limit(fetchLimit)
    .offset(offset)
    .all()

  const hasMore = needStats
    ? offset + limit < stats.total
    : pageRaw.length > limit
  const page = hasMore && !needStats ? pageRaw.slice(0, limit) : pageRaw.slice(0, limit)

  if (!needStats) {
    stats.total = offset + page.length + (hasMore ? 1 : 0)
  }

  const storyboardIds = uniquePositiveIds(page.map(r => r.storyboardId))
  const storyboards = storyboardIds.length
    ? db.select().from(schema.storyboards).where(inArray(schema.storyboards.id, storyboardIds)).all()
    : []
  const sbMap = new Map(storyboards.map(sb => [sb.id, sb]))

  const episodeIds = uniquePositiveIds(storyboards.map(sb => sb.episodeId))
  const dramaIds = uniquePositiveIds(page.map(r => r.dramaId))

  const episodes = episodeIds.length
    ? db.select().from(schema.episodes).where(inArray(schema.episodes.id, episodeIds)).all().filter(e => !e.deletedAt)
    : []
  const epMap = new Map(episodes.map(e => [e.id, e]))

  const dramas = dramaIds.length
    ? db.select().from(schema.dramas).where(inArray(schema.dramas.id, dramaIds)).all().filter(d => !d.deletedAt)
    : []
  const dramaMap = new Map(dramas.map(d => [d.id, d]))

  const ownerIds = resolveOwnerIdsForRows(page)
  const userMap = buildUserMap(uniquePositiveIds([...ownerIds.values()]))

  const mediaPaths: string[] = []
  for (const row of page) {
    const rawImage = row.localPath || row.imageUrl
    if (rawImage) {
      mediaPaths.push(rawImage)
      const thumb = thumbPathForSource(rawImage)
      if (thumb) mediaPaths.push(thumb)
    }
  }
  const displayByPath = resolveDisplayMediaUrls(mediaPaths, { skipLocalStat: true })

  const revealJimengAccount = query.includeJimengAccount === true && query.user?.role === 'admin'
  const redactOthers = viewerMustRedactOthersGenerationMeta(query.user, {
    activeTeamId: query.activeTeamId,
  })
  const items = page.map((row) => {
    const sb = row.storyboardId ? sbMap.get(row.storyboardId) : null
    const ep = sb ? epMap.get(sb.episodeId) : null
    const drama = row.dramaId ? dramaMap.get(row.dramaId) : null
    const rawImage = row.localPath || row.imageUrl
    const thumbPath = rawImage ? thumbPathForSource(rawImage) : null
    const displayImage = rawImage
      ? (displayByPath[normalizeLedgerPath(rawImage)] || resolveDisplayMediaUrl(rawImage))
      : null
    const displayThumb = thumbPath
      ? (displayByPath[normalizeLedgerPath(thumbPath)] || null)
      : null
    const operator = resolveOperatorFields(row, ownerIds, userMap)
    const ownerUserId = ownerIds.get(row.id) || null
    const jimengAccount = revealJimengAccount ? resolveJimengAccountFromStyle(row.style) : null
    const item = toSnakeCase({
      id: row.id,
      storyboard_id: row.storyboardId,
      drama_id: row.dramaId,
      provider: row.provider,
      model: row.model,
      prompt: row.prompt,
      status: row.status,
      task_id: row.taskId,
      error_msg: sanitizeUserFacingProviderError(row.errorMsg),
      size: row.size,
      aspect_ratio: parseSizeAspectRatio(row.size),
      image_type: row.imageType,
      reference_images: parseReferenceImages(row.referenceImages),
      is_manual: !row.storyboardId,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
      completed_at: row.completedAt,
      display_image_url: displayImage,
      thumb_path: thumbPath,
      display_thumbnail_url: displayThumb,
      image_url: sanitizeUserFacingMediaUrl(row.imageUrl),
      local_path: sanitizeUserFacingLocalPath(row.localPath),
      drama_title: drama?.title || null,
      episode_id: ep?.id || null,
      episode_number: ep?.episodeNumber || null,
      episode_title: ep?.title || null,
      storyboard_title: sb?.title || null,
      storyboard_number: sb?.storyboardNumber || null,
      storyboard_exists: !!sb,
      is_pinned: !!row.isPinned,
      pinned_at: row.pinnedAt || null,
      ...operator,
      ...(jimengAccount || {}),
    })
    if (redactOthers && ownerUserId !== query.user.id) {
      return redactOthersGenerationMeta(item as Record<string, unknown>)
    }
    return item
  })

  warmMissingThumbnails(page)

  return {
    items,
    stats,
    pagination: {
      limit,
      offset,
      total: stats.total,
      has_more: hasMore,
    },
  }
}

function normalizeLedgerPath(raw?: string | null): string {
  return String(raw || '').trim().replace(/^\/+/, '')
}

/** 单条图片访问：剧本权限或积分归属本人 */
export function userCanAccessImageRecord(
  row: typeof schema.imageGenerations.$inferSelect,
  user: AuthUser,
): boolean {
  if (user.role === 'admin') return true
  if (row.dramaId) {
    const [drama] = db.select().from(schema.dramas).where(eq(schema.dramas.id, row.dramaId)).all()
    if (drama && !drama.deletedAt && userCanAccessDrama(drama, user)) return true
  }
  return resolveImageOwnerUserId(row, getImageOwnerMaps()) === user.id
}

export function userCanMutateImageRecord(
  row: typeof schema.imageGenerations.$inferSelect,
  user: AuthUser,
): boolean {
  if (user.role === 'admin') return true
  return resolveImageOwnerUserId(row, getImageOwnerMaps()) === user.id
}
