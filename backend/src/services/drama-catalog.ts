/**
 * L2 剧目维表 + 榜单事实表：jsonl 入库与查询。
 */
import { and, asc, desc, eq, like, or, sql } from 'drizzle-orm'
import { db, schema, sqlite } from '../db/index.js'
import { now } from '../utils/response.js'
import { normalizeRankingDate } from './drama-rankings.js'

function asText(v: unknown) {
  if (v == null) return null
  const s = String(v).trim()
  return s || null
}

function asInt(v: unknown) {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.trunc(n) : null
}

function asFlag(v: unknown) {
  if (v === true || v === 1 || v === '1') return 1
  return 0
}

function parseJsonl(text: string): Record<string, unknown>[] {
  const raw = String(text || '').replace(/^\uFEFF/, '').trim()
  if (!raw) return []
  if (raw.startsWith('[')) {
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr : []
  }
  const rows: Record<string, unknown>[] = []
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim()
    if (!t) continue
    rows.push(JSON.parse(t))
  }
  return rows
}

export function detectIngestKind(filename?: string | null, explicit?: string | null): 'html' | 'dramas' | 'ranks' | 'unknown' {
  const kind = String(explicit || '').trim().toLowerCase()
  if (kind === 'html' || kind === 'dramas' || kind === 'ranks' || kind === 'drama' || kind === 'rank') {
    if (kind === 'drama') return 'dramas'
    if (kind === 'rank') return 'ranks'
    return kind as 'html' | 'dramas' | 'ranks'
  }
  const name = String(filename || '').toLowerCase()
  if (/\.html?$/.test(name) || /数据总表|榜单总表/.test(name)) return 'html'
  if (/drama/.test(name) && /\.(jsonl|json|csv)$/.test(name)) return 'dramas'
  if (/rank/.test(name) && /\.(jsonl|json|csv)$/.test(name)) return 'ranks'
  if (name.endsWith('.jsonl') || name.endsWith('.json')) {
    // peek later by caller
    return 'unknown'
  }
  return 'unknown'
}

