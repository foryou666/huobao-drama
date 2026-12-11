/**
 * 红果短剧「数据榜单」：日更 HTML 入库、解析、通讯 Key。
 * 上传走 drk_… Key；用户端只读最新/按日查询。
 */
import { createHash, randomBytes } from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_ROOT = process.env.STORAGE_PATH || path.resolve(__dirname, '../../../data/static')

export const DRAMA_RANKING_KEY_PREFIX = 'drk_'

export type DramaRankingItem = {
  rank: number
  title: string
  url: string | null
  content_type: string | null
  genre: string | null
  tags: string | null
  heat: string | null
  score: string | null
  collect: string | null
  like: string | null
  is_new: boolean
  /** 原始列：表头 → 单元格，方便新分类无需改前端字段映射 */
  cells?: Record<string, string>
}

export type DramaRankingGroupKey =
  | 'overseas_appstore'
  | 'overseas_platform'
  | 'domestic'
  | 'derived'
  | 'iqiyi'
  | 'fanqie'
  | 'zhihu'
  | 'cn_appstore'
  | 'other'

export type DramaRankingBoard = {
  id: string
  name: string
  /** 展示分组：海外 / 红果 / 衍生 / 爱奇艺 / 番茄 / 知乎 / 中国区 App 等 */
  group: string
  group_key: DramaRankingGroupKey
  /** 动态表头（去重后）；前端按此渲染列 */
  headers: string[]
  item_count: number
  items: DramaRankingItem[]
}

export const DRAMA_RANKING_GROUP_LABELS: Record<DramaRankingGroupKey, string> = {
  overseas_appstore: '海外 · App Store',
  overseas_platform: '海外 · 平台站内',
  domestic: '国内 · 红果',
  derived: '国内 · 衍生',
  iqiyi: '网剧 · 爱奇艺',
  fanqie: '网文 · 番茄',
  zhihu: '网文 · 知乎',
  cn_appstore: '中国区 · 漫剧App',
  other: '其他',
}

export type DramaRankingPayload = {
  title: string
  ranking_date: string | null
  groups: Array<{ key: DramaRankingBoard['group_key']; label: string }>
  top20: DramaRankingItem[]
  boards: DramaRankingBoard[]
}

export type DramaRankingIngestKeyRow = typeof schema.dramaRankingIngestKeys.$inferSelect
export type DramaRankingSnapshotRow = typeof schema.dramaRankingSnapshots.$inferSelect

