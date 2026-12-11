/**
 * 平台最新生成内容（只读展示）——新用户空页时用来充实列表。
 * 不校验剧本访问权；仅返回已完成且有可展示媒体的记录。
 */
import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { toSnakeCase } from '../utils/transform.js'
import { resolveDisplayMediaUrl } from '../utils/media-display-url.js'
import { thumbPathForSource } from '../utils/thumbnail.js'
import { videoPosterPathForSource } from '../utils/video-poster.js'
import { isAssetCategory } from '../constants/asset-categories.js'
import { listEnrichedAssets } from './asset-list.js'

const DEFAULT_LIMIT = 24
const MAX_LIMIT = 48

function clampLimit(raw?: number) {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_LIMIT
  return Math.min(Math.max(Math.floor(n), 1), MAX_LIMIT)
}

function clampOffset(raw?: number) {
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.floor(n)
}

function hasMediaPath(raw?: string | null) {
  return !!String(raw || '').trim()
}

function uniquePositiveIds(ids: Array<number | null | undefined>) {
  return [...new Set(ids.filter((id): id is number => Number.isFinite(id) && (id as number) > 0))]
}

function dramaTitleMap(dramaIds: number[]) {
  if (!dramaIds.length) return new Map<number, string>()
  const rows = db.select({
    id: schema.dramas.id,
    title: schema.dramas.title,
    deletedAt: schema.dramas.deletedAt,
  }).from(schema.dramas).where(inArray(schema.dramas.id, dramaIds)).all()
  const map = new Map<number, string>()
  for (const row of rows) {
    if (row.deletedAt) continue
    map.set(row.id, row.title)
  }
  return map
}

export function listVideoShowcase(opts: { limit?: number; offset?: number } = {}) {
  const limit = clampLimit(opts.limit)
  const offset = clampOffset(opts.offset)

  const where = and(
    isNull(schema.videoGenerations.deletedAt),
    eq(schema.videoGenerations.status, 'completed'),
    ne(schema.videoGenerations.provider, 'comfy_h3'),
    or(
      and(isNotNull(schema.videoGenerations.localPath), ne(schema.videoGenerations.localPath, '')),
      and(isNotNull(schema.videoGenerations.videoUrl), ne(schema.videoGenerations.videoUrl, '')),
    ),
  )

  const [{ n: totalRaw } = { n: 0 }] = db.select({
    n: sql<number>`count(*)`,
  }).from(schema.videoGenerations).where(where).all()
  const total = Number(totalRaw) || 0

  if (!total) {
    return {
      items: [] as Record<string, unknown>[],
      pagination: { limit, offset, total: 0, has_more: false },
      showcase: true,
    }
  }

  const page = db.select().from(schema.videoGenerations)
    .where(where)
    .orderBy(desc(schema.videoGenerations.createdAt), desc(schema.videoGenerations.id))
    .limit(limit)
    .offset(offset)
    .all()

  // 展示页仅供新用户充实空列表：只返回可播媒体与版式，不泄漏提示词/模型/项目/作者
  const items = page.map((row) => {
    const rawVideo = row.localPath || row.videoUrl
    return toSnakeCase({
      id: row.id,
      status: row.status,
      duration: row.duration,
      aspect_ratio: row.aspectRatio,
      resolution: row.resolution,
      width: row.width,
      height: row.height,
      video_url: row.videoUrl,
      local_path: row.localPath,
      poster_path: videoPosterPathForSource(rawVideo),
      created_at: row.createdAt,
      completed_at: row.completedAt,
      is_manual: false,
      is_showcase: true,
      reference_images: [],
      reference_videos: [],
      reference_audios: [],
    })
  })

  return {
    items,
    pagination: {
      limit,
      offset,
      total,
      has_more: offset + limit < total,
    },
    showcase: true,
  }
}

