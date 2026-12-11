import { asc, eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'

export type UpstreamErrorMatchMode = 'contains' | 'exact' | 'regex'

export interface UpstreamErrorMapRow {
  id: number
  matchMode: UpstreamErrorMatchMode
  matchText: string
  errorCode: string
  userMessage: string
  note: string
  enabled: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface UpstreamErrorMapMatch {
  id: number
  userMessage: string
}

const MATCH_MODES = new Set<UpstreamErrorMatchMode>(['contains', 'exact', 'regex'])

let cache: UpstreamErrorMapRow[] | null = null

function asRow(row: typeof schema.upstreamErrorMaps.$inferSelect): UpstreamErrorMapRow {
  const mode = MATCH_MODES.has(row.matchMode as UpstreamErrorMatchMode)
    ? (row.matchMode as UpstreamErrorMatchMode)
    : 'contains'
  return {
    id: row.id,
    matchMode: mode,
    matchText: String(row.matchText || ''),
    errorCode: String(row.errorCode || ''),
    userMessage: String(row.userMessage || ''),
    note: String(row.note || ''),
    enabled: !!row.enabled,
    sortOrder: Number(row.sortOrder || 0),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export function invalidateUpstreamErrorMapCache() {
  cache = null
}

/** 活动通道等：参考图/视频/音频超限文案对用户可见 */
export function ensureMediaCountExceededUpstreamErrorMaps() {
  const defaults: Array<{
    matchMode: UpstreamErrorMatchMode
    matchText: string
    errorCode: string
    userMessage: string
    note: string
  }> = [
    {
      matchMode: 'contains',
      matchText: '参考图片数量超过当前模型规格上限',
      errorCode: '',
      userMessage: '参考图片数量超过当前模型规格上限，请减少图片。',
      note: '灵鹿 media_image_count_exceeded',
    },
    {
      matchMode: 'contains',
      matchText: 'media_image_count_exceeded',
      errorCode: '',
      userMessage: '参考图片数量超过当前模型规格上限，请减少图片。',
      note: '灵鹿 media_image_count_exceeded（按错误码）',
    },
  ]
  const existing = db.select().from(schema.upstreamErrorMaps).all()
  const has = (needle: string) => existing.some(row => String(row.matchText || '').includes(needle))
  const ts = now()
  let sort = nextSortOrder()
  for (const item of defaults) {
    if (has(item.matchText)) continue
    db.insert(schema.upstreamErrorMaps).values({
      matchMode: item.matchMode,
      matchText: item.matchText,
      errorCode: item.errorCode,
      userMessage: item.userMessage,
      note: item.note,
      enabled: true,
      sortOrder: sort++,
      createdAt: ts,
      updatedAt: ts,
    }).run()
  }
  invalidateUpstreamErrorMapCache()
}

export function listUpstreamErrorMaps(): UpstreamErrorMapRow[] {
  const rows = db.select().from(schema.upstreamErrorMaps)
    .orderBy(asc(schema.upstreamErrorMaps.sortOrder), asc(schema.upstreamErrorMaps.id))
    .all()
  return rows.map(asRow)
}

function loadEnabledMaps(): UpstreamErrorMapRow[] {
  if (cache) return cache
  cache = listUpstreamErrorMaps().filter(row => row.enabled && row.matchText.trim() && row.userMessage.trim())
  return cache
}

export function listEnabledUpstreamErrorMaps(): Array<Pick<UpstreamErrorMapRow, 'matchMode' | 'matchText' | 'errorCode' | 'userMessage' | 'sortOrder'>> {
  return loadEnabledMaps().map(row => ({
    matchMode: row.matchMode,
    matchText: row.matchText,
    errorCode: row.errorCode,
    userMessage: row.userMessage,
    sortOrder: row.sortOrder,
  }))
}

export function ruleMatchesUpstreamError(message: string, rule: Pick<UpstreamErrorMapRow, 'matchMode' | 'matchText' | 'errorCode'>): boolean {
  const text = String(message || '')
  if (!text) return false
  const needle = String(rule.matchText || '').trim()
  if (!needle) return false
  const code = String(rule.errorCode || '').trim()
  if (code && !text.toLowerCase().includes(code.toLowerCase())) return false

  if (rule.matchMode === 'exact') {
    return text.trim().toLowerCase() === needle.toLowerCase()
  }
  if (rule.matchMode === 'regex') {
    try {
      return new RegExp(needle, 'i').test(text)
    } catch {
      return false
    }
  }
  return text.toLowerCase().includes(needle.toLowerCase())
}

export function matchUpstreamErrorMap(message?: string | null): UpstreamErrorMapMatch | null {
  const text = String(message || '').trim()
  if (!text) return null
  try {
    for (const rule of loadEnabledMaps()) {
      if (ruleMatchesUpstreamError(text, rule)) {
        return { id: rule.id, userMessage: rule.userMessage.trim() }
      }
    }
  } catch {
    return null
  }
  return null
}

function parseMatchMode(value: unknown): UpstreamErrorMatchMode {
  const mode = String(value || 'contains').trim().toLowerCase()
  if (MATCH_MODES.has(mode as UpstreamErrorMatchMode)) return mode as UpstreamErrorMatchMode
  throw new Error('match_mode 仅支持 contains / exact / regex')
}

function parsePayload(body: Record<string, unknown>, partial = false) {
  const matchText = body.match_text != null ? String(body.match_text).trim() : undefined
  const userMessage = body.user_message != null ? String(body.user_message).trim() : undefined
  if (!partial || matchText !== undefined) {
    if (!matchText) throw new Error('请填写匹配内容')
  }
  if (!partial || userMessage !== undefined) {
    if (!userMessage) throw new Error('请填写用户可见文案')
  }
  const out: Partial<typeof schema.upstreamErrorMaps.$inferInsert> = {}
  if (body.match_mode !== undefined || !partial) out.matchMode = parseMatchMode(body.match_mode)
  if (matchText !== undefined) out.matchText = matchText
  if (body.error_code !== undefined || !partial) out.errorCode = String(body.error_code || '').trim()
  if (userMessage !== undefined) out.userMessage = userMessage
  if (body.note !== undefined || !partial) out.note = String(body.note || '').trim()
  if (body.enabled !== undefined) out.enabled = body.enabled !== false && body.enabled !== 0 && body.enabled !== '0'
  else if (!partial) out.enabled = true
  if (body.sort_order !== undefined) {
    const n = Number(body.sort_order)
    if (!Number.isFinite(n)) throw new Error('sort_order 无效')
    out.sortOrder = Math.trunc(n)
  }
  const mode = out.matchMode
  const pattern = out.matchText
  if (mode === 'regex' && pattern) {
    try {
      new RegExp(pattern, 'i')
    } catch {
      throw new Error('正则表达式无效')
    }
  }
  return out
}

function nextSortOrder() {
  const rows = db.select({ sortOrder: schema.upstreamErrorMaps.sortOrder }).from(schema.upstreamErrorMaps).all()
  const max = rows.reduce((acc, row) => Math.max(acc, Number(row.sortOrder || 0)), -1)
  return max + 1
}

export function createUpstreamErrorMap(body: Record<string, unknown>): UpstreamErrorMapRow {
  const payload = parsePayload(body, false)
  const ts = now()
  const res = db.insert(schema.upstreamErrorMaps).values({
    matchMode: payload.matchMode || 'contains',
    matchText: payload.matchText || '',
    errorCode: payload.errorCode || '',
    userMessage: payload.userMessage || '',
    note: payload.note || '',
    enabled: payload.enabled !== false,
    sortOrder: payload.sortOrder ?? nextSortOrder(),
    createdAt: ts,
    updatedAt: ts,
  }).run()
  invalidateUpstreamErrorMapCache()
  const [row] = db.select().from(schema.upstreamErrorMaps)
    .where(eq(schema.upstreamErrorMaps.id, Number(res.lastInsertRowid)))
    .all()
  if (!row) throw new Error('写入失败')
  return asRow(row)
}

export function updateUpstreamErrorMap(id: number, body: Record<string, unknown>): UpstreamErrorMapRow {
  const [existing] = db.select().from(schema.upstreamErrorMaps).where(eq(schema.upstreamErrorMaps.id, id)).all()
  if (!existing) throw new Error('规则不存在')
  const payload = parsePayload(body, true)
  db.update(schema.upstreamErrorMaps).set({
    ...payload,
    updatedAt: now(),
  }).where(eq(schema.upstreamErrorMaps.id, id)).run()
  invalidateUpstreamErrorMapCache()
  const [row] = db.select().from(schema.upstreamErrorMaps).where(eq(schema.upstreamErrorMaps.id, id)).all()
  if (!row) throw new Error('规则不存在')
  return asRow(row)
}

export function deleteUpstreamErrorMap(id: number) {
  const res = db.delete(schema.upstreamErrorMaps).where(eq(schema.upstreamErrorMaps.id, id)).run()
  if (!res.changes) throw new Error('规则不存在')
  invalidateUpstreamErrorMapCache()
}

export function reorderUpstreamErrorMaps(ids: number[]) {
  const list = Array.isArray(ids) ? ids.map(Number).filter(n => Number.isInteger(n) && n > 0) : []
  if (!list.length) throw new Error('请提供排序后的 id 列表')
  const ts = now()
  db.transaction(() => {
    list.forEach((id, index) => {
      db.update(schema.upstreamErrorMaps).set({
        sortOrder: index,
        updatedAt: ts,
      }).where(eq(schema.upstreamErrorMaps.id, id)).run()
    })
  })
  invalidateUpstreamErrorMapCache()
  return listUpstreamErrorMaps()
}

export function previewUpstreamErrorMap(sample: string) {
  const text = String(sample || '').trim()
  const hit = matchUpstreamErrorMap(text)
  return {
    sample: text,
    matched: !!hit,
    rule_id: hit?.id ?? null,
    user_message: hit?.userMessage ?? null,
  }
}

export function toApiUpstreamErrorMap(row: UpstreamErrorMapRow) {
  return {
    id: row.id,
    match_mode: row.matchMode,
    match_text: row.matchText,
    error_code: row.errorCode,
    user_message: row.userMessage,
    note: row.note,
    enabled: row.enabled,
    sort_order: row.sortOrder,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  }
}