function stripTags(html: string) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function decodeAttr(raw: string) {
  return String(raw || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

export function normalizeRankingDate(input?: string | null, fallbackFilename?: string | null): string {
  const fromInput = String(input || '').trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromInput)) return fromInput
  const fromName = String(fallbackFilename || '').match(/(\d{4}-\d{2}-\d{2})/)
  if (fromName) return fromName[1]
  const fromIso = fromInput.match(/(\d{4}-\d{2}-\d{2})/)
  if (fromIso) return fromIso[1]
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function uniqueHeaders(headers: string[]) {
  const counts = new Map<string, number>()
  return headers.map((h, i) => {
    const base = h || `列${i + 1}`
    const n = (counts.get(base) || 0) + 1
    counts.set(base, n)
    return n === 1 ? base : `${base}·${n}`
  })
}

/** details 内可能有多张表（如 App Store 免费榜 + 畅销榜） */
function parseDetailsTables(innerHtml: string): { headers: string[]; items: DramaRankingItem[] } {
  const tables = innerHtml.match(/<table[\s\S]*?<\/table>/gi) || []
  if (!tables.length) return { headers: [], items: [] }
  if (tables.length === 1) return parseGenericTable(tables[0])

  const merged: DramaRankingItem[] = []
  let headers: string[] = []
  tables.forEach((table, i) => {
    const parsed = parseGenericTable(table)
    const label = i === 0 ? '免费榜' : i === 1 ? '畅销榜' : `表${i + 1}`
    if (!headers.length) headers = ['榜单', ...parsed.headers]
    for (const item of parsed.items) {
      merged.push({
        ...item,
        tags: item.tags || label,
        cells: { 榜单: label, ...(item.cells || {}) },
      })
    }
  })
  return { headers, items: merged }
}

function cellByHeader(map: Record<string, string>, ...names: string[]) {
  for (const name of names) {
    if (map[name]) return map[name]
  }
  // 模糊：包含匹配
  for (const name of names) {
    const hit = Object.keys(map).find((k) => k.includes(name))
    if (hit && map[hit]) return map[hit]
  }
  return null
}

function normalizeHeaderLabels(rawHeaders: string[]) {
  // 总榜等表第一列 th 常为空（只放名次数字），不能 filter 掉，否则整行列错位
  return uniqueHeaders(
    rawHeaders.map((h, i) => {
      const t = String(h || '').trim()
      if (t) return t
      return i === 0 ? '名次' : `列${i + 1}`
    }),
  )
}

function parseGenericTable(tableHtml: string): { headers: string[]; items: DramaRankingItem[] } {
  const thead = tableHtml.match(/<thead[\s\S]*?<\/thead>/i)?.[0] || ''
  let headers = normalizeHeaderLabels(
    (thead.match(/<th[^>]*>[\s\S]*?<\/th>/gi) || []).map((th) => stripTags(th)),
  )
  const body = tableHtml.match(/<tbody[\s\S]*?<\/tbody>/i)?.[0] || tableHtml
  const rows = body.match(/<tr[\s\S]*?<\/tr>/gi) || []
  const items: DramaRankingItem[] = []

  for (const row of rows) {
    if (/<th\b/i.test(row)) {
      if (!headers.length) {
        headers = normalizeHeaderLabels(
          (row.match(/<th[^>]*>[\s\S]*?<\/th>/gi) || []).map((th) => stripTags(th)),
        )
      }
      continue
    }
    const rawCells = row.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || []
    if (rawCells.length < 2) continue
    const texts = rawCells.map((c) => stripTags(c))
    // 若无表头，用列序号
    const cols = headers.length
      ? headers
      : texts.map((_, i) => (i === 0 ? '名次' : i === 1 ? '名称' : `列${i + 1}`))
    const width = Math.min(cols.length, texts.length)
    const cells: Record<string, string> = {}
    for (let i = 0; i < width; i++) cells[cols[i]] = texts[i] || ''

    const titleHeader = cols.find((h) => /^(App|剧名|名称|标题)$/i.test(h)) || cols[1] || '名称'
    const titleIdx = Math.max(0, cols.indexOf(titleHeader))
    const titleCell = rawCells[titleIdx] || rawCells[1] || ''
    const href = titleCell.match(/href="([^"]+)"/i)?.[1] || null
    const title = stripTags(titleCell.replace(/<span[\s\S]*?<\/span>/gi, ' ')).trim()
      || cellByHeader(cells, 'App', '剧名', '名称', '标题')
      || ''
    if (!title) continue

    const rankRaw = cellByHeader(cells, '名次', '排名', '#') || texts[0]
    const rank = Number(String(rankRaw).replace(/[^\d]/g, '')) || items.length + 1
    const genreCellHtml = rawCells[cols.indexOf(cols.find((h) => /题材/.test(h)) || '')] || ''
    const typeMatch = String(genreCellHtml).match(/t-(comic|live|ai)[^"]*"[^>]*>([^<]+)/i)

    items.push({
      rank,
      title,
      url: href ? decodeAttr(href) : null,
      content_type: typeMatch ? stripTags(typeMatch[2]) : cellByHeader(cells, '内容类型', '类型'),
      genre: cellByHeader(cells, '题材 / 角色', '题材', '开发商'),
      tags: cellByHeader(cells, '标签', '版本更新'),
      heat: cellByHeader(cells, '热度', '播放量'),
      score: cellByHeader(cells, '评分'),
      collect: cellByHeader(cells, '收藏', '评分人数'),
      like: cellByHeader(cells, '点赞'),
      is_new: /新剧/.test(titleCell) || texts.some((t) => t.includes('新剧')),
      cells,
    })
  }

  return { headers: headers.length ? headers : uniqueHeaders(Object.keys(items[0]?.cells || {})), items }
}

function resolveGroupAt(offset: number, sections: Array<{ start: number; key: DramaRankingBoard['group_key']; label: string }>) {
  let current = sections[0] || { key: 'other' as const, label: '其他' }
  for (const sec of sections) {
    if (offset >= sec.start) current = sec
  }
  return current
}

function collectSectionMarks(raw: string) {
  const marks: Array<{ start: number; key: DramaRankingGroupKey; label: string }> = [
    { start: 0, key: 'other', label: DRAMA_RANKING_GROUP_LABELS.other },
  ]
  const re = /<h2[^>]*>([\s\S]*?)<\/h2>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(raw))) {
    const label = stripTags(m[1]).replace(/\s+/g, ' ').trim()
    if (/中国区|漫剧\/短剧平台.*App\s*Store|App\s*Store.*中国/i.test(label)) {
      marks.push({ start: m.index, key: 'cn_appstore', label: DRAMA_RANKING_GROUP_LABELS.cn_appstore })
    } else if (/海外.*App\s*Store|一、.*App\s*Store/i.test(label)) {
      marks.push({ start: m.index, key: 'overseas_appstore', label: DRAMA_RANKING_GROUP_LABELS.overseas_appstore })
    } else if (/海外.*平台|平台站内/i.test(label)) {
      marks.push({ start: m.index, key: 'overseas_platform', label: DRAMA_RANKING_GROUP_LABELS.overseas_platform })
    } else if (/衍生榜单|国内\s*·\s*衍生/i.test(label)) {
      marks.push({ start: m.index, key: 'derived', label: DRAMA_RANKING_GROUP_LABELS.derived })
    } else if (/爱奇艺|网剧/i.test(label)) {
      marks.push({ start: m.index, key: 'iqiyi', label: DRAMA_RANKING_GROUP_LABELS.iqiyi })
    } else if (/知乎/i.test(label)) {
      marks.push({ start: m.index, key: 'zhihu', label: DRAMA_RANKING_GROUP_LABELS.zhihu })
    } else if (/番茄|网文/i.test(label)) {
      marks.push({ start: m.index, key: 'fanqie', label: DRAMA_RANKING_GROUP_LABELS.fanqie })
    } else if (/国内.*红果|红果短剧|三、.*国内/i.test(label)) {
      marks.push({ start: m.index, key: 'domestic', label: DRAMA_RANKING_GROUP_LABELS.domestic })
    } else if (/分榜|综合热度/i.test(label) && !marks.some((x) => x.key === 'domestic')) {
      marks.push({ start: m.index, key: 'domestic', label: DRAMA_RANKING_GROUP_LABELS.domestic })
    }
  }
  // 旧版纯红果总表：无「国内」h2 时，默认整份算国内
  if (!marks.some((x) => x.key === 'domestic') && /热播榜|红果/.test(raw)) {
    marks.push({ start: 0, key: 'domestic', label: DRAMA_RANKING_GROUP_LABELS.domestic })
  }
  return marks
}

