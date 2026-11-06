/**
 * 实战营 / 训练营团队：按上海日历日统计生图、生视频、积分消耗与余额
 */
import { sqlite } from '../db/index.js'
import { COURSE_TEAM_NAME } from './comic-course.js'

const CAMP_TEAM_NAMES = [COURSE_TEAM_NAME, '实训营', '训练营']

function shanghaiDateString(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const utc = Date.UTC(y, (m || 1) - 1, (d || 1) + days)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(utc))
}

/** 上海日历日 → UTC ISO 半开区间 [start, end) */
export function shanghaiDayRange(dateStr: string): { start: string; end: string } {
  const start = new Date(`${dateStr}T00:00:00+08:00`)
  const end = new Date(start.getTime() + 86400000)
  return { start: start.toISOString(), end: end.toISOString() }
}

function isYmd(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

type TeamRow = { id: number; name: string }

function listCampTeams(): TeamRow[] {
  const rows = sqlite.prepare(`
    SELECT id, name FROM teams
    WHERE name IN (${CAMP_TEAM_NAMES.map(() => '?').join(',')})
    ORDER BY CASE name WHEN ? THEN 0 ELSE 1 END, id
  `).all(...CAMP_TEAM_NAMES, COURSE_TEAM_NAME) as TeamRow[]
  return rows
}

type MemberRow = {
  user_id: number
  username: string
  display_name: string
  team_role: string
  credits_balance: number
  is_active: number
}

/** 只统计学员：排除站点管理员，以及在任一营团队里是所有者/管理员的账号 */
function listCampMembers(): { teams: TeamRow[]; members: MemberRow[] } {
  const teams = listCampTeams()
  if (!teams.length) return { teams, members: [] }
  const ids = teams.map((t) => t.id)
  const ph = ids.map(() => '?').join(',')
  const members = sqlite.prepare(`
    SELECT
      u.id AS user_id,
      u.username AS username,
      COALESCE(NULLIF(u.display_name, ''), u.username) AS display_name,
      tm.role AS team_role,
      COALESCE(u.credits_balance, 0) AS credits_balance,
      COALESCE(u.is_active, 1) AS is_active
    FROM team_members tm
    INNER JOIN users u ON u.id = tm.user_id
    WHERE tm.team_id IN (${ph})
      AND LOWER(COALESCE(u.role, '')) <> 'admin'
      AND u.id NOT IN (
        SELECT user_id FROM team_members
        WHERE team_id IN (${ph}) AND LOWER(COALESCE(role, '')) IN ('owner', 'admin')
      )
    GROUP BY u.id
    ORDER BY u.id
  `).all(...ids, ...ids) as MemberRow[]
  return { teams, members }
}

type SplitCount = { ok: number; fail: number; pending: number; total: number }

function emptySplit(): SplitCount {
  return { ok: 0, fail: 0, pending: 0, total: 0 }
}

function toSplitMap(rows: Array<{ user_id: number; ok: number; fail: number; pending: number; total: number }>) {
  const map = new Map<number, SplitCount>()
  for (const row of rows) {
    map.set(Number(row.user_id), {
      ok: Number(row.ok) || 0,
      fail: Number(row.fail) || 0,
      pending: Number(row.pending) || 0,
      total: Number(row.total) || 0,
    })
  }
  return map
}

function statusOkSql(col = 'status') {
  return `LOWER(COALESCE(${col}, '')) IN ('completed', 'success', 'succeeded')`
}
function statusFailSql(col = 'status') {
  return `LOWER(COALESCE(${col}, '')) IN ('failed', 'error', 'cancelled', 'canceled')`
}

/** created_at 可能是 ISO(Z) 或无时区空格格式；两路都按 Unix 秒对齐上海日区间 */
function createdAtInRangeSql(alias: string): string {
  return `(
    (${alias}.created_at >= ? AND ${alias}.created_at < ?)
    OR (
      strftime('%s', ${alias}.created_at) IS NOT NULL
      AND strftime('%s', ${alias}.created_at) >= strftime('%s', ?)
      AND strftime('%s', ${alias}.created_at) < strftime('%s', ?)
    )
  )`
}

function countImagesByUser(userIds: number[], start: string, end: string) {
  if (!userIds.length) return new Map<number, SplitCount>()
  const ph = userIds.map(() => '?').join(',')
  const range = createdAtInRangeSql('ig')
  const ok = statusOkSql('ig.status')
  const fail = statusFailSql('ig.status')
  const rows = sqlite.prepare(`
    SELECT
      ct.user_id AS user_id,
      SUM(CASE WHEN ${ok} THEN 1 ELSE 0 END) AS ok,
      SUM(CASE WHEN ${fail} THEN 1 ELSE 0 END) AS fail,
      SUM(CASE WHEN NOT (${ok}) AND NOT (${fail}) THEN 1 ELSE 0 END) AS pending,
      COUNT(*) AS total
    FROM image_generations ig
    INNER JOIN credit_transactions ct ON ct.id = ig.credit_transaction_id
    WHERE ${range}
      AND ct.user_id IN (${ph})
    GROUP BY ct.user_id
  `).all(start, end, start, end, ...userIds) as Array<{
    user_id: number
    ok: number
    fail: number
    pending: number
    total: number
  }>
  return toSplitMap(rows)
}

function countVideosByUser(userIds: number[], start: string, end: string) {
  if (!userIds.length) return new Map<number, SplitCount>()
  const ph = userIds.map(() => '?').join(',')
  const ok = statusOkSql('status')
  const fail = statusFailSql('status')
  const rows = sqlite.prepare(`
    SELECT
      user_id AS user_id,
      SUM(CASE WHEN ${ok} THEN 1 ELSE 0 END) AS ok,
      SUM(CASE WHEN ${fail} THEN 1 ELSE 0 END) AS fail,
      SUM(CASE WHEN NOT (${ok}) AND NOT (${fail}) THEN 1 ELSE 0 END) AS pending,
      COUNT(*) AS total
    FROM video_generations
    WHERE ${createdAtInRangeSql('video_generations')}
      AND user_id IN (${ph})
      AND (deleted_at IS NULL OR deleted_at = '')
    GROUP BY user_id
  `).all(start, end, start, end, ...userIds) as Array<{
    user_id: number
    ok: number
    fail: number
    pending: number
    total: number
  }>
  return toSplitMap(rows)
}

type SpentSplit = { charged: number; refunded: number; net: number }

function spentByUser(userIds: number[], start: string, end: string) {
  if (!userIds.length) return new Map<number, SpentSplit>()
  const ph = userIds.map(() => '?').join(',')
  const rows = sqlite.prepare(`
    SELECT c.user_id AS user_id,
           COALESCE(SUM(CASE WHEN c.amount < 0 THEN -c.amount ELSE 0 END), 0) AS charged,
           COALESCE(SUM(CASE WHEN r.id IS NOT NULL THEN
             CASE WHEN c.amount < 0 THEN -c.amount ELSE 0 END
           ELSE 0 END), 0) AS refunded
    FROM credit_transactions c
    LEFT JOIN credit_transactions r
      ON r.type = 'refund'
     AND CAST(json_extract(r.metadata, '$.charge_tx_id') AS INTEGER) = c.id
    WHERE ${createdAtInRangeSql('c')}
      AND c.user_id IN (${ph})
      AND c.type = 'charge'
    GROUP BY c.user_id
  `).all(start, end, start, end, ...userIds) as Array<{ user_id: number; charged: number; refunded: number }>
  const map = new Map<number, SpentSplit>()
  for (const row of rows) {
    const charged = Number(row.charged) || 0
    const refunded = Number(row.refunded) || 0
    map.set(Number(row.user_id), {
      charged,
      refunded,
      net: Math.max(0, charged - refunded),
    })
  }
  return map
}

function dayEndBalanceByUser(userIds: number[], end: string, live: Map<number, number>, useLive: boolean) {
  const out = new Map<number, number | null>()
  if (useLive) {
    for (const id of userIds) out.set(id, live.get(id) ?? 0)
    return out
  }
  if (!userIds.length) return out
  const ph = userIds.map(() => '?').join(',')
  const rows = sqlite.prepare(`
    SELECT t.user_id AS user_id, t.balance_after AS balance_after
    FROM credit_transactions t
    INNER JOIN (
      SELECT user_id, MAX(id) AS max_id
      FROM credit_transactions
      WHERE created_at < ?
        AND user_id IN (${ph})
      GROUP BY user_id
    ) last ON last.max_id = t.id
  `).all(end, ...userIds) as Array<{ user_id: number; balance_after: number }>
  const found = new Map(rows.map((r) => [Number(r.user_id), Number(r.balance_after)]))
  for (const id of userIds) {
    out.set(id, found.has(id) ? found.get(id)! : live.get(id) ?? 0)
  }
  return out
}

export function getCampTeamDayStats(dateRaw?: string) {
  const today = shanghaiDateString()
  const date = isYmd(String(dateRaw || '').trim()) ? String(dateRaw).trim() : today
  const { start, end } = shanghaiDayRange(date)
  const { teams, members } = listCampMembers()
  const userIds = members.map((m) => m.user_id)
  const live = new Map(members.map((m) => [m.user_id, Number(m.credits_balance) || 0]))
  const images = countImagesByUser(userIds, start, end)
  const videos = countVideosByUser(userIds, start, end)
  const spent = spentByUser(userIds, start, end)
  const balances = dayEndBalanceByUser(userIds, end, live, date >= today)

  const items = members.map((m) => {
    const image = images.get(m.user_id) || emptySplit()
    const video = videos.get(m.user_id) || emptySplit()
    const credit = spent.get(m.user_id) || { charged: 0, refunded: 0, net: 0 }
    const balance = balances.get(m.user_id) ?? 0
    return {
      user_id: m.user_id,
      username: m.username,
      display_name: m.display_name,
      team_role: m.team_role,
      is_active: !!m.is_active,
      images: image.total,
      images_ok: image.ok,
      images_fail: image.fail,
      images_pending: image.pending,
      videos: video.total,
      videos_ok: video.ok,
      videos_fail: video.fail,
      videos_pending: video.pending,
      credits_charged: credit.charged,
      credits_refunded: credit.refunded,
      credits_spent: credit.net,
      balance,
      current_balance: live.get(m.user_id) || 0,
    }
  })

  const totals = items.reduce((acc, row) => {
    acc.images += row.images
    acc.images_ok += row.images_ok
    acc.images_fail += row.images_fail
    acc.images_pending += row.images_pending
    acc.videos += row.videos
    acc.videos_ok += row.videos_ok
    acc.videos_fail += row.videos_fail
    acc.videos_pending += row.videos_pending
    acc.credits_charged += row.credits_charged
    acc.credits_refunded += row.credits_refunded
    acc.credits_spent += row.credits_spent
    acc.balance += Number(row.balance) || 0
    acc.current_balance += row.current_balance
    return acc
  }, {
    members: items.length,
    images: 0,
    images_ok: 0,
    images_fail: 0,
    images_pending: 0,
    videos: 0,
    videos_ok: 0,
    videos_fail: 0,
    videos_pending: 0,
    credits_charged: 0,
    credits_refunded: 0,
    credits_spent: 0,
    balance: 0,
    current_balance: 0,
  })

  return {
    timezone: 'Asia/Shanghai',
    today,
    date,
    is_today: date === today,
    is_future: date > today,
    teams: teams.map((t) => ({ id: t.id, name: t.name })),
    team_name: teams[0]?.name || COURSE_TEAM_NAME,
    range: { start, end },
    totals,
    items,
  }
}

/** 默认：截至今天往前 days 天；按日期倒序返回（最新一天在前） */
export function getCampTeamRangeStats(fromRaw?: string, toRaw?: string, days = 14) {
  const today = shanghaiDateString()
  const maxSpan = 62
  const span = Math.min(maxSpan, Math.max(1, Math.floor(days) || 14))
  const fromIn = isYmd(String(fromRaw || '').trim()) ? String(fromRaw).trim() : ''
  const toIn = isYmd(String(toRaw || '').trim()) ? String(toRaw).trim() : ''
  let to = toIn || (fromIn ? addDays(fromIn, span - 1) : today)
  let from = fromIn || addDays(to, -(span - 1))
  if (to > today) to = today
  if (from > to) from = to
  const out: Array<{
    date: string
    is_today: boolean
    is_future: boolean
    images: number
    images_ok: number
    images_fail: number
    videos: number
    videos_ok: number
    videos_fail: number
    credits_spent: number
    credits_refunded: number
    balance: number
    members: number
  }> = []
  let cursor = to
  let n = 0
  while (cursor >= from && n < maxSpan) {
    const day = getCampTeamDayStats(cursor)
    out.push({
      date: day.date,
      is_today: day.is_today,
      is_future: day.is_future,
      images: day.totals.images,
      images_ok: day.totals.images_ok,
      images_fail: day.totals.images_fail,
      videos: day.totals.videos,
      videos_ok: day.totals.videos_ok,
      videos_fail: day.totals.videos_fail,
      credits_spent: day.totals.credits_spent,
      credits_refunded: day.totals.credits_refunded,
      balance: day.totals.balance,
      members: day.totals.members,
    })
    cursor = addDays(cursor, -1)
    n += 1
  }
  return {
    timezone: 'Asia/Shanghai',
    today,
    from,
    to,
    team_name: listCampTeams()[0]?.name || COURSE_TEAM_NAME,
    days: out,
  }
}
