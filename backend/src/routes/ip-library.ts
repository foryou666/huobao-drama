import { Hono } from 'hono'
import { and, asc, eq, isNull, like, or } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { type AuthVariables } from '../middleware/auth.js'
import { notFound, success } from '../utils/response.js'

const app = new Hono<{ Variables: AuthVariables }>()

type CoverTheme = {
  from?: string
  to?: string
  ink?: string
  accent?: string
  motif?: string
}

function parseTags(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map((item) => String(item)).filter(Boolean) : []
  } catch {
    return raw.split(/[,，]/).map((item) => item.trim()).filter(Boolean)
  }
}

function parseCoverTheme(raw: string | null | undefined): CoverTheme {
  if (!raw?.trim()) return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function slicePreview(content: string, ratio: number) {
  const safeRatio = Math.min(80, Math.max(10, Number(ratio) || 30))
  const compactLen = content.replace(/\s+/g, '').length
  const target = Math.max(280, Math.floor(compactLen * (safeRatio / 100)))
  if (compactLen <= target) {
    return { text: content.trimEnd(), truncated: false, preview_word_count: compactLen }
  }

  let seen = 0
  let cut = content.length
  for (let i = 0; i < content.length; i++) {
    if (!/\s/.test(content[i])) seen += 1
    if (seen >= target) {
      cut = i + 1
      break
    }
  }

  const window = content.slice(0, cut)
  const lastBreak = Math.max(window.lastIndexOf('\n\n'), window.lastIndexOf('\n'))
  const sliced = (lastBreak > window.length * 0.55 ? window.slice(0, lastBreak) : window).trimEnd()
  return {
    text: sliced,
    truncated: true,
    preview_word_count: sliced.replace(/\s+/g, '').length,
  }
}

function toListItem(row: typeof schema.ipNovels.$inferSelect) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    author: row.author,
    genre: row.genre,
    tags: parseTags(row.tags),
    synopsis: row.synopsis || '',
    cover: row.cover || '',
    cover_theme: parseCoverTheme(row.coverTheme),
    word_count: row.wordCount,
    preview_ratio: row.previewRatio,
    status: row.status,
    sort_order: row.sortOrder,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  }
}

function publishedWhere() {
  return and(eq(schema.ipNovels.status, 'published'), isNull(schema.ipNovels.deletedAt))
}

app.get('/', (c) => {
  const genre = String(c.req.query('genre') || '').trim()
  const keyword = String(c.req.query('q') || '').trim()

  const filters = [publishedWhere()]
  if (genre && genre !== '全部') {
    filters.push(eq(schema.ipNovels.genre, genre))
  }
  if (keyword) {
    const likeKey = `%${keyword}%`
    filters.push(or(
      like(schema.ipNovels.title, likeKey),
      like(schema.ipNovels.author, likeKey),
      like(schema.ipNovels.synopsis, likeKey),
      like(schema.ipNovels.genre, likeKey),
    )!)
  }

  const rows = db
    .select()
    .from(schema.ipNovels)
    .where(and(...filters))
    .orderBy(asc(schema.ipNovels.sortOrder), asc(schema.ipNovels.id))
    .all()

  const genres = [...new Set(
    db.select({ genre: schema.ipNovels.genre })
      .from(schema.ipNovels)
      .where(publishedWhere())
      .all()
      .map((item) => item.genre)
      .filter(Boolean),
  )]

  return success(c, {
    items: rows.map(toListItem),
    genres,
    total: rows.length,
  })
})

app.get('/:id', (c) => {
  const raw = c.req.param('id')
  const id = Number(raw)
  const [row] = Number.isFinite(id) && id > 0
    ? db.select().from(schema.ipNovels).where(and(eq(schema.ipNovels.id, id), publishedWhere())).all()
    : db.select().from(schema.ipNovels).where(and(eq(schema.ipNovels.slug, raw), publishedWhere())).all()

  if (!row) return notFound(c, '该小说IP不存在')

  const preview = slicePreview(row.content, row.previewRatio)
  return success(c, {
    ...toListItem(row),
    preview_text: preview.text,
    preview_truncated: preview.truncated,
    preview_word_count: preview.preview_word_count,
  })
})

export default app