export function parseRankingHtml(html: string, rankingDateHint?: string | null): DramaRankingPayload {
  const raw = String(html || '')
  const titleMatch = raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
  const title = stripTags(titleMatch?.[1] || '短剧数据总表') || '短剧数据总表'
  const dateFromBody = raw.match(/(\d{4}-\d{2}-\d{2})/)?.[1] || null
  const rankingDate = normalizeRankingDate(rankingDateHint || dateFromBody)
  const sections = collectSectionMarks(raw)

  let top20: DramaRankingItem[] = []
  const topIdx = raw.search(/综合热度\s*TOP\s*20/i)
  if (topIdx >= 0) {
    const chunk = raw.slice(topIdx, topIdx + 80_000)
    const table = chunk.match(/<table[\s\S]*?<\/table>/i)?.[0]
    if (table) top20 = parseGenericTable(table).items
  }

  const boards: DramaRankingBoard[] = []
  // 兼容有/无 id 的 details
  const detailsRe = /<details\b([^>]*)>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi
  let m: RegExpExecArray | null
  let idx = 0
  while ((m = detailsRe.exec(raw))) {
    const attrs = m[1] || ''
    const id = attrs.match(/\bid=["']([^"']+)["']/i)?.[1] || `b${idx}`
    const name = stripTags(m[2].replace(/<span[\s\S]*?<\/span>/gi, ' ')).replace(/\s+/g, ' ').trim()
    const parsed = parseDetailsTables(m[3] || '')
    const group = resolveGroupAt(m.index, sections)
    boards.push({
      id,
      name: name || id,
      group: group.label,
      group_key: group.key,
      headers: parsed.headers,
      item_count: parsed.items.length,
      items: parsed.items,
    })
    idx += 1
  }

  const groupOrder: DramaRankingGroupKey[] = [
    'overseas_appstore',
    'overseas_platform',
    'domestic',
    'derived',
    'iqiyi',
    'fanqie',
    'zhihu',
    'cn_appstore',
    'other',
  ]
  const groups = groupOrder
    .filter((key) => boards.some((b) => b.group_key === key) || (key === 'domestic' && top20.length > 0))
    .map((key) => {
      const hit = boards.find((b) => b.group_key === key)
      return { key, label: hit?.group || DRAMA_RANKING_GROUP_LABELS[key] }
    })

  return { title, ranking_date: rankingDate, groups, top20, boards }
}

