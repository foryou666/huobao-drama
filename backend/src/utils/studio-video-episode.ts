import { and, eq, isNull, sql } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from './response.js'

export const STUDIO_VIDEO_CLIP_SOURCE = 'video_studio' as const

export function ensureDramaEpisodeCount(dramaId: number, totalEpisodes: number) {
  const target = Math.max(1, Math.floor(Number(totalEpisodes) || 0))
  const existing = db.select().from(schema.episodes)
    .where(eq(schema.episodes.dramaId, dramaId))
    .all()
    .filter(e => !e.deletedAt)
  const ts = now()
  const have = new Set(existing.map(e => Number(e.episodeNumber)))
  let added = 0
  for (let i = 1; i <= target; i++) {
    if (have.has(i)) continue
    db.insert(schema.episodes).values({
      dramaId,
      episodeNumber: i,
      title: `第${i}集`,
      status: 'draft',
      createdAt: ts,
      updatedAt: ts,
    }).run()
    added += 1
  }
  return { dramaId, target, existing: existing.length, added, total: Math.max(existing.length + added, target) }
}

export function resolveEpisodeIdForDrama(
  dramaId: number,
  opts: { episodeId?: number | null; episodeNumber?: number | null },
): number | null {
  const epId = Number(opts.episodeId)
  if (Number.isFinite(epId) && epId > 0) {
    const [row] = db.select().from(schema.episodes)
      .where(and(
        eq(schema.episodes.id, epId),
        eq(schema.episodes.dramaId, dramaId),
        isNull(schema.episodes.deletedAt),
      ))
      .all()
    if (row) return row.id
    // 换项目后前端可能仍带着上一项目的 episode_id，回退到集号
  }
  const epNum = Number(opts.episodeNumber)
  if (!Number.isFinite(epNum) || epNum <= 0) return null
  const [row] = db.select().from(schema.episodes)
    .where(and(
      eq(schema.episodes.dramaId, dramaId),
      eq(schema.episodes.episodeNumber, Math.floor(epNum)),
      isNull(schema.episodes.deletedAt),
    ))
    .all()
  return row?.id ?? null
}

export function createStudioVideoStoryboard(episodeId: number): number {
  const [ep] = db.select().from(schema.episodes)
    .where(and(eq(schema.episodes.id, episodeId), isNull(schema.episodes.deletedAt)))
    .all()
  if (!ep) throw new Error('分集不存在')

  const maxRow = db.select({ n: sql<number>`max(${schema.storyboards.storyboardNumber})` })
    .from(schema.storyboards)
    .where(and(eq(schema.storyboards.episodeId, episodeId), isNull(schema.storyboards.deletedAt)))
    .all()[0]
  const nextNum = Math.max(1, Number(maxRow?.n || 0) + 1)
  const ts = now()
  const insert = db.insert(schema.storyboards).values({
    episodeId,
    storyboardNumber: nextNum,
    title: `通道片段 ${nextNum}`,
    clipSource: STUDIO_VIDEO_CLIP_SOURCE,
    status: 'pending',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return Number(insert.lastInsertRowid)
}

export function attachStudioStoryboardFromBody(body: Record<string, unknown>): number | undefined {
  const existingSb = Number(body.storyboard_id ?? body.storyboardId)
  if (Number.isFinite(existingSb) && existingSb > 0) return existingSb

  const dramaId = Number(body.drama_id ?? body.dramaId)
  if (!Number.isFinite(dramaId) || dramaId <= 0) return undefined

  const episodeId = resolveEpisodeIdForDrama(dramaId, {
    episodeId: body.episode_id != null ? Number(body.episode_id) : null,
    episodeNumber: body.episode_number != null ? Number(body.episode_number) : null,
  })
  if (!episodeId) return undefined
  return createStudioVideoStoryboard(episodeId)
}

/**
 * 将视频生成记录改绑到指定分集（纠正错集 / 补绑分集）。
 * - 通道页产生的 video_studio 分镜：直接改 episode_id
 * - 其他分镜：新建 studio 分镜并改绑 video.storyboard_id，避免挪动正式分镜
 */
export function rebindVideoGenerationEpisode(
  videoId: number,
  opts: { episodeId?: number | null; episodeNumber?: number | null; dramaId?: number | null },
) {
  const id = Number(videoId)
  if (!Number.isFinite(id) || id <= 0) throw new Error('invalid video id')

  const [row] = db.select().from(schema.videoGenerations)
    .where(and(eq(schema.videoGenerations.id, id), isNull(schema.videoGenerations.deletedAt)))
    .all()
  if (!row) throw new Error('视频不存在')

  let dramaId = Number(opts.dramaId ?? row.dramaId)
  if (!Number.isFinite(dramaId) || dramaId <= 0) {
    throw new Error('请先关联项目后再改分集')
  }

  const episodeId = resolveEpisodeIdForDrama(dramaId, {
    episodeId: opts.episodeId,
    episodeNumber: opts.episodeNumber,
  })
  if (!episodeId) throw new Error('分集不存在')

  const [ep] = db.select().from(schema.episodes)
    .where(and(eq(schema.episodes.id, episodeId), isNull(schema.episodes.deletedAt)))
    .all()
  if (!ep) throw new Error('分集不存在')
  dramaId = Number(ep.dramaId)

  const ts = now()
  let storyboardId = row.storyboardId ? Number(row.storyboardId) : null
  let movedExisting = false

  if (storyboardId) {
    const [sb] = db.select().from(schema.storyboards)
      .where(and(eq(schema.storyboards.id, storyboardId), isNull(schema.storyboards.deletedAt)))
      .all()
    if (sb && String(sb.clipSource || '') === STUDIO_VIDEO_CLIP_SOURCE) {
      if (Number(sb.episodeId) !== episodeId) {
        db.update(schema.storyboards).set({
          episodeId,
          updatedAt: ts,
        }).where(eq(schema.storyboards.id, sb.id)).run()
      }
      movedExisting = true
    }
  }

  if (!movedExisting) {
    storyboardId = createStudioVideoStoryboard(episodeId)
  }

  db.update(schema.videoGenerations).set({
    storyboardId,
    dramaId,
    updatedAt: ts,
  }).where(eq(schema.videoGenerations.id, id)).run()

  const [next] = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.id, id))
    .all()

  return {
    video: next,
    episode_id: episodeId,
    episode_number: ep.episodeNumber,
    drama_id: dramaId,
    storyboard_id: storyboardId,
  }
}
