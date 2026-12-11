import { sqlite } from '../db/index.js'

export interface HomeCampaignSeat {
  name: string
  quota: string
  amount: string
  when: string
}

export interface HomeCampaignInput {
  title?: unknown
  status?: unknown
  posterKicker?: unknown
  posterAmount?: unknown
  posterUnit?: unknown
  summary?: unknown
  periodLabel?: unknown
  seats?: unknown
  rules?: unknown
  published?: unknown
  sortOrder?: unknown
}

export interface HomeCampaignView {
  id: number
  title: string
  status: string
  posterKicker: string
  posterAmount: string
  posterUnit: string
  summary: string
  periodLabel: string
  seats: HomeCampaignSeat[]
  rules: string[]
  published: boolean
  sortOrder: number
}

interface HomeCampaignRow {
  id: number
  title: string
  status_label: string
  poster_kicker: string
  poster_amount: string
  poster_unit: string
  summary: string
  period_label: string
  seats_json: string
  rules_json: string
  published: number
  sort_order: number
}

function clip(value: unknown, max: number) {
  return String(value ?? '').trim().slice(0, max)
}

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function toView(row: HomeCampaignRow): HomeCampaignView {
  const seats = parseJson<HomeCampaignSeat[]>(row.seats_json, [])
  const rules = parseJson<string[]>(row.rules_json, [])
  return {
    id: row.id,
    title: row.title,
    status: row.status_label,
    posterKicker: row.poster_kicker,
    posterAmount: row.poster_amount,
    posterUnit: row.poster_unit,
    summary: row.summary,
    periodLabel: row.period_label,
    seats: Array.isArray(seats) ? seats : [],
    rules: Array.isArray(rules) ? rules : [],
    published: row.published === 1,
    sortOrder: row.sort_order,
  }
}

function normalize(input: HomeCampaignInput): { error: string } | { value: Omit<HomeCampaignView, 'id'> } {
  const title = clip(input.title, 40)
  if (!title) return { error: '请填写活动标题' }
  const seatsRaw = Array.isArray(input.seats) ? input.seats : []
  const seats: HomeCampaignSeat[] = []
  for (const item of seatsRaw.slice(0, 8)) {
    if (!item || typeof item !== 'object') continue
    const seat = item as Record<string, unknown>
    const name = clip(seat.name, 24)
    if (!name) continue
    seats.push({
      name,
      quota: clip(seat.quota, 24),
      amount: clip(seat.amount, 24),
      when: clip(seat.when, 80),
    })
  }
  const rules = (Array.isArray(input.rules) ? input.rules : [])
    .map((line) => clip(line, 200))
    .filter(Boolean)
    .slice(0, 12)
  const sortOrder = Number(input.sortOrder)
  return {
    value: {
      title,
      status: clip(input.status, 12) || '进行中',
      posterKicker: clip(input.posterKicker, 24),
      posterAmount: clip(input.posterAmount, 16),
      posterUnit: clip(input.posterUnit, 8) || '元',
      summary: clip(input.summary, 200),
      periodLabel: clip(input.periodLabel, 40),
      seats,
      rules,
      published: input.published === false || input.published === 0 || input.published === '0' ? false : true,
      sortOrder: Number.isFinite(sortOrder) ? Math.round(sortOrder) : 0,
    },
  }
}

export function listHomeCampaigns(publishedOnly: boolean): HomeCampaignView[] {
  const sql = publishedOnly
    ? 'SELECT * FROM home_campaigns WHERE published = 1 ORDER BY sort_order ASC, id DESC'
    : 'SELECT * FROM home_campaigns ORDER BY sort_order ASC, id DESC'
  const rows = sqlite.prepare(sql).all() as HomeCampaignRow[]
  return rows.map(toView)
}

export function getHomeCampaign(id: number): HomeCampaignView | null {
  if (!Number.isFinite(id) || id <= 0) return null
  const row = sqlite.prepare('SELECT * FROM home_campaigns WHERE id = ?').get(id) as HomeCampaignRow | undefined
  return row ? toView(row) : null
}

export function createHomeCampaign(input: HomeCampaignInput): { error: string } | { item: HomeCampaignView } {
  const normalized = normalize(input)
  if ('error' in normalized) return normalized
  const now = new Date().toISOString()
  const value = normalized.value
  const result = sqlite.prepare(`
    INSERT INTO home_campaigns (
      title, status_label, poster_kicker, poster_amount, poster_unit,
      summary, period_label, seats_json, rules_json, published, sort_order,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    value.title,
    value.status,
    value.posterKicker,
    value.posterAmount,
    value.posterUnit,
    value.summary,
    value.periodLabel,
    JSON.stringify(value.seats),
    JSON.stringify(value.rules),
    value.published ? 1 : 0,
    value.sortOrder,
    now,
    now,
  )
  const item = getHomeCampaign(Number(result.lastInsertRowid))
  if (!item) return { error: '保存失败' }
  return { item }
}

export function updateHomeCampaign(id: number, input: HomeCampaignInput): { error: string } | { item: HomeCampaignView } {
  if (!getHomeCampaign(id)) return { error: '活动不存在' }
  const normalized = normalize(input)
  if ('error' in normalized) return normalized
  const value = normalized.value
  sqlite.prepare(`
    UPDATE home_campaigns SET
      title = ?, status_label = ?, poster_kicker = ?, poster_amount = ?, poster_unit = ?,
      summary = ?, period_label = ?, seats_json = ?, rules_json = ?, published = ?, sort_order = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    value.title,
    value.status,
    value.posterKicker,
    value.posterAmount,
    value.posterUnit,
    value.summary,
    value.periodLabel,
    JSON.stringify(value.seats),
    JSON.stringify(value.rules),
    value.published ? 1 : 0,
    value.sortOrder,
    new Date().toISOString(),
    id,
  )
  const item = getHomeCampaign(id)
  if (!item) return { error: '保存失败' }
  return { item }
}

export function deleteHomeCampaign(id: number) {
  if (!getHomeCampaign(id)) return false
  sqlite.prepare('DELETE FROM home_campaigns WHERE id = ?').run(id)
  return true
}
