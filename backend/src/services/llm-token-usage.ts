/**
 * LLM Token 用量台账：先统计、后限额。
 * 剧本助手等文本调用写入；quota 字段预留，当前不拦截。
 */
import { and, desc, eq, gte, sql } from 'drizzle-orm'
import { db, schema, sqlite } from '../db/index.js'
import { now } from '../utils/response.js'

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS llm_token_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    feature TEXT NOT NULL,
    model TEXT,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    cached_input_tokens INTEGER NOT NULL DEFAULT 0,
    estimated INTEGER NOT NULL DEFAULT 0,
    thread_id INTEGER,
    drama_id INTEGER,
    episode_id INTEGER,
    metadata TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_llm_token_usage_user_created
    ON llm_token_usage(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_llm_token_usage_feature_created
    ON llm_token_usage(feature, created_at);

  CREATE TABLE IF NOT EXISTS user_token_quotas (
    user_id INTEGER PRIMARY KEY,
    monthly_quota_tokens INTEGER,
    note TEXT,
    updated_at TEXT NOT NULL
  );
`)

export type LlmTokenUsageInput = {
  userId: number
  feature: string
  model?: string | null
  inputTokens?: number | null
  outputTokens?: number | null
  totalTokens?: number | null
  cachedInputTokens?: number | null
  estimated?: boolean
  threadId?: number | null
  dramaId?: number | null
  episodeId?: number | null
  metadata?: Record<string, unknown> | null
}

export function estimateTokensFromChars(chars: number) {
  const n = Math.max(0, Math.floor(Number(chars) || 0))
  // 中文为主：约 1.6 字/token
  return Math.max(0, Math.ceil(n / 1.6))
}

export function resolveUsageTokens(opts: {
  usage?: {
    input_tokens?: number
    output_tokens?: number
    total_tokens?: number
    cached_input_tokens?: number
  } | null
  /** 无上游 usage 时用字符估算 */
  estimateInputChars?: number
  estimateOutputChars?: number
}) {
  const u = opts.usage
  let input = Number(u?.input_tokens)
  let output = Number(u?.output_tokens)
  let total = Number(u?.total_tokens)
  let cached = Number(u?.cached_input_tokens)
  let estimated = false

  if (!Number.isFinite(input) || input < 0) input = 0
  if (!Number.isFinite(output) || output < 0) output = 0
  if (!Number.isFinite(cached) || cached < 0) cached = 0

  if ((!input && !output && !total) || !u) {
    estimated = true
    input = estimateTokensFromChars(opts.estimateInputChars || 0)
    output = estimateTokensFromChars(opts.estimateOutputChars || 0)
    total = input + output
  } else if (!Number.isFinite(total) || total <= 0) {
    total = input + output
  }

  return {
    input_tokens: Math.floor(input),
    output_tokens: Math.floor(output),
    total_tokens: Math.floor(total),
    cached_input_tokens: Math.floor(cached),
    estimated,
  }
}

export function recordLlmTokenUsage(opts: LlmTokenUsageInput) {
  const input = Math.max(0, Math.floor(Number(opts.inputTokens) || 0))
  const output = Math.max(0, Math.floor(Number(opts.outputTokens) || 0))
  let total = Math.max(0, Math.floor(Number(opts.totalTokens) || 0))
  if (!total) total = input + output
  const cached = Math.max(0, Math.floor(Number(opts.cachedInputTokens) || 0))
  const ts = now()
  const result = db.insert(schema.llmTokenUsage).values({
    userId: opts.userId,
    feature: String(opts.feature || 'unknown').slice(0, 64),
    model: opts.model ? String(opts.model).slice(0, 120) : null,
    inputTokens: input,
    outputTokens: output,
    totalTokens: total,
    cachedInputTokens: cached,
    estimated: opts.estimated ? 1 : 0,
    threadId: opts.threadId ?? null,
    dramaId: opts.dramaId ?? null,
    episodeId: opts.episodeId ?? null,
    metadata: opts.metadata ? JSON.stringify(opts.metadata) : null,
    createdAt: ts,
  }).run()
  return Number(result.lastInsertRowid) || 0
}

/** 预留：当前永不拦截；日后按月额度判断 */
export function getUserTokenQuotaState(userId: number) {
  const [quota] = db.select().from(schema.userTokenQuotas)
    .where(eq(schema.userTokenQuotas.userId, userId)).all()
  const monthlyQuota = quota?.monthlyQuotaTokens != null && Number.isFinite(Number(quota.monthlyQuotaTokens))
    ? Math.floor(Number(quota.monthlyQuotaTokens))
    : null

  const monthStart = shanghaiMonthStartIso()
  const used = sumUserTokensSince(userId, monthStart)
  const limited = monthlyQuota != null && monthlyQuota > 0
  const remaining = limited ? Math.max(0, monthlyQuota - used.total_tokens) : null
  // 先统计不限额：enforce=false
  return {
    enforce: false,
    limited,
    monthly_quota_tokens: monthlyQuota,
    used_tokens_month: used.total_tokens,
    remaining_tokens_month: remaining,
    exhausted: false,
    message: null as string | null,
  }
}

export function assertUserTokenAllowed(_userId: number) {
  // 预留拦截点：资源紧张时 throw new Error('资源紧张，请稍后再试')
  return getUserTokenQuotaState(_userId)
}

function shanghaiMonthStartIso() {
  // 用本地服务时区近似；生产机为 CST
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}-01T00:00:00.000Z`
}

