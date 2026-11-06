import { and, desc, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'

export const REUSABLE_FAILED_VIDEO_STATUSES = new Set(['failed', 'cancelled', 'expired'])

export function isReusableFailedVideoStatus(status?: string | null): boolean {
  return REUSABLE_FAILED_VIDEO_STATUSES.has(String(status || '').toLowerCase())
}

function normalizeId(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

function canReuseRow(
  row: typeof schema.videoGenerations.$inferSelect | undefined,
  opts: {
    userId?: number | null
    dramaId?: number | null
    isAdmin?: boolean
  },
): row is typeof schema.videoGenerations.$inferSelect {
  if (!row || row.deletedAt) return false
  if (!isReusableFailedVideoStatus(row.status)) return false
  const dramaId = normalizeId(opts.dramaId)
  if (dramaId && row.dramaId && Number(row.dramaId) !== dramaId) return false
  const userId = normalizeId(opts.userId)
  if (userId && !opts.isAdmin && row.userId && Number(row.userId) !== userId) return false
  return true
}

/**
 * 仅失败/取消/过期的任务可覆盖原 video_generations.id。
 * 已成功或进行中的任务一律返回 null，由调用方插入新记录。
 */
export function resolveReusableFailedVideoGeneration(opts: {
  reuseGenerationId?: number | null
  storyboardId?: number | null
  userId?: number | null
  dramaId?: number | null
  isAdmin?: boolean
}): typeof schema.videoGenerations.$inferSelect | null {
  const reuseId = normalizeId(opts.reuseGenerationId)
  if (reuseId) {
    const [row] = db.select().from(schema.videoGenerations)
      .where(eq(schema.videoGenerations.id, reuseId))
      .all()
    return canReuseRow(row, opts) ? row : null
  }

  const storyboardId = normalizeId(opts.storyboardId)
  if (!storyboardId) return null
  const [latest] = db.select().from(schema.videoGenerations)
    .where(and(
      eq(schema.videoGenerations.storyboardId, storyboardId),
      isNull(schema.videoGenerations.deletedAt),
    ))
    .orderBy(desc(schema.videoGenerations.id))
    .limit(1)
    .all()
  return canReuseRow(latest, opts) ? latest : null
}

export function generationOwnsVideoUrl(
  row: Pick<typeof schema.videoGenerations.$inferSelect, 'videoUrl' | 'localPath' | 'minioUrl'>,
  videoUrl?: string | null,
): boolean {
  const current = String(videoUrl || '').trim()
  if (!current) return false
  return [row.localPath, row.videoUrl, row.minioUrl]
    .map(value => String(value || '').trim())
    .filter(Boolean)
    .includes(current)
}
