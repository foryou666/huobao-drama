/**
 * 数据榜单日更上传（Bearer drk_… 或 X-Drama-Ranking-Key）。
 * 挂在 requireAuth 之前，供本地 AI / 脚本每日推送 HTML 或 L2 jsonl。
 */
import { Hono } from 'hono'
import { success, badRequest, unauthorized, serverError } from '../utils/response.js'
import {
  ingestRankingHtml,
  resolveDramaRankingKey,
  serializeSnapshotMeta,
} from '../services/drama-rankings.js'
import {
  detectIngestKind,
  ingestDramaCatalog,
  ingestRankFacts,
} from '../services/drama-catalog.js'

const app = new Hono()

function parseBearer(header?: string) {
  if (!header?.startsWith('Bearer ')) return null
  return header.slice(7).trim() || null
}

function resolveIngestKey(c: { req: { header: (n: string) => string | undefined } }) {
  return (
    parseBearer(c.req.header('Authorization'))
    || String(c.req.header('X-Drama-Ranking-Key') || '').trim()
    || null
  )
}

function peekJsonlKind(text: string): 'dramas' | 'ranks' | null {
  const raw = String(text || '').replace(/^\uFEFF/, '').trim()
  if (!raw) return null
  let row: Record<string, unknown> | null = null
  try {
    if (raw.startsWith('[')) {
      const arr = JSON.parse(raw)
      row = Array.isArray(arr) ? (arr[0] as Record<string, unknown>) : null
    } else {
      const line = raw.split(/\r?\n/).find((l) => l.trim())
      row = line ? (JSON.parse(line) as Record<string, unknown>) : null
    }
  } catch {
    return null
  }
  if (!row || typeof row !== 'object') return null
  if (row.board_key && row.series_id) return 'ranks'
  if (row.series_id && row.title) return 'dramas'
  return null
}

app.get('/health', (c) => success(c, { ok: true, service: 'drama-rankings-ingest' }))

app.post('/', async (c) => {
  const rawKey = resolveIngestKey(c)
  if (!rawKey) {
    return unauthorized(c, '缺少通讯 Key（Authorization: Bearer drk_… 或 X-Drama-Ranking-Key）')
  }
  const keyRow = resolveDramaRankingKey(rawKey)
  if (!keyRow) return unauthorized(c, '通讯 Key 无效或已吊销')

  let bodyText = ''
  let sourceFilename: string | null = null
  let rankingDate: string | null = null
  let explicitKind: string | null = null

  const contentType = String(c.req.header('Content-Type') || '').toLowerCase()
  try {
    if (contentType.includes('multipart/form-data')) {
      const form = await c.req.parseBody({ all: true })
      rankingDate = String(form.date || form.ranking_date || '').trim() || null
      explicitKind = String(form.kind || form.type || '').trim() || null
      const file = form.file ?? form.html ?? form.upload ?? form.jsonl
      if (file && typeof file === 'object' && 'arrayBuffer' in file) {
        const buf = Buffer.from(await (file as File).arrayBuffer())
        bodyText = buf.toString('utf8')
        sourceFilename = String((file as File).name || '').trim() || null
      } else if (typeof form.content === 'string') {
        bodyText = form.content
      } else if (typeof form.html === 'string') {
        bodyText = form.html
      } else if (typeof form.jsonl === 'string') {
        bodyText = form.jsonl
      }
    } else if (contentType.includes('application/json')) {
      const body = await c.req.json()
      // L2 可直接传 rows 数组
      if (Array.isArray(body.rows) || Array.isArray(body.items) || Array.isArray(body.dramas) || Array.isArray(body.ranks)) {
        const rows = body.rows || body.items || body.dramas || body.ranks
        bodyText = rows.map((r: unknown) => JSON.stringify(r)).join('\n')
        explicitKind = String(body.kind || body.type || (body.dramas ? 'dramas' : body.ranks ? 'ranks' : '')).trim() || null
      } else {
        bodyText = String(body.html || body.content || body.jsonl || '').trim()
      }
      rankingDate = String(body.date || body.ranking_date || '').trim() || null
      sourceFilename = String(body.filename || body.source_filename || '').trim() || null
      if (!explicitKind) explicitKind = String(body.kind || body.type || '').trim() || null
    } else {
      bodyText = await c.req.text()
      rankingDate = String(c.req.query('date') || '').trim() || null
      sourceFilename = String(c.req.query('filename') || '').trim() || null
      explicitKind = String(c.req.query('kind') || c.req.query('type') || '').trim() || null
    }
  } catch (err: unknown) {
    return badRequest(c, err instanceof Error ? err.message : '无法读取上传内容')
  }

  if (!bodyText || bodyText.length < 20) {
    return badRequest(c, '上传内容为空：请用 multipart 字段 file，或 JSON { html|jsonl|rows }，或 raw 文本')
  }

  let kind = detectIngestKind(sourceFilename, explicitKind)
  if (kind === 'unknown') {
    if (/<\s*html|<\s*details|<\s*table/i.test(bodyText.slice(0, 2000))) kind = 'html'
    else kind = peekJsonlKind(bodyText) || 'unknown'
  }

  try {
    if (kind === 'dramas') {
      const result = ingestDramaCatalog(bodyText, rankingDate)
      return success(c, {
        created: true,
        kind: result.kind,
        summary: result,
        message: `已 upsert 剧目维表 ${result.upserted} 条（${result.snapshot_date}）`,
      })
    }
    if (kind === 'ranks') {
      const result = ingestRankFacts(bodyText, rankingDate)
      return success(c, {
        created: true,
        kind: result.kind,
        summary: result,
        message: `已 upsert 榜单快照 ${result.upserted} 条（${result.snapshot_date}）`,
      })
    }

    const result = ingestRankingHtml({ html: bodyText, rankingDate, sourceFilename })
    return success(c, {
      created: result.created,
      kind: 'html',
      meta: serializeSnapshotMeta(result.snapshot),
      summary: {
        ranking_date: result.payload.ranking_date,
        title: result.payload.title,
        board_count: result.payload.boards.length,
        top20_count: result.payload.top20.length,
        item_count: result.payload.boards.reduce((n, b) => n + b.items.length, 0),
      },
      message: result.created
        ? `已写入 ${result.payload.ranking_date} 榜单`
        : `已更新 ${result.payload.ranking_date} 榜单`,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '入库失败'
    if (/请上传完整|为空|缺少/.test(msg)) return badRequest(c, msg)
    console.error('[drama-rankings] ingest failed', err)
    return serverError(c, msg)
  }
})

export default app