export function sumUserTokensSince(userId: number, sinceIso: string, feature?: string) {
  const conds = [
    eq(schema.llmTokenUsage.userId, userId),
    gte(schema.llmTokenUsage.createdAt, sinceIso),
  ]
  if (feature) conds.push(eq(schema.llmTokenUsage.feature, feature))
  const rows = db.select({
    calls: sql<number>`count(*)`,
    input: sql<number>`coalesce(sum(${schema.llmTokenUsage.inputTokens}), 0)`,
    output: sql<number>`coalesce(sum(${schema.llmTokenUsage.outputTokens}), 0)`,
    total: sql<number>`coalesce(sum(${schema.llmTokenUsage.totalTokens}), 0)`,
  }).from(schema.llmTokenUsage).where(and(...conds)).all()
  const r = rows[0]
  return {
    calls: Number(r?.calls) || 0,
    input_tokens: Number(r?.input) || 0,
    output_tokens: Number(r?.output) || 0,
    total_tokens: Number(r?.total) || 0,
  }
}

export function getUserTokenUsageSummary(userId: number, feature = 'script_assistant') {
  const all = sumUserTokensSince(userId, '1970-01-01T00:00:00.000Z', feature)
  const month = sumUserTokensSince(userId, shanghaiMonthStartIso(), feature)
  const quota = getUserTokenQuotaState(userId)
  return {
    feature,
    all_time: all,
    this_month: month,
    quota,
  }
}

export function listTokenUsageByUser(opts?: {
  feature?: string
  from?: string | null
  to?: string | null
  limit?: number
}) {
  const feature = opts?.feature || 'script_assistant'
  const limit = Math.min(500, Math.max(1, Number(opts?.limit) || 100))
  const from = opts?.from ? String(opts.from) : null
  const to = opts?.to ? String(opts.to) : null

  const params: unknown[] = [feature]
  let where = 'feature = ?'
  if (from) {
    where += ' AND created_at >= ?'
    params.push(from)
  }
  if (to) {
    where += ' AND created_at <= ?'
    params.push(to)
  }

  const rows = sqlite.prepare(`
    SELECT
      u.user_id AS user_id,
      COALESCE(users.display_name, users.username, '') AS display_name,
      users.username AS username,
      COUNT(*) AS calls,
      COALESCE(SUM(u.input_tokens), 0) AS input_tokens,
      COALESCE(SUM(u.output_tokens), 0) AS output_tokens,
      COALESCE(SUM(u.total_tokens), 0) AS total_tokens,
      COALESCE(SUM(u.estimated), 0) AS estimated_calls,
      MAX(u.created_at) AS last_at
    FROM llm_token_usage u
    LEFT JOIN users ON users.id = u.user_id
    WHERE ${where}
    GROUP BY u.user_id
    ORDER BY total_tokens DESC
    LIMIT ?
  `).all(...params, limit) as Array<{
    user_id: number
    display_name: string
    username: string
    calls: number
    input_tokens: number
    output_tokens: number
    total_tokens: number
    estimated_calls: number
    last_at: string
  }>

  return {
    feature,
    from,
    to,
    items: rows.map((r) => ({
      user_id: r.user_id,
      display_name: r.display_name,
      username: r.username,
      calls: Number(r.calls) || 0,
      input_tokens: Number(r.input_tokens) || 0,
      output_tokens: Number(r.output_tokens) || 0,
      total_tokens: Number(r.total_tokens) || 0,
      estimated_calls: Number(r.estimated_calls) || 0,
      last_at: r.last_at,
    })),
  }
}

export function listRecentTokenUsage(opts?: {
  feature?: string
  userId?: number | null
  limit?: number
}) {
  const limit = Math.min(200, Math.max(1, Number(opts?.limit) || 50))
  const conds = [] as ReturnType<typeof eq>[]
  if (opts?.feature) conds.push(eq(schema.llmTokenUsage.feature, opts.feature))
  if (opts?.userId) conds.push(eq(schema.llmTokenUsage.userId, opts.userId))
  const rows = conds.length
    ? db.select().from(schema.llmTokenUsage).where(and(...conds)).orderBy(desc(schema.llmTokenUsage.id)).limit(limit).all()
    : db.select().from(schema.llmTokenUsage).orderBy(desc(schema.llmTokenUsage.id)).limit(limit).all()
  return rows.map((r) => ({
    id: r.id,
    user_id: r.userId,
    feature: r.feature,
    model: r.model,
    input_tokens: r.inputTokens,
    output_tokens: r.outputTokens,
    total_tokens: r.totalTokens,
    cached_input_tokens: r.cachedInputTokens,
    estimated: !!r.estimated,
    thread_id: r.threadId,
    drama_id: r.dramaId,
    episode_id: r.episodeId,
    created_at: r.createdAt,
  }))
}
