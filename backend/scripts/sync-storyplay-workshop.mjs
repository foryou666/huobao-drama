/**
 * StoryPlay → 剧本工场 增量同步
 * - 刷新买断状态（status===sold → buyout=1）
 * - 新本入库（封面落到 /static/script-workshop/<id>/）
 *
 * 用法:
 *   STORYPLAY_AUTH_FILE=/path/to/.storyplay-auth.json node backend/scripts/sync-storyplay-workshop.mjs
 *
 * auth 文件 JSON: { "refreshToken": "...", "accessToken"?: "..." }
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { createRequire } from 'module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_ROOT = path.resolve(__dirname, '../..')
const require = createRequire(import.meta.url)

const AUTH_FILE =
  process.env.STORYPLAY_AUTH_FILE ||
  path.join(APP_ROOT, 'backend', '.storyplay-auth.json')
const DB_PATH = process.env.SW_DB_PATH || path.join(APP_ROOT, 'data', 'huobao_drama.db')
const STATIC_ROOT = process.env.SW_STATIC_ROOT || path.join(APP_ROOT, 'data', 'static', 'script-workshop')
const LOG_DIR = process.env.SW_SYNC_LOG_DIR || path.join(APP_ROOT, 'data', 'logs')

const CAT_TO_TIER = {
  直出本: 'junior',
  跑量本: 'middle',
  速通本: 'senior',
}

const HIDDEN_IDS = new Set([
  '6a638a917a391804ee443913',
  '6a6386dabec1a5aab8249c00',
  '6a63844e8c3a071dcfb6bb8b',
  '6a6381e5362afd0314d948dd',
  '6a638121719785f4739975b0',
  '6a6380245bf94984021e0bb8',
  '6a637f9f846fbdf511327dd0',
  '6a637e6b808050af5ec2a3c2',
  '6a60989e823ea9d7b52f2548',
  '6a60987f8f7a1e8e97b8a744',
])

function log(...args) {
  console.log(new Date().toISOString(), ...args)
}

function loadAuth() {
  if (!fs.existsSync(AUTH_FILE)) throw new Error(`缺少 auth 文件: ${AUTH_FILE}`)
  const j = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'))
  if (!j.refreshToken && !j.accessToken) throw new Error('auth 文件缺少 refreshToken/accessToken')
  return j
}

function saveAuth(auth) {
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true })
  fs.writeFileSync(AUTH_FILE, JSON.stringify(auth, null, 2), { mode: 0o600 })
  try {
    fs.chmodSync(AUTH_FILE, 0o600)
  } catch {
    /* ignore on windows */
  }
}

async function refreshAccess(auth) {
  if (!auth.refreshToken) throw new Error('无 refreshToken，无法刷新')
  const r = await fetch('https://storyplay.cn/api/v1/user/auth/refresh-token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${auth.refreshToken}`,
    },
  })
  const j = await r.json()
  if (j.status !== 200 || !j.data?.accessToken) {
    throw new Error(`refresh failed: ${JSON.stringify(j).slice(0, 300)}`)
  }
  auth.accessToken = j.data.accessToken
  if (j.data.refreshToken) auth.refreshToken = j.data.refreshToken
  auth.actExp = j.data.actExp
  auth.rftExp = j.data.rftExp
  auth.updatedAt = new Date().toISOString()
  saveAuth(auth)
  return auth.accessToken
}

async function apiGet(url, auth, tried = false) {
  const token = auth.accessToken || (await refreshAccess(auth))
  const r = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  const j = await r.json()
  if ((j.status === 401 || j.message === '用户未登录') && !tried) {
    await refreshAccess(auth)
    return apiGet(url, auth, true)
  }
  return j
}

function tropesToArray(raw) {
  if (Array.isArray(raw)) return raw.map((x) => String(x || '').trim()).filter(Boolean)
  const s = String(raw || '').trim()
  if (!s) return []
  return s.split(/[、,，]/).map((x) => x.trim()).filter(Boolean)
}

