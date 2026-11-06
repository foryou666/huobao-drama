import { db, schema, sqlite } from '../db/index.js'
import { and, desc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import { toSnakeCase } from '../utils/transform.js'
import { listActiveTeamVisibleDramaIds } from './drama-shares.js'
import type { AuthUser } from '../middleware/auth.js'
import { parseVideoContentRefs } from '../utils/seedance-content.js'
import { isS25SilentDiscountRefPath } from '../utils/s25-discount-ref.js'
import { buildDramaCertifiedAssetLocalPathMap, localImagePathFromCertifiedAssetUri } from './seedance-portrait.js'
import { sanitizeUserFacingProviderError } from '../utils/provider-error-sanitize.js'
import { videoPosterPathForSource } from '../utils/video-poster.js'
import {
  redactOthersGenerationMeta,
  viewerMustRedactOthersGenerationMeta,
} from '../utils/generation-public-redact.js'

type LedgerRefPath = { path: string; label: string | null; display_url?: string | null }

function mapContentRefsToPaths(
  refs: ReturnType<typeof parseVideoContentRefs>,
  assetLocalMap?: Map<string, string> | null,
): LedgerRefPath[] {
  return refs
    .map((ref) => {
      const path = String(ref.url || '').trim().replace(/^\/+/, '')
      return {
        path,
        label: ref.label || null,
        display_url: localImagePathFromCertifiedAssetUri(path, assetLocalMap),
      }
    })
    .filter(item => item.path)
}

/** 列表接口只返回路径（卡片展示走前端批量 resolve，避免逐条 OSS 签名） */
function parseReferenceImagePaths(row: {
  imageUrl?: string | null
  firstFrameUrl?: string | null
  lastFrameUrl?: string | null
  referenceImageUrls?: string | null
  referencePayload?: string | null
}, assetLocalMap?: Map<string, string> | null): LedgerRefPath[] {
  const contentRefs = parseVideoContentRefs(row.referencePayload)
    .filter(ref => ref.type === 'image' && ref.role !== 'first_frame' && ref.role !== 'last_frame')

  if (contentRefs.length) {
    return mapContentRefsToPaths(contentRefs, assetLocalMap)
  }

  const paths: string[] = []
  const push = (value?: string | null) => {
    const next = String(value || '').trim()
    if (!next || paths.includes(next)) return
    paths.push(next)
  }

  push(row.imageUrl)
  push(row.firstFrameUrl)
  push(row.lastFrameUrl)

  if (row.referenceImageUrls) {
    try {
      const parsed = JSON.parse(row.referenceImageUrls)
      if (Array.isArray(parsed)) parsed.forEach(item => push(String(item || '')))
    } catch { /* ignore */ }
  }

  return paths.map(path => ({
    path,
    label: null,
    display_url: localImagePathFromCertifiedAssetUri(path, assetLocalMap),
  }))
}

function parseReferenceVideoPaths(row: { referencePayload?: string | null }): LedgerRefPath[] {
  return mapContentRefsToPaths(
    parseVideoContentRefs(row.referencePayload)
      .filter(ref => ref.type === 'video' && !isS25SilentDiscountRefPath(ref.url)),
  )
}

function parseReferenceAudioPaths(row: { referencePayload?: string | null }): LedgerRefPath[] {
  return mapContentRefsToPaths(
    parseVideoContentRefs(row.referencePayload).filter(ref => ref.type === 'audio'),
  )
}

export interface VideoLedgerQuery {
  user: AuthUser
  activeTeamId?: number | null
  dramaId?: number
  episodeId?: number
  status?: string
  keyword?: string
  limit?: number
  offset?: number
  mineOnly?: boolean
  /** 指定成员（与 mineOnly 互斥，由路由校验团队权限） */
  userId?: number
  provider?: string
  /** 多 provider 筛选（优先于 provider） */
  providers?: string[]
  models?: string[]
  style?: string
  styleNot?: string
}

function uniquePositiveIds(ids: Array<number | null | undefined>): number[] {
  return [...new Set(ids.filter((id): id is number => Number.isFinite(id as number) && (id as number) > 0))]
}

function resolveOwnerIdsForRows(rows: typeof schema.videoGenerations.$inferSelect[]): Map<number, number> {
  const out = new Map<number, number>()
  const txIds: number[] = []
  for (const row of rows) {
    if (row.userId) {
      out.set(row.id, row.userId)
      continue
    }
    if (row.creditTransactionId) {
      txIds.push(row.creditTransactionId)
    }
  }
  const uniqueTxIds = uniquePositiveIds(txIds)
  if (uniqueTxIds.length) {
    const txs = db.select({
      id: schema.creditTransactions.id,
      userId: schema.creditTransactions.userId,
    }).from(schema.creditTransactions)
      .where(inArray(schema.creditTransactions.id, uniqueTxIds))
      .all()
    const txMap = new Map(txs.map(tx => [tx.id, tx.userId]))
    for (const row of rows) {
      if (out.has(row.id) || !row.creditTransactionId) continue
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
      WHERE action = 'video.generate'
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
  row: typeof schema.videoGenerations.$inferSelect,
  ownerIds: Map<number, number>,
  userMap: Map<number, typeof schema.users.$inferSelect>,
) {
  const ownerUserId = row.userId || ownerIds.get(row.id) || null
  const owner = ownerUserId ? userMap.get(ownerUserId) : null
  return {
    operator_id: ownerUserId,
    operator_name: owner?.displayName || owner?.username || null,
    username: owner?.username || null,
    display_name: owner?.displayName || owner?.username || null,
  }
}

function buildAccessibleDramaIds(user: AuthUser, activeTeamId: number | null | undefined): Set<number> {
  return listActiveTeamVisibleDramaIds(user, activeTeamId)
}

function buildLedgerSqlConditions(
  query: VideoLedgerQuery,
  accessibleDramaIds: Set<number>,
): SQL[] {
  const conditions: SQL[] = [
    isNull(schema.videoGenerations.deletedAt),
    // 一键复刻成片不进「生成视频」通道列表，避免泄漏复刻提示词
    sql`(${schema.videoGenerations.style} is null or ${schema.videoGenerations.style} != 'viral_remake')`,
  ]

  if (query.dramaId) {
    if (query.user.role !== 'admin' && !accessibleDramaIds.has(query.dramaId)) {
      conditions.push(sql`0 = 1`)
    } else {
      conditions.push(eq(schema.videoGenerations.dramaId, query.dramaId))
    }
  } else if (query.user.role !== 'admin' || query.activeTeamId != null) {
    const accessibleList = [...accessibleDramaIds]
    const targetUserId = query.userId ?? (query.mineOnly ? query.user.id : null)
    const unboundOwnerId = targetUserId || query.user.id
    const dramaMatch = accessibleList.length
      ? inArray(schema.videoGenerations.dramaId, accessibleList)
      : null
    // 无剧本记录不进团队「全部」，只给本人（或指定成员筛选）看，避免跨用户泄露
    const unboundOwn = and(
      isNull(schema.videoGenerations.dramaId),
      eq(schema.videoGenerations.userId, unboundOwnerId),
    )!
    if (dramaMatch && unboundOwn) {
      conditions.push(or(dramaMatch, unboundOwn)!)
    } else if (dramaMatch) {
      conditions.push(dramaMatch)
    } else if (unboundOwn) {
      conditions.push(unboundOwn)
    } else {
      conditions.push(sql`0 = 1`)
    }
  }

  const providers = (query.providers || [])
    .map(item => String(item || '').trim())
    .filter(Boolean)
  if (providers.length > 1) {
    conditions.push(inArray(schema.videoGenerations.provider, providers))
  } else if (providers.length === 1) {
    conditions.push(eq(schema.videoGenerations.provider, providers[0]))
  } else if (query.provider?.trim()) {
    conditions.push(eq(schema.videoGenerations.provider, query.provider.trim()))
  }
  if (query.status && query.status !== 'all') {
    if (query.status === 'processing') {
      conditions.push(or(
        eq(schema.videoGenerations.status, 'processing'),
        eq(schema.videoGenerations.status, 'pending'),
      )!)
    } else if (query.status === 'cancelled') {
      conditions.push(or(
        eq(schema.videoGenerations.status, 'cancelled'),
        eq(schema.videoGenerations.status, 'canceled'),
      )!)
    } else {
      conditions.push(eq(schema.videoGenerations.status, query.status))
    }
  }
  if (query.models?.length) {
    const allowed = query.models.map(item => item.trim()).filter(Boolean)
    if (allowed.length) {
      conditions.push(inArray(schema.videoGenerations.model, allowed))
    }
  }
  if (query.style) {
    conditions.push(eq(schema.videoGenerations.style, query.style))
  } else if (query.styleNot) {
    conditions.push(sql`(${schema.videoGenerations.style} is null or ${schema.videoGenerations.style} != ${query.styleNot})`)
  }
  if (query.keyword?.trim()) {
    const kw = `%${query.keyword.trim().replace(/[%_]/g, '')}%`
    conditions.push(sql`lower(${schema.videoGenerations.prompt}) like lower(${kw})`)
  }

  const targetUserId = query.userId ?? (query.mineOnly ? query.user.id : null)
  if (targetUserId) {
    conditions.push(sql`(
      ${schema.videoGenerations.userId} = ${targetUserId}
      or (
        ${schema.videoGenerations.userId} is null
        and exists (
          select 1 from credit_transactions ct
          where ct.id = ${schema.videoGenerations.creditTransactionId}
            and ct.user_id = ${targetUserId}
        )
      )
    )`)
  }

  if (query.episodeId && Number.isFinite(query.episodeId)) {
    conditions.push(sql`exists (
      select 1 from storyboards sb
      where sb.id = ${schema.videoGenerations.storyboardId}
        and sb.episode_id = ${query.episodeId}
    )`)
  }

  return conditions
}

function warmVideoPosters(rows: typeof schema.videoGenerations.$inferSelect[]) {
  void (async () => {
    const { ensureVideoPoster } = await import('../utils/video-poster.js')
    for (const row of rows) {
      if (row.status !== 'completed') continue
      const path = row.localPath || row.videoUrl
      if (!path) continue
      try {
        await ensureVideoPoster(path)
      } catch {
        /* ignore */
      }
    }
  })()
}

function emptyLedgerResult(limit: number, offset: number) {
  return {
    items: [],
    stats: { total: 0, completed: 0, processing: 0, failed: 0, cancelled: 0, expired: 0 },
    pagination: { limit, offset, total: 0, has_more: false },
  }
}

export function listVideoLedger(query: VideoLedgerQuery) {
  const limit = Math.min(Math.max(Number(query.limit || 30), 1), 100)
  const offset = Math.max(Number(query.offset || 0), 0)
  const accessibleDramaIds = buildAccessibleDramaIds(query.user, query.activeTeamId)
  const sqlConditions = buildLedgerSqlConditions(query, accessibleDramaIds)
  const where = and(...sqlConditions)

  const statRows = db.select({
    status: schema.videoGenerations.status,
    n: sql<number>`count(*)`,
  }).from(schema.videoGenerations)
    .where(where)
    .groupBy(schema.videoGenerations.status)
    .all()

  const stats = {
    total: 0,
    completed: 0,
    processing: 0,
    failed: 0,
    cancelled: 0,
    expired: 0,
  }
  for (const row of statRows) {
    const n = Number(row.n) || 0
    stats.total += n
    const status = String(row.status || '')
    if (status === 'completed') stats.completed += n
    else if (status === 'processing' || status === 'pending') stats.processing += n
    else if (status === 'failed') stats.failed += n
    else if (status === 'cancelled' || status === 'canceled') stats.cancelled += n
    else if (status === 'expired') stats.expired += n
  }

  if (!stats.total) {
    return emptyLedgerResult(limit, offset)
  }

  const page = db.select().from(schema.videoGenerations)
    .where(where)
    .orderBy(desc(schema.videoGenerations.createdAt), desc(schema.videoGenerations.id))
    .limit(limit)
    .offset(offset)
    .all()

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
  const assetLocalMap = buildDramaCertifiedAssetLocalPathMap(dramaIds)
  const redactOthers = viewerMustRedactOthersGenerationMeta(query.user)

  const items = page.map((row) => {
    const sb = row.storyboardId ? sbMap.get(row.storyboardId) : null
    const ep = sb ? epMap.get(sb.episodeId) : null
    const drama = row.dramaId ? dramaMap.get(row.dramaId) : null
    const rawVideo = row.localPath || row.videoUrl
    const operator = resolveOperatorFields(row, ownerIds, userMap)
    const ownerUserId = row.userId || ownerIds.get(row.id) || null
    const item = toSnakeCase({
      id: row.id,
      storyboard_id: row.storyboardId,
      drama_id: row.dramaId,
      provider: row.provider,
      model: row.model,
      prompt: row.prompt,
      status: row.status,
      task_id: row.taskId,
      submit_after_at: row.submitAfterAt,
      error_msg: sanitizeUserFacingProviderError(row.errorMsg),
      duration: row.duration,
      aspect_ratio: row.aspectRatio,
      resolution: row.resolution,
      width: row.width,
      height: row.height,
      reference_mode: row.referenceMode,
      video_url: row.videoUrl,
      local_path: row.localPath,
      poster_path: videoPosterPathForSource(rawVideo),
      created_at: row.createdAt,
      updated_at: row.updatedAt,
      completed_at: row.completedAt,
      reference_images: parseReferenceImagePaths(row, assetLocalMap),
      reference_videos: parseReferenceVideoPaths(row),
      reference_audios: parseReferenceAudioPaths(row),
      is_manual: !row.storyboardId,
      drama_title: drama?.title || null,
      episode_id: ep?.id || null,
      episode_number: ep?.episodeNumber || null,
      episode_title: ep?.title || null,
      storyboard_title: sb?.title || null,
      storyboard_number: sb?.storyboardNumber || null,
      storyboard_exists: !!sb,
      ...operator,
    })
    if (redactOthers && ownerUserId !== query.user.id) {
      return redactOthersGenerationMeta(item as Record<string, unknown>)
    }
    return item
  })

  warmVideoPosters(page)

  return {
    items,
    stats,
    pagination: {
      limit,
      offset,
      total: stats.total,
      has_more: offset + limit < stats.total,
    },
  }
}
