/**
 * 数据榜单：用户只读 + 管理端通讯 Key。
 * 上传入口见 drama-rankings-ingest（挂在 requireAuth 之前）。
 */
import { Hono } from 'hono'
import { getAuthUser, requireAdmin } from '../middleware/auth.js'
import { success, created, badRequest, notFound } from '../utils/response.js'
import {
  createDramaRankingKey,
  getLatestRanking,
  getRankingByDate,
  listDramaRankingKeys,
  listRankingDates,
  revokeDramaRankingKey,
  serializeDramaRankingKey,
} from '../services/drama-rankings.js'
import {
  getDramaById,
  getDramaCatalogMeta,
  listRankBoards,
  queryDramaCatalog,
  queryRankBoard,
} from '../services/drama-catalog.js'
import { sqlite } from '../db/index.js'

const app = new Hono()

app.get('/', (c) => {
  getAuthUser(c)
  const limit = Number(c.req.query('limit') || 60)
  const dates = listRankingDates(limit)
  const latest = dates[0] || null
  return success(c, { items: dates, latest })
})

app.get('/latest', (c) => {
  getAuthUser(c)
  const data = getLatestRanking()
  if (!data) return notFound(c, '暂无榜单数据，请等待今日上传')
  return success(c, data)
})

app.get('/dates/:date', (c) => {
  getAuthUser(c)
  const date = String(c.req.param('date') || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return badRequest(c, '日期格式应为 YYYY-MM-DD')
  const data = getRankingByDate(date)
  if (!data) return notFound(c, `未找到 ${date} 的榜单`)
  return success(c, data)
})

/** L2 剧目总库 meta */
app.get('/catalog/meta', (c) => {
  getAuthUser(c)
  return success(c, getDramaCatalogMeta())
})

/** L2 剧目总库列表 */
app.get('/catalog', (c) => {
  getAuthUser(c)
  const data = queryDramaCatalog({
    q: c.req.query('q') || undefined,
    content_type: c.req.query('content_type') || undefined,
    genre: c.req.query('genre') || undefined,
    is_new: c.req.query('is_new') || undefined,
    sort: c.req.query('sort') || undefined,
    order: (c.req.query('order') as 'asc' | 'desc') || undefined,
    page: Number(c.req.query('page') || 1),
    page_size: Number(c.req.query('page_size') || 30),
  })
  return success(c, data)
})

app.get('/catalog/:seriesId', (c) => {
  getAuthUser(c)
  const seriesId = String(c.req.param('seriesId') || '').trim()
  if (!seriesId) return badRequest(c, '缺少 series_id')
  const data = getDramaById(seriesId)
  if (!data) return notFound(c, '剧目不存在')
  return success(c, data)
})

/** L2 分榜日期列表 */
app.get('/facts/dates', (c) => {
  getAuthUser(c)
  const rows = sqlite.prepare(`
    SELECT date, COUNT(*) AS item_count, COUNT(DISTINCT board_key) AS board_count
    FROM drama_rank_facts
    GROUP BY date
    ORDER BY date DESC
    LIMIT ?
  `).all(Number(c.req.query('limit') || 90)) as Array<{ date: string; item_count: number; board_count: number }>
  return success(c, { items: rows, latest: rows[0] || null })
})

app.get('/facts/boards', (c) => {
  getAuthUser(c)
  return success(c, listRankBoards(c.req.query('date') || null))
})

app.get('/facts/board', (c) => {
  getAuthUser(c)
  const boardKey = String(c.req.query('board_key') || '').trim()
  if (!boardKey) return badRequest(c, '缺少 board_key')
  try {
    const data = queryRankBoard({
      date: c.req.query('date') || undefined,
      board_key: boardKey,
      page: Number(c.req.query('page') || 1),
      page_size: Number(c.req.query('page_size') || 50),
    })
    return success(c, data)
  } catch (err: unknown) {
    return badRequest(c, err instanceof Error ? err.message : '查询失败')
  }
})

/** 管理端：通讯 Key 列表 */
app.get('/keys', requireAdmin, (c) => {
  const items = listDramaRankingKeys().map(serializeDramaRankingKey)
  return success(c, { items })
})

app.post('/keys', requireAdmin, async (c) => {
  const user = getAuthUser(c)
  let body: Record<string, unknown> = {}
  try {
    body = await c.req.json()
  } catch { /* empty ok */ }
  const name = String(body.name || body.label || '').trim()
  const active = listDramaRankingKeys().filter((k) => !k.revokedAt)
  if (active.length >= 20) {
    return badRequest(c, '最多保留 20 个有效通讯 Key，请先吊销不用的')
  }
  const { key, raw } = createDramaRankingKey(name || '本地日更上传', user.id)
  return created(c, {
    ...serializeDramaRankingKey(key),
    access_token: raw,
    hint: '请立即复制发给本地上传脚本；关闭后无法再次查看完整密钥',
    ingest_url: '/api/v1/drama-rankings/ingest',
  })
})

app.delete('/keys/:id', requireAdmin, (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')
  const row = revokeDramaRankingKey(id)
  if (!row) return notFound(c, '密钥不存在或已吊销')
  return success(c, serializeDramaRankingKey(row))
})

export default app