export function listImageShowcase(opts: { limit?: number; offset?: number } = {}) {
  const limit = clampLimit(opts.limit)
  const offset = clampOffset(opts.offset)

  const where = and(
    eq(schema.imageGenerations.status, 'completed'),
    or(
      isNull(schema.imageGenerations.provider),
      and(
        ne(schema.imageGenerations.provider, 'comfy_qwen'),
        ne(schema.imageGenerations.provider, 'comfy_minimax'),
      ),
    ),
    or(
      isNull(schema.imageGenerations.storyboardId),
      eq(schema.imageGenerations.imageType, 'studio'),
    ),
    or(
      and(isNotNull(schema.imageGenerations.localPath), ne(schema.imageGenerations.localPath, '')),
      and(isNotNull(schema.imageGenerations.imageUrl), ne(schema.imageGenerations.imageUrl, '')),
    ),
  )

  const [{ n: totalRaw } = { n: 0 }] = db.select({
    n: sql<number>`count(*)`,
  }).from(schema.imageGenerations).where(where).all()
  const total = Number(totalRaw) || 0

  if (!total) {
    return {
      items: [] as Record<string, unknown>[],
      pagination: { limit, offset, total: 0, has_more: false },
      showcase: true,
    }
  }

  const page = db.select().from(schema.imageGenerations)
    .where(where)
    .orderBy(desc(schema.imageGenerations.createdAt), desc(schema.imageGenerations.id))
    .limit(limit)
    .offset(offset)
    .all()

  // 展示页仅供新用户充实空列表：只返回可看图片与版式，不泄漏提示词/模型/项目/作者
  const items = page.map((row) => {
    const rawImage = row.localPath || row.imageUrl
    const thumbPath = rawImage ? thumbPathForSource(rawImage) : null
    return toSnakeCase({
      id: row.id,
      status: row.status,
      size: row.size,
      image_url: row.imageUrl,
      local_path: row.localPath,
      display_image_url: resolveDisplayMediaUrl(rawImage),
      thumb_path: thumbPath,
      display_thumbnail_url: resolveDisplayMediaUrl(thumbPath),
      created_at: row.createdAt,
      completed_at: row.completedAt,
      is_manual: false,
      is_pinned: false,
      is_showcase: true,
      reference_images: [],
    })
  })

  return {
    items,
    pagination: {
      limit,
      offset,
      total,
      has_more: offset + limit < total,
    },
    showcase: true,
  }
}

export function listAssetShowcase(opts: { limit?: number; offset?: number; type?: string } = {}) {
  const limit = clampLimit(opts.limit)
  const offset = clampOffset(opts.offset)
  const type = opts.type && isAssetCategory(opts.type) ? opts.type : undefined

  // 多取一批再筛有封面的，避免实体补图后页内过空；上限控制在 3 页窗口
  const fetchCap = Math.min(offset + limit * 3, 200)
  const { items: pooled, counts } = listEnrichedAssets({ type })
  const withCover = pooled.filter((item) => {
    const t = String((item as { type?: string }).type || '')
    if (t === 'voice') {
      return hasMediaPath((item as { url?: string }).url)
        || hasMediaPath((item as { localPath?: string }).localPath)
        || hasMediaPath((item as { local_path?: string }).local_path)
    }
    return hasMediaPath((item as { url?: string }).url)
      || hasMediaPath((item as { localPath?: string }).localPath)
      || hasMediaPath((item as { thumbnailUrl?: string }).thumbnailUrl)
      || hasMediaPath((item as { thumbnail_url?: string }).thumbnail_url)
  }).slice(0, fetchCap)

  const total = withCover.length
  const page = withCover.slice(offset, offset + limit)
  const dramaMap = dramaTitleMap(uniquePositiveIds(page.map(r =>
    Number((r as { dramaId?: number }).dramaId ?? (r as { drama_id?: number }).drama_id) || null,
  )))

  const items = page.map((row) => {
    const dramaId = Number((row as { dramaId?: number }).dramaId
      ?? (row as { drama_id?: number }).drama_id) || null
    return {
      ...toSnakeCase(row),
      drama_title: dramaId ? (dramaMap.get(dramaId) || null) : null,
      is_showcase: true,
    }
  })

  return {
    items,
    counts,
    pagination: {
      limit,
      offset,
      total,
      has_more: offset + limit < total,
    },
    showcase: true,
  }
}
