import { and, count, desc, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm'
import { db, schema } from '../db/index.js'

export type ProviderVideoAdminQuery = {
  since?: string | null
  until?: string | null
  /** 默认 created_at：按时间倒序；id 为旧行为（新 id 在前） */
  sort?: 'created_at' | 'id' | null
}

/** 脏 created_at（如 Unix 数字串）时回退 completed_at，便于排序/筛选 */
export const VIDEO_ADMIN_EFFECTIVE_CREATED_AT = sql<string>`CASE
  WHEN ${schema.videoGenerations.createdAt} LIKE '202%' OR ${schema.videoGenerations.createdAt} LIKE '201%'
    THEN ${schema.videoGenerations.createdAt}
  WHEN ${schema.videoGenerations.completedAt} LIKE '202%' OR ${schema.videoGenerations.completedAt} LIKE '201%'
    THEN ${schema.videoGenerations.completedAt}
  ELSE ${schema.videoGenerations.createdAt}
END`

export const VIDEO_ADMIN_LEDGER_COLUMNS = {
  id: schema.videoGenerations.id,
  taskId: schema.videoGenerations.taskId,
  userId: schema.videoGenerations.userId,
  status: schema.videoGenerations.status,
  model: schema.videoGenerations.model,
  duration: schema.videoGenerations.duration,
  resolution: schema.videoGenerations.resolution,
  createdAt: schema.videoGenerations.createdAt,
  completedAt: schema.videoGenerations.completedAt,
  creditTransactionId: schema.videoGenerations.creditTransactionId,
  upstreamEstimatedCostYuan: schema.videoGenerations.upstreamEstimatedCostYuan,
  upstreamActualCostYuan: schema.videoGenerations.upstreamActualCostYuan,
  upstreamBillId: schema.videoGenerations.upstreamBillId,
  localPath: schema.videoGenerations.localPath,
  videoUrl: schema.videoGenerations.videoUrl,
  errorMsg: schema.videoGenerations.errorMsg,
  configId: schema.videoGenerations.configId,
  style: schema.videoGenerations.style,
  promptHead: sql<string>`substr(${schema.videoGenerations.prompt}, 1, 120)`,
}

const COMPLETED_STATUSES = ['completed', 'succeeded', 'success'] as const
const PNL_ROW_CAP = 12000

/** 复刻 / 婚礼微电影 / 企业微短剧不进各视频通道管理明细 */
const HIDDEN_CHANNEL_STYLES = sql`instr(coalesce(${schema.videoGenerations.style}, ''), 'viral_remake') = 0 and instr(coalesce(${schema.videoGenerations.style}, ''), 'wedding_film') = 0 and instr(coalesce(${schema.videoGenerations.style}, ''), 'enterprise_promo') = 0`

function providerVideoAdminWhere(provider: string, query: ProviderVideoAdminQuery = {}): SQL {
  const parts: SQL[] = [
    eq(schema.videoGenerations.provider, provider),
    HIDDEN_CHANNEL_STYLES,
  ]
  if (query.since) {
    parts.push(gte(VIDEO_ADMIN_EFFECTIVE_CREATED_AT, query.since))
  }
  if (query.until) {
    parts.push(lte(VIDEO_ADMIN_EFFECTIVE_CREATED_AT, query.until))
  }
  return and(...parts)!
}

export function countProviderVideos(provider: string, query: ProviderVideoAdminQuery = {}) {
  const [row] = db.select({ value: count() })
    .from(schema.videoGenerations)
    .where(providerVideoAdminWhere(provider, query))
    .all()
  return Number(row?.value) || 0
}

export function listProviderVideoAdminPage(
  provider: string,
  limit: number,
  offset: number,
  query: ProviderVideoAdminQuery = {},
) {
  const orderBy = query.sort === 'id'
    ? [desc(schema.videoGenerations.id)]
    : [desc(VIDEO_ADMIN_EFFECTIVE_CREATED_AT), desc(schema.videoGenerations.id)]
  return db.select(VIDEO_ADMIN_LEDGER_COLUMNS)
    .from(schema.videoGenerations)
    .where(providerVideoAdminWhere(provider, query))
    .orderBy(...orderBy)
    .limit(limit)
    .offset(offset)
    .all()
}

export function listProviderVideosForPnl(opts: {
  provider: string
  days?: number | null
  onlyCompleted?: boolean
}) {
  const whereParts = [
    eq(schema.videoGenerations.provider, opts.provider),
    HIDDEN_CHANNEL_STYLES,
  ]
  if (opts.days != null && Number(opts.days) > 0) {
    const since = new Date(Date.now() - Number(opts.days) * 24 * 3600 * 1000).toISOString()
    whereParts.push(gte(schema.videoGenerations.createdAt, since))
  }
  if (opts.onlyCompleted !== false) {
    whereParts.push(inArray(schema.videoGenerations.status, [...COMPLETED_STATUSES]))
  }
  const rows = db.select(VIDEO_ADMIN_LEDGER_COLUMNS)
    .from(schema.videoGenerations)
    .where(and(...whereParts))
    .orderBy(desc(schema.videoGenerations.id))
    .limit(PNL_ROW_CAP)
    .all()
  return {
    rows,
    truncated: rows.length >= PNL_ROW_CAP,
    cap: PNL_ROW_CAP,
  }
}