export function hashDramaRankingKey(raw: string) {
  return createHash('sha256').update(String(raw)).digest('hex')
}

export function isDramaRankingKey(raw: string) {
  return String(raw || '').startsWith(DRAMA_RANKING_KEY_PREFIX)
}

export function generateDramaRankingKey() {
  const secret = randomBytes(24).toString('hex')
  const raw = `${DRAMA_RANKING_KEY_PREFIX}${secret}`
  return {
    raw,
    prefix: raw.slice(0, 10),
    hash: hashDramaRankingKey(raw),
  }
}

export function resolveDramaRankingKey(raw: string): DramaRankingIngestKeyRow | null {
  const token = String(raw || '').trim()
  if (!isDramaRankingKey(token)) return null
  const hash = hashDramaRankingKey(token)
  const [row] = db.select().from(schema.dramaRankingIngestKeys)
    .where(and(eq(schema.dramaRankingIngestKeys.tokenHash, hash), isNull(schema.dramaRankingIngestKeys.revokedAt)))
    .all()
  if (!row) return null
  try {
    db.update(schema.dramaRankingIngestKeys)
      .set({ lastUsedAt: now() })
      .where(eq(schema.dramaRankingIngestKeys.id, row.id))
      .run()
  } catch { /* ignore */ }
  return row
}

export function listDramaRankingKeys() {
  return db.select().from(schema.dramaRankingIngestKeys)
    .orderBy(desc(schema.dramaRankingIngestKeys.id))
    .all()
}

export function serializeDramaRankingKey(row: DramaRankingIngestKeyRow) {
  return {
    id: row.id,
    name: row.name,
    token_prefix: row.tokenPrefix,
    last_used_at: row.lastUsedAt,
    revoked_at: row.revokedAt,
    created_at: row.createdAt,
    created_by: row.createdBy,
    is_active: !row.revokedAt,
  }
}

export function createDramaRankingKey(name: string, createdBy?: number | null) {
  const label = String(name || '').trim() || '本地日更上传'
  const generated = generateDramaRankingKey()
  const ts = now()
  const res = db.insert(schema.dramaRankingIngestKeys).values({
    name: label,
    tokenPrefix: generated.prefix,
    tokenHash: generated.hash,
    createdBy: createdBy ?? null,
    createdAt: ts,
  }).run()
  const id = Number(res.lastInsertRowid)
  const [row] = db.select().from(schema.dramaRankingIngestKeys).where(eq(schema.dramaRankingIngestKeys.id, id)).all()
  return { key: row!, raw: generated.raw }
}

export function revokeDramaRankingKey(id: number) {
  const [row] = db.select().from(schema.dramaRankingIngestKeys)
    .where(eq(schema.dramaRankingIngestKeys.id, id))
    .all()
  if (!row || row.revokedAt) return null
  const ts = now()
  db.update(schema.dramaRankingIngestKeys)
    .set({ revokedAt: ts })
    .where(eq(schema.dramaRankingIngestKeys.id, id))
    .run()
  return { ...row, revokedAt: ts }
}