export function ingestDramaCatalog(text: string, snapshotDate?: string | null) {
  const rows = parseJsonl(text)
  if (!rows.length) throw new Error('剧目 jsonl 为空')
  const date = normalizeRankingDate(snapshotDate || asText(rows[0]?.date) || asText(rows[0]?.first_seen))
  const ts = now()
  const upsert = sqlite.prepare(`
    INSERT INTO drama_catalog (
      series_id, title, series_base_title, season_no, content_type, genre, tags, characters, synopsis,
      episodes, episodes_total, series_status, record_no, filer, series_group_id, online_date,
      rating, rating_count, favorites, likes, latest_rank, latest_heat, boards_on, board_count,
      is_new, first_seen, days_on_board, detail_url, source, snapshot_date, updated_at
    ) VALUES (
      @series_id, @title, @series_base_title, @season_no, @content_type, @genre, @tags, @characters, @synopsis,
      @episodes, @episodes_total, @series_status, @record_no, @filer, @series_group_id, @online_date,
      @rating, @rating_count, @favorites, @likes, @latest_rank, @latest_heat, @boards_on, @board_count,
      @is_new, @first_seen, @days_on_board, @detail_url, @source, @snapshot_date, @updated_at
    )
    ON CONFLICT(series_id) DO UPDATE SET
      title=excluded.title,
      series_base_title=excluded.series_base_title,
      season_no=excluded.season_no,
      content_type=excluded.content_type,
      genre=excluded.genre,
      tags=excluded.tags,
      characters=excluded.characters,
      synopsis=COALESCE(excluded.synopsis, drama_catalog.synopsis),
      episodes=excluded.episodes,
      episodes_total=excluded.episodes_total,
      series_status=excluded.series_status,
      record_no=COALESCE(excluded.record_no, drama_catalog.record_no),
      filer=COALESCE(excluded.filer, drama_catalog.filer),
      series_group_id=excluded.series_group_id,
      online_date=excluded.online_date,
      rating=excluded.rating,
      rating_count=excluded.rating_count,
      favorites=excluded.favorites,
      likes=excluded.likes,
      latest_rank=excluded.latest_rank,
      latest_heat=excluded.latest_heat,
      boards_on=excluded.boards_on,
      board_count=excluded.board_count,
      is_new=excluded.is_new,
      days_on_board=excluded.days_on_board,
      detail_url=excluded.detail_url,
      source=excluded.source,
      snapshot_date=excluded.snapshot_date,
      updated_at=excluded.updated_at
  `)

  let upserted = 0
  const tx = sqlite.transaction((list: Record<string, unknown>[]) => {
    for (const row of list) {
      const seriesId = asText(row.series_id)
      const title = asText(row.title)
      if (!seriesId || !title) continue
      upsert.run({
        series_id: seriesId,
        title,
        series_base_title: asText(row.series_base_title),
        season_no: asInt(row.season_no),
        content_type: asText(row.content_type),
        genre: asText(row.genre),
        tags: asText(row.tags),
        characters: asText(row.characters),
        synopsis: asText(row.synopsis),
        episodes: asInt(row.episodes),
        episodes_total: asInt(row.episodes_total),
        series_status: asText(row.series_status),
        record_no: asText(row.record_no),
        filer: asText(row.filer),
        series_group_id: asText(row.series_group_id),
        online_date: asText(row.online_date),
        rating: asText(row.rating),
        rating_count: asInt(row.rating_count),
        favorites: asInt(row.favorites),
        likes: asInt(row.likes),
        latest_rank: asInt(row.latest_rank),
        latest_heat: asInt(row.latest_heat),
        boards_on: asText(row.boards_on),
        board_count: asInt(row.board_count),
        is_new: asFlag(row.is_new),
        first_seen: asText(row.first_seen) || date,
        days_on_board: asInt(row.days_on_board) || 0,
        detail_url: asText(row.detail_url),
        source: asText(row.source) || 'hongguoduanju.com',
        snapshot_date: date,
        updated_at: asText(row.updated_at) || ts,
      })
      upserted += 1
    }
  })
  tx(rows)
  return { kind: 'dramas' as const, upserted, snapshot_date: date, total_rows: rows.length }
}

export function ingestRankFacts(text: string, snapshotDate?: string | null) {
  const rows = parseJsonl(text)
  if (!rows.length) throw new Error('榜单快照 jsonl 为空')
  const dateHint = normalizeRankingDate(snapshotDate || asText(rows[0]?.date))
  const upsert = sqlite.prepare(`
    INSERT INTO drama_rank_facts (
      date, board_key, board_name, content_type, rank, series_id, heat, score, favorites, likes,
      expectation, booking_count, is_new, online_eta, rank_delta, heat_delta, days_on_board, source_updated_date
    ) VALUES (
      @date, @board_key, @board_name, @content_type, @rank, @series_id, @heat, @score, @favorites, @likes,
      @expectation, @booking_count, @is_new, @online_eta, @rank_delta, @heat_delta, @days_on_board, @source_updated_date
    )
    ON CONFLICT(date, board_key, series_id) DO UPDATE SET
      board_name=excluded.board_name,
      content_type=excluded.content_type,
      rank=excluded.rank,
      heat=excluded.heat,
      score=excluded.score,
      favorites=excluded.favorites,
      likes=excluded.likes,
      expectation=excluded.expectation,
      booking_count=excluded.booking_count,
      is_new=excluded.is_new,
      online_eta=excluded.online_eta,
      rank_delta=excluded.rank_delta,
      heat_delta=excluded.heat_delta,
      days_on_board=excluded.days_on_board,
      source_updated_date=excluded.source_updated_date
  `)

  let upserted = 0
  const dates = new Set<string>()
  const tx = sqlite.transaction((list: Record<string, unknown>[]) => {
    for (const row of list) {
      const seriesId = asText(row.series_id)
      const boardKey = asText(row.board_key)
      const date = normalizeRankingDate(asText(row.date) || dateHint)
      if (!seriesId || !boardKey) continue
      dates.add(date)
      upsert.run({
        date,
        board_key: boardKey,
        board_name: asText(row.board_name),
        content_type: asText(row.content_type),
        rank: asInt(row.rank),
        series_id: seriesId,
        heat: asInt(row.heat),
        score: asText(row.score),
        favorites: asInt(row.favorites),
        likes: asInt(row.likes),
        expectation: asInt(row.expectation),
        booking_count: asInt(row.booking_count),
        is_new: asFlag(row.is_new),
        online_eta: asText(row.online_eta),
        rank_delta: asInt(row.rank_delta),
        heat_delta: asInt(row.heat_delta),
        days_on_board: asInt(row.days_on_board),
        source_updated_date: asText(row.source_updated_date),
      })
      upserted += 1
    }
  })
  tx(rows)
  return {
    kind: 'ranks' as const,
    upserted,
    snapshot_date: [...dates].sort().at(-1) || dateHint,
    dates: [...dates].sort(),
    total_rows: rows.length,
  }
}