function coverExt(url) {
  const m = String(url || '').match(/\.(jpe?g|png|webp|gif)(?:\?|$)/i)
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg'
}

async function downloadCover(url, slug) {
  if (!url) return ''
  const ext = coverExt(url)
  const dir = path.join(STATIC_ROOT, slug)
  fs.mkdirSync(dir, { recursive: true })
  const dest = path.join(dir, `cover.${ext}`)
  const r = await fetch(url)
  if (!r.ok) throw new Error(`cover download ${r.status} ${url}`)
  const buf = Buffer.from(await r.arrayBuffer())
  fs.writeFileSync(dest, buf)
  for (const f of fs.readdirSync(dir)) {
    if (/^cover\./i.test(f) && f !== `cover.${ext}`) fs.unlinkSync(path.join(dir, f))
  }
  return `/static/script-workshop/${slug}/cover.${ext}`
}

function openDb() {
  let Database
  try {
    Database = require('better-sqlite3')
  } catch {
    Database = require('/opt/hongguoduanju/backend/node_modules/better-sqlite3')
  }
  const db = new Database(DB_PATH)
  const cols = db.prepare('PRAGMA table_info(script_workshop_scripts)').all().map((c) => c.name)
  if (!cols.includes('buyout')) {
    db.exec('ALTER TABLE script_workshop_scripts ADD COLUMN buyout INTEGER NOT NULL DEFAULT 0')
  }
  return db
}