function ensureRankingDir() {
  const dir = path.join(STORAGE_ROOT, 'drama-rankings')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function ingestRankingHtml(opts: {
  html: string
  rankingDate?: string | null
  sourceFilename?: string | null
}): {
  snapshot: DramaRankingSnapshotRow
  created: boolean
  payload: DramaRankingPayload
} {
  const html = String(opts.html || '')
  if (html.length < 200 || !/<html[\s>]/i.test(html)) {
    throw new Error('请上传完整的榜单 HTML 文件')
  }
  const rankingDate = normalizeRankingDate(opts.rankingDate, opts.sourceFilename)
  const payload = parseRankingHtml(html, rankingDate)
  payload.ranking_date = rankingDate

  const dir = ensureRankingDir()
  const fileName = `${rankingDate}.html`
  const abs = path.join(dir, fileName)
  fs.writeFileSync(abs, html, 'utf8')
  const htmlPath = `static/drama-rankings/${fileName}`
  const boardCount = payload.boards.length
  const itemCount = payload.boards.reduce((n, b) => n + b.items.length, 0) + payload.top20.length
  const ts = now()
  const payloadJson = JSON.stringify(payload)

  const [existing] = db.select().from(schema.dramaRankingSnapshots)
    .where(eq(schema.dramaRankingSnapshots.rankingDate, rankingDate))
    .all()

  if (existing) {
    db.update(schema.dramaRankingSnapshots)
      .set({
        title: payload.title,
        htmlPath,
        payloadJson,
        sourceFilename: opts.sourceFilename || existing.sourceFilename,
        byteSize: Buffer.byteLength(html, 'utf8'),
        boardCount,
        itemCount,
        uploadedAt: ts,
        updatedAt: ts,
      })
      .where(eq(schema.dramaRankingSnapshots.id, existing.id))
      .run()
    const [row] = db.select().from(schema.dramaRankingSnapshots)
      .where(eq(schema.dramaRankingSnapshots.id, existing.id))
      .all()
    return { snapshot: row!, created: false, payload }
  }

  const res = db.insert(schema.dramaRankingSnapshots).values({
    rankingDate,
    title: payload.title,
    htmlPath,
    payloadJson,
    sourceFilename: opts.sourceFilename || null,
    byteSize: Buffer.byteLength(html, 'utf8'),
    boardCount,
    itemCount,
    uploadedAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(res.lastInsertRowid)
  const [row] = db.select().from(schema.dramaRankingSnapshots)
    .where(eq(schema.dramaRankingSnapshots.id, id))
    .all()
  return { snapshot: row!, created: true, payload }
}

export function listRankingDates(limit = 60) {
  return db.select({
    id: schema.dramaRankingSnapshots.id,
    ranking_date: schema.dramaRankingSnapshots.rankingDate,
    title: schema.dramaRankingSnapshots.title,
    board_count: schema.dramaRankingSnapshots.boardCount,
    item_count: schema.dramaRankingSnapshots.itemCount,
    uploaded_at: schema.dramaRankingSnapshots.uploadedAt,
    updated_at: schema.dramaRankingSnapshots.updatedAt,
    html_path: schema.dramaRankingSnapshots.htmlPath,
  }).from(schema.dramaRankingSnapshots)
    .orderBy(desc(schema.dramaRankingSnapshots.rankingDate))
    .limit(Math.min(200, Math.max(1, limit)))
    .all()
}

export function getRankingByDate(rankingDate: string): {
  meta: ReturnType<typeof serializeSnapshotMeta>
  payload: DramaRankingPayload
} | null {
  const date = normalizeRankingDate(rankingDate)
  const [row] = db.select().from(schema.dramaRankingSnapshots)
    .where(eq(schema.dramaRankingSnapshots.rankingDate, date))
    .all()
  if (!row) return null
  let payload: DramaRankingPayload
  try {
    payload = JSON.parse(row.payloadJson || '{}') as DramaRankingPayload
  } catch {
    payload = { title: row.title, ranking_date: row.rankingDate, groups: [], top20: [], boards: [] }
  }
  return { meta: serializeSnapshotMeta(row), payload }
}

export function getLatestRanking() {
  const [row] = db.select().from(schema.dramaRankingSnapshots)
    .orderBy(desc(schema.dramaRankingSnapshots.rankingDate))
    .limit(1)
    .all()
  if (!row) return null
  return getRankingByDate(row.rankingDate)
}

export function serializeSnapshotMeta(row: DramaRankingSnapshotRow) {
  return {
    id: row.id,
    ranking_date: row.rankingDate,
    title: row.title,
    html_url: `/${row.htmlPath.replace(/^\/+/, '')}`,
    board_count: row.boardCount,
    item_count: row.itemCount,
    byte_size: row.byteSize,
    source_filename: row.sourceFilename,
    uploaded_at: row.uploadedAt,
    updated_at: row.updatedAt,
  }
}