export type DramaCatalogQuery = {
  q?: string
  content_type?: string
  genre?: string
  is_new?: string
  sort?: string
  order?: 'asc' | 'desc'
  page?: number
  page_size?: number
}

function formatHeat(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return null
  if (n >= 100000000) return `${(n / 100000000).toFixed(1).replace(/\.0$/, '')}亿`
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}万`
  return String(n)
}

function formatCount(n: number | null | undefined) {
  return formatHeat(n)
}

export function serializeDrama(row: typeof schema.dramaCatalog.$inferSelect) {
  return {
    series_id: row.seriesId,
    title: row.title,
    series_base_title: row.seriesBaseTitle,
    season_no: row.seasonNo,
    content_type: row.contentType,
    genre: row.genre,
    tags: row.tags,
    characters: row.characters,
    synopsis: row.synopsis,
    episodes: row.episodes,
    episodes_total: row.episodesTotal,
    series_status: row.seriesStatus,
    record_no: row.recordNo,
    filer: row.filer,
    series_group_id: row.seriesGroupId,
    online_date: row.onlineDate,
    rating: row.rating,
    rating_count: row.ratingCount,
    favorites: row.favorites,
    likes: row.likes,
    latest_rank: row.latestRank,
    latest_heat: row.latestHeat,
    latest_heat_label: formatHeat(row.latestHeat),
    favorites_label: formatCount(row.favorites),
    likes_label: formatCount(row.likes),
    boards_on: row.boardsOn,
    board_count: row.boardCount,
    is_new: !!row.isNew,
    first_seen: row.firstSeen,
    days_on_board: row.daysOnBoard,
    detail_url: row.detailUrl,
    source: row.source,
    snapshot_date: row.snapshotDate,
    updated_at: row.updatedAt,
  }
}

export function queryDramaCatalog(input: DramaCatalogQuery) {
  const page = Math.max(1, Math.floor(Number(input.page) || 1))
  const pageSize = Math.min(100, Math.max(10, Math.floor(Number(input.page_size) || 30)))
  const offset = (page - 1) * pageSize
  const q = String(input.q || '').trim()
  const contentType = String(input.content_type || '').trim()
  const genre = String(input.genre || '').trim()
  const isNew = String(input.is_new || '').trim()
  const sort = String(input.sort || 'latest_heat').trim()
  const order = String(input.order || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc'

  const whereParts: string[] = []
  const params: unknown[] = []
  if (q) {
    whereParts.push('(title LIKE ? OR series_base_title LIKE ? OR tags LIKE ? OR characters LIKE ? OR series_id LIKE ?)')
    const like = `%${q}%`
    params.push(like, like, like, like, like)
  }
  if (contentType && contentType !== '全部') {
    whereParts.push('content_type = ?')
    params.push(contentType)
  }
  if (genre && genre !== '全部') {
    whereParts.push('(genre LIKE ? OR tags LIKE ?)')
    params.push(`%${genre}%`, `%${genre}%`)
  }
  if (isNew === '1' || isNew === 'true') {
    whereParts.push('is_new = 1')
  }

  const sortMap: Record<string, string> = {
    latest_heat: 'latest_heat',
    latest_rank: 'latest_rank',
    rating: 'rating',
    online_date: 'online_date',
    favorites: 'favorites',
    likes: 'likes',
    days_on_board: 'days_on_board',
    board_count: 'board_count',
    updated_at: 'updated_at',
    title: 'title',
  }
  const sortCol = sortMap[sort] || 'latest_heat'
  const whereSql = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : ''
  const total = (sqlite.prepare(`SELECT COUNT(*) AS n FROM drama_catalog ${whereSql}`).get(...params) as { n: number }).n
  const nullsLast = sortCol === 'title' ? '' : (order === 'desc' ? `CASE WHEN ${sortCol} IS NULL THEN 1 ELSE 0 END,` : `CASE WHEN ${sortCol} IS NULL THEN 1 ELSE 0 END,`)
  const items = sqlite.prepare(`
    SELECT * FROM drama_catalog
    ${whereSql}
    ORDER BY ${nullsLast} ${sortCol} ${order === 'asc' ? 'ASC' : 'DESC'}, title ASC
    LIMIT ? OFFSET ?
  `).all(...params, pageSize, offset) as any[]

  return {
    items: items.map((row) => serializeDrama({
      seriesId: row.series_id,
      title: row.title,
      seriesBaseTitle: row.series_base_title,
      seasonNo: row.season_no,
      contentType: row.content_type,
      genre: row.genre,
      tags: row.tags,
      characters: row.characters,
      synopsis: row.synopsis,
      episodes: row.episodes,
      episodesTotal: row.episodes_total,
      seriesStatus: row.series_status,
      recordNo: row.record_no,
      filer: row.filer,
      seriesGroupId: row.series_group_id,
      onlineDate: row.online_date,
      rating: row.rating,
      ratingCount: row.rating_count,
      favorites: row.favorites,
      likes: row.likes,
      latestRank: row.latest_rank,
      latestHeat: row.latest_heat,
      boardsOn: row.boards_on,
      boardCount: row.board_count,
      isNew: row.is_new,
      firstSeen: row.first_seen,
      daysOnBoard: row.days_on_board,
      detailUrl: row.detail_url,
      source: row.source,
      snapshotDate: row.snapshot_date,
      updatedAt: row.updated_at,
    })),
    pagination: {
      page,
      page_size: pageSize,
      total,
      total_pages: Math.max(1, Math.ceil(total / pageSize)),
    },
  }
}

export function getDramaCatalogMeta() {
  const total = (sqlite.prepare('SELECT COUNT(*) AS n FROM drama_catalog').get() as { n: number }).n
  const types = sqlite.prepare(`
    SELECT content_type AS name, COUNT(*) AS count
    FROM drama_catalog
    WHERE content_type IS NOT NULL AND content_type != ''
    GROUP BY content_type
    ORDER BY count DESC
  `).all() as Array<{ name: string; count: number }>
  const genres = sqlite.prepare(`
    SELECT genre AS name, COUNT(*) AS count
    FROM drama_catalog
    WHERE genre IS NOT NULL AND genre != ''
    GROUP BY genre
    ORDER BY count DESC
    LIMIT 30
  `).all() as Array<{ name: string; count: number }>
  const latest = sqlite.prepare(`
    SELECT snapshot_date FROM drama_catalog
    WHERE snapshot_date IS NOT NULL
    ORDER BY snapshot_date DESC LIMIT 1
  `).get() as { snapshot_date?: string } | undefined
  const newCount = (sqlite.prepare('SELECT COUNT(*) AS n FROM drama_catalog WHERE is_new = 1').get() as { n: number }).n
  return {
    total,
    new_count: newCount,
    snapshot_date: latest?.snapshot_date || null,
    content_types: types,
    genres,
  }
}

export function getDramaById(seriesId: string) {
  const [row] = db.select().from(schema.dramaCatalog)
    .where(eq(schema.dramaCatalog.seriesId, seriesId))
    .all()
  if (!row) return null
  const ranks = db.select().from(schema.dramaRankFacts)
    .where(eq(schema.dramaRankFacts.seriesId, seriesId))
    .orderBy(desc(schema.dramaRankFacts.date), asc(schema.dramaRankFacts.rank))
    .limit(50)
    .all()
  return {
    drama: serializeDrama(row),
    ranks: ranks.map((r) => ({
      date: r.date,
      board_key: r.boardKey,
      board_name: r.boardName,
      content_type: r.contentType,
      rank: r.rank,
      heat: r.heat,
      heat_label: formatHeat(r.heat),
      score: r.score,
      rank_delta: r.rankDelta,
      heat_delta: r.heatDelta,
      days_on_board: r.daysOnBoard,
      is_new: !!r.isNew,
    })),
  }
}

export function listRankBoards(date?: string | null) {
  const d = date ? normalizeRankingDate(date) : (sqlite.prepare(`
    SELECT date FROM drama_rank_facts ORDER BY date DESC LIMIT 1
  `).get() as { date?: string } | undefined)?.date
  if (!d) return { date: null, boards: [] as any[] }
  const boards = sqlite.prepare(`
    SELECT board_key, board_name, content_type, COUNT(*) AS item_count
    FROM drama_rank_facts
    WHERE date = ?
    GROUP BY board_key, board_name, content_type
    ORDER BY board_key
  `).all(d) as Array<{ board_key: string; board_name: string; content_type: string; item_count: number }>
  return { date: d, boards }
}

export function queryRankBoard(opts: { date?: string; board_key: string; page?: number; page_size?: number }) {
  const boardKey = String(opts.board_key || '').trim()
  if (!boardKey) throw new Error('缺少 board_key')
  const d = opts.date
    ? normalizeRankingDate(opts.date)
    : (sqlite.prepare('SELECT date FROM drama_rank_facts ORDER BY date DESC LIMIT 1').get() as { date?: string } | undefined)?.date
  if (!d) return { date: null, board_key: boardKey, items: [], pagination: { page: 1, page_size: 50, total: 0, total_pages: 1 } }
  const page = Math.max(1, Math.floor(Number(opts.page) || 1))
  const pageSize = Math.min(100, Math.max(10, Math.floor(Number(opts.page_size) || 50)))
  const offset = (page - 1) * pageSize
  const total = (sqlite.prepare(`
    SELECT COUNT(*) AS n FROM drama_rank_facts WHERE date = ? AND board_key = ?
  `).get(d, boardKey) as { n: number }).n
  const rows = sqlite.prepare(`
    SELECT f.*, c.title, c.content_type AS drama_content_type, c.genre, c.detail_url, c.online_date, c.episodes, c.is_new AS drama_is_new
    FROM drama_rank_facts f
    LEFT JOIN drama_catalog c ON c.series_id = f.series_id
    WHERE f.date = ? AND f.board_key = ?
    ORDER BY COALESCE(f.rank, 9999) ASC
    LIMIT ? OFFSET ?
  `).all(d, boardKey, pageSize, offset) as any[]
  return {
    date: d,
    board_key: boardKey,
    items: rows.map((r) => ({
      rank: r.rank,
      series_id: r.series_id,
      title: r.title || r.series_id,
      content_type: r.content_type || r.drama_content_type,
      genre: r.genre,
      heat: r.heat,
      heat_label: formatHeat(r.heat),
      score: r.score,
      favorites: r.favorites,
      likes: r.likes,
      rank_delta: r.rank_delta,
      heat_delta: r.heat_delta,
      days_on_board: r.days_on_board,
      is_new: !!(r.is_new || r.drama_is_new),
      online_date: r.online_date,
      episodes: r.episodes,
      detail_url: r.detail_url,
    })),
    pagination: {
      page,
      page_size: pageSize,
      total,
      total_pages: Math.max(1, Math.ceil(total / pageSize)),
    },
  }
}