async function main() {
  fs.mkdirSync(LOG_DIR, { recursive: true })
  const auth = loadAuth()
  // 主动刷新，保证长跑可用
  try {
    await refreshAccess(auth)
  } catch (e) {
    if (!auth.accessToken) throw e
    log('refresh warn, fallback accessToken:', e.message || e)
  }

  const remoteItems = []
  for (const [cat, tier] of Object.entries(CAT_TO_TIER)) {
    const url =
      'https://storyplay.cn/api/v1/juhaomai/scripts/list?market=&targetAudience=&keyword=&runType=' +
      encodeURIComponent(cat)
    const j = await apiGet(url, auth)
    if (j.status !== 200 || !Array.isArray(j.data)) {
      throw new Error(`${cat} list failed: ${JSON.stringify(j).slice(0, 300)}`)
    }
    const visible = j.data.filter((x) => !HIDDEN_IDS.has(x._id))
    log(cat, 'api', j.data.length, 'visible', visible.length)
    for (const it of visible) remoteItems.push({ ...it, _tier: tier, _cat: cat })
  }

  const db = openDb()
  const now = new Date().toISOString()
  const existing = db
    .prepare("SELECT slug, buyout FROM script_workshop_scripts WHERE deleted_at IS NULL")
    .all()
  const bySlug = new Map(existing.map((r) => [r.slug, r]))

  const setBuyout = db.prepare(
    'UPDATE script_workshop_scripts SET buyout=?, updated_at=? WHERE slug=? AND deleted_at IS NULL',
  )
  const upsert = db.prepare(`
INSERT INTO script_workshop_scripts (
  slug, tier, title, cover, market, target_audience, theme_type, script_type,
  core_setting, tropes, world_view, core_highlights, character_profile, content,
  episode_count, word_count, rating_score, rating_level, buyout, status, sort_order, created_at, updated_at, deleted_at
) VALUES (
  @slug, @tier, @title, @cover, @market, @targetAudience, @themeType, @scriptType,
  @coreSetting, @tropes, @worldView, @coreHighlights, @characterProfile, @content,
  @episodeCount, @wordCount, @ratingScore, @ratingLevel, @buyout, 'published', @sortOrder, @createdAt, @updatedAt, NULL
)
ON CONFLICT(slug) DO UPDATE SET
  tier=excluded.tier, title=excluded.title, cover=excluded.cover, market=excluded.market,
  target_audience=excluded.target_audience, theme_type=excluded.theme_type, script_type=excluded.script_type,
  core_setting=excluded.core_setting, tropes=excluded.tropes, world_view=excluded.world_view,
  core_highlights=excluded.core_highlights, character_profile=excluded.character_profile, content=excluded.content,
  episode_count=excluded.episode_count, word_count=excluded.word_count, rating_score=excluded.rating_score,
  rating_level=excluded.rating_level, buyout=excluded.buyout, status='published',
  updated_at=excluded.updated_at, deleted_at=NULL
`)

  const summary = {
    at: now,
    remoteVisible: remoteItems.length,
    buyoutMarked: 0,
    buyoutCleared: 0,
    newlyInserted: 0,
    newTitles: [],
    buyoutChangedTitles: [],
    errors: [],
  }

  const maxSort =
    db.prepare("SELECT COALESCE(MAX(sort_order), 0) m FROM script_workshop_scripts").get().m || 0
  let sortCursor = maxSort

  const tx = db.transaction(() => {
    for (const it of remoteItems) {
      const slug = String(it._id || '').trim()
      if (!slug) continue
      const buyout = it.status === 'sold' ? 1 : 0
      const row = bySlug.get(slug)
      if (row) {
        if (Number(row.buyout) !== buyout) {
          setBuyout.run(buyout, now, slug)
          if (buyout) {
            summary.buyoutMarked++
            summary.buyoutChangedTitles.push({ title: it.name, to: 'sold' })
          } else {
            summary.buyoutCleared++
            summary.buyoutChangedTitles.push({ title: it.name, to: 'online' })
          }
        }
      }
    }
  })
  tx()

  // 新本：事务外下载封面，再入库
  for (const it of remoteItems) {
    const slug = String(it._id || '').trim()
    if (!slug || bySlug.has(slug)) continue
    try {
      sortCursor += 1
      const cover = await downloadCover(it.cover, slug)
      const buyout = it.status === 'sold' ? 1 : 0
      upsert.run({
        slug,
        tier: it._tier,
        title: it.name || slug,
        cover,
        market: it.market || '',
        targetAudience: it.targetAudience || '',
        themeType: it.themeType || '',
        scriptType: it.scriptType || 'AI短剧',
        coreSetting: it.coreSetting || '',
        tropes: JSON.stringify(tropesToArray(it.tropes)),
        worldView: it.worldView || '',
        coreHighlights: it.coreHighlights || '',
        characterProfile: JSON.stringify(it.characterProfile || []),
        content: JSON.stringify(it.content || []),
        episodeCount: Number(it.episodeCount) || 0,
        wordCount: Number(it.wordCount) || 0,
        ratingScore: it.ratingScore ?? null,
        ratingLevel: it.ratingLevel || '',
        buyout,
        sortOrder: sortCursor,
        createdAt: now,
        updatedAt: now,
      })
      summary.newlyInserted++
      summary.newTitles.push({ title: it.name, tier: it._tier, buyout: !!buyout })
      bySlug.set(slug, { slug, buyout })
      log('inserted', it._cat, it.name)
    } catch (e) {
      summary.errors.push({ title: it.name, err: String(e?.message || e) })
      log('insert fail', it.name, e)
    }
  }

  // 对已存在但本次远端 sold 的再兜底一遍（上面 transaction 已处理）
  const buyoutTotal = db
    .prepare("SELECT COUNT(*) c FROM script_workshop_scripts WHERE deleted_at IS NULL AND buyout=1")
    .get().c
  const published = db
    .prepare("SELECT COUNT(*) c FROM script_workshop_scripts WHERE deleted_at IS NULL AND status='published'")
    .get().c

  summary.buyoutTotal = buyoutTotal
  summary.publishedTotal = published

  const logFile = path.join(LOG_DIR, `storyplay-sync-${now.slice(0, 10)}.log`)
  fs.appendFileSync(logFile, JSON.stringify(summary) + '\n')
  log('DONE', JSON.stringify(summary))
  db.close()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
