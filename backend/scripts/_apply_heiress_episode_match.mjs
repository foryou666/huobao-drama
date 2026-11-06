/**
 * Match drama 39 (他背叛的女继承人) studio videos to episodes 1-46.
 *
 * Usage:
 *   node scripts/_apply_heiress_episode_match.mjs /tmp/_heiress_script.txt          # dry-run
 *   node scripts/_apply_heiress_episode_match.mjs /tmp/_heiress_script.txt --apply  # write
 */
import Database from 'better-sqlite3'
import fs from 'fs'

const DB_PATH = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const DRAMA_ID = 39
const MAX_EP = 46
const APPLY = process.argv.includes('--apply')
const scriptPath = process.argv.find((a) => a.endsWith('.txt'))

if (!scriptPath || !fs.existsSync(scriptPath)) {
  console.error('usage: node _apply_heiress_episode_match.mjs /path/script.txt [--apply]')
  process.exit(1)
}

const db = new Database(DB_PATH)
db.pragma('journal_mode = WAL')

const CN = {
  '\u96f6': 0, '\u3007': 0, '\u4e00': 1, '\u4e8c': 2, '\u4e24': 2, '\u4e09': 3,
  '\u56db': 4, '\u4e94': 5, '\u516d': 6, '\u4e03': 7, '\u516b': 8, '\u4e5d': 9,
  '\u5341': 10, '\u767e': 100,
}
const CN_NUM = '0-9\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e\u96f6\u3007\u4e24'
const DASH = '[-\\uFF0D\\u2013\\u2014]'

function cnToInt(s) {
  if (/^\d+$/.test(s)) return Number(s)
  let n = 0
  let rest = String(s)
  if (rest.includes('\u767e')) {
    const [a, b] = rest.split('\u767e')
    n += (a ? (CN[a] ?? 0) : 1) * 100
    rest = b || ''
  }
  if (rest.includes('\u5341')) {
    const [a, b] = rest.split('\u5341')
    n += (a ? (CN[a] ?? 0) : 1) * 10
    rest = b || ''
  }
  if (rest) n += CN[rest] ?? 0
  return n || null
}

function clampEp(n) {
  return Number.isFinite(n) && n >= 1 && n <= MAX_EP ? n : null
}

const RE_EP_HASH = new RegExp('#{1,6}\\s*\u7b2c\\s*([' + CN_NUM + ']+)\\s*\u96c6')
const RE_EP_PIPE = new RegExp('\u7b2c\\s*([' + CN_NUM + ']+)\\s*\u96c6\\s*[\\uFF5C|]')
const RE_EP_ANY = new RegExp('\u7b2c\\s*([' + CN_NUM + ']+)\\s*\u96c6')
const RE_SCRIPT_EP = new RegExp('\u7b2c([' + CN_NUM + ']+)\u96c6', 'g')
const RE_SHOT_BOARD = new RegExp(
  '\\[\u5206\u955c\u7f16\u53f7\\]\\s*[：:]\\s*(\\d{1,2})\\s*' + DASH + '\\s*\\d+[A-Za-z]?',
)
const RE_SHOT_HASH = new RegExp('#{1,6}\\s*(\\d{1,2})\\s*' + DASH + '\\s*\\d+[A-Za-z]?')
const RE_SHOT_LABEL = new RegExp(
  '(?:\u955c\u5934|\u573a\u6b21|\u573a\u666f|Shot|SHOT)\\s*(\\d{1,2})\\s*' + DASH + '\\s*\\d+[A-Za-z]?',
  'i',
)
const RE_SHOT_SCENE = new RegExp(
  '(?:^|[\\s\\n\\r\\uFF5C|:：])(\\d{1,2})\\s*' + DASH + '\\s*\\d+[A-Za-z]?(?=\\s*(?:[\\uFF5C|]|[\\u4e00-\\u9fff]))',
)

function extractEpisodeFromPrompt(prompt) {
  const t = String(prompt || '')
  for (const re of [RE_EP_HASH, RE_EP_PIPE, RE_EP_ANY]) {
    const m = t.match(re)
    if (!m) continue
    const n = clampEp(cnToInt(m[1]))
    if (n) return { n, method: 'marker', raw: m[0] }
  }
  for (const re of [RE_SHOT_BOARD, RE_SHOT_HASH, RE_SHOT_LABEL, RE_SHOT_SCENE]) {
    const m = t.match(re)
    if (!m) continue
    const n = clampEp(Number(m[1]))
    if (n) return { n, method: 'shot_code', raw: m[0] }
  }
  return null
}

const STOP = new Set([
  '\u56fe\u7247', '\u97f3\u9891', '\u89c6\u9891', '\u53c2\u8003', '\u573a\u666f', '\u4eba\u7269',
  '\u955c\u5934', '\u52a8\u4f5c', '\u7981\u6b62', '\u771f\u5b9e', '\u753b\u9762', '\u8fd0\u955c',
  '\u666f\u522b', '\u5185\u666f', '\u5916\u666f', '\u7ad9\u4f4d', '\u9501\u5b9a', '\u4e25\u683c',
  '\u51fa\u73b0', '\u89d2\u8272', '\u8868\u60c5', '\u8bf4\u8bdd', '\u66ff\u6362', '\u9ed1\u5757',
  'the', 'and', 'with', 'from', 'this', 'that', 'int', 'ext', 'day', 'night',
])

function tokenize(text) {
  const t = String(text || '')
    .toLowerCase()
    .replace(/@\u56fe\u7247\d+/g, ' ')
    .replace(/@\u97f3\u9891\d+/g, ' ')
    .replace(/@\u89c6\u9891\d+/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
  const parts = t.match(/[a-z]{3,}|[\u4e00-\u9fff]{2,}/g) || []
  return parts.filter((w) => !STOP.has(w))
}

function buildEpisodeCorpus(scriptText) {
  const hits = []
  let m
  RE_SCRIPT_EP.lastIndex = 0
  while ((m = RE_SCRIPT_EP.exec(scriptText))) {
    const n = clampEp(cnToInt(m[1]))
    if (n) hits.push({ n, i: m.index })
  }
  const starts = []
  for (const h of hits) {
    if (starts.length && starts[starts.length - 1].n === h.n) continue
    starts.push(h)
  }
  const eps = new Map()
  for (let i = 0; i < starts.length; i++) {
    const cur = starts[i]
    const end = i + 1 < starts.length ? starts[i + 1].i : scriptText.length
    const body = scriptText.slice(cur.i, end)
    const tokens = tokenize(body)
    const freq = new Map()
    for (const w of tokens) freq.set(w, (freq.get(w) || 0) + 1)
    eps.set(cur.n, { n: cur.n, body, freq })
  }
  return eps
}

function scoreAgainstEpisode(promptTokens, ep) {
  if (!promptTokens.length) return 0
  let hit = 0
  const seen = new Set()
  for (const w of promptTokens) {
    if (seen.has(w)) continue
    seen.add(w)
    if (ep.freq.has(w)) hit += Math.min(3, ep.freq.get(w))
  }
  return hit / Math.sqrt(seen.size)
}

function bestEpisodeByText(prompt, corpus, { force = false } = {}) {
  const tokens = tokenize(prompt)
  if (tokens.length < 4) return null
  let best = null
  let second = 0
  for (const ep of corpus.values()) {
    const s = scoreAgainstEpisode(tokens, ep)
    if (!best || s > best.score) {
      second = best?.score || 0
      best = { n: ep.n, score: s, method: force ? 'text_force' : 'text' }
    } else if (s > second) {
      second = s
    }
  }
  if (!best) return null
  if (force) {
    if (best.score < 0.9) return null
    return best
  }
  if (best.score < 1.8) return null
  if (best.score - second < 0.25 && best.score < 3.5) return null
  return best
}

function isFaceSwapPrompt(prompt) {
  const t = String(prompt || '')
  return /\u53ea\u5c06\s*@\u89c6\u9891|\u9ed1\u5757\u66ff\u6362|\u5bf9\u4e0d\u9f50\u53e3\u578b/.test(t)
    && t.length < 220
}

function nowIso() {
  return new Date().toISOString()
}

const scriptText = fs.readFileSync(scriptPath, 'utf8')
const corpus = buildEpisodeCorpus(scriptText)
if (corpus.size < MAX_EP) {
  console.warn('warn: corpus episodes', corpus.size, 'expected', MAX_EP)
}

const ts = nowIso()

// Ensure episodes 1..46
const existingEps = db.prepare(`
  SELECT id, episode_number FROM episodes
  WHERE drama_id = ? AND deleted_at IS NULL
`).all(DRAMA_ID)
const epByNum = new Map(existingEps.map((e) => [e.episode_number, e.id]))
let createdEps = 0
const insertEp = db.prepare(`
  INSERT INTO episodes (drama_id, episode_number, title, content, script_content, description, duration, status, created_at, updated_at)
  VALUES (?, ?, ?, NULL, ?, NULL, 0, 'draft', ?, ?)
`)
const updateEpScript = db.prepare(`
  UPDATE episodes SET script_content = ?, title = ?, updated_at = ?
  WHERE id = ?
`)

const ensureTx = db.transaction(() => {
  for (let n = 1; n <= MAX_EP; n++) {
    const body = corpus.get(n)?.body || null
    if (!epByNum.has(n)) {
      if (APPLY) {
        const info = insertEp.run(DRAMA_ID, n, `\u7b2c${n}\u96c6`, body, ts, ts)
        epByNum.set(n, Number(info.lastInsertRowid))
      }
      createdEps += 1
    } else if (APPLY && body) {
      updateEpScript.run(body, `\u7b2c${n}\u96c6`, ts, epByNum.get(n))
    }
  }
  if (APPLY) {
    db.prepare(`UPDATE dramas SET total_episodes = ?, updated_at = ? WHERE id = ?`).run(MAX_EP, ts, DRAMA_ID)
  }
})
ensureTx()

const rows = db.prepare(`
  SELECT id, provider, status, storyboard_id, prompt, user_id, created_at
  FROM video_generations
  WHERE drama_id = ? AND deleted_at IS NULL
  ORDER BY id
`).all(DRAMA_ID)

const assignments = []
const unmatched = []
for (const r of rows) {
  let hit = extractEpisodeFromPrompt(r.prompt)
  if (!hit) hit = bestEpisodeByText(r.prompt, corpus)
  if (!hit) hit = bestEpisodeByText(r.prompt, corpus, { force: true })
  if (!hit) {
    unmatched.push({
      id: r.id,
      face_swap: isFaceSwapPrompt(r.prompt),
      head: String(r.prompt || '').slice(0, 100).replace(/\s+/g, ' '),
    })
    continue
  }
  assignments.push({
    video_id: r.id,
    episode_number: hit.n,
    method: hit.method,
    score: hit.score || null,
    existing_sb: r.storyboard_id,
  })
}

// Inherit from nearest prior matched video (prefer same user, within 6h)
const assignById = new Map(assignments.map((a) => [a.video_id, a]))
const rowById = new Map(rows.map((r) => [r.id, r]))
let inherited = 0
function inheritOne(videoId, method, { hours = 6, forward = false } = {}) {
  if (assignById.has(videoId)) return false
  const row = rowById.get(videoId)
  if (!row) return false
  const t0 = Date.parse(row.created_at)
  let bestSame = null
  let bestAny = null
  const windowMs = hours * 3600 * 1000
  for (const other of rows) {
    if (other.id === row.id) continue
    const a = assignById.get(other.id)
    if (!a) continue
    const dt = Date.parse(other.created_at) - t0
    if (!forward && (dt > 0 || -dt > windowMs)) continue
    if (forward && (dt < 0 || dt > windowMs)) continue
    if (!forward && dt > 0) continue
    if (row.user_id != null && other.user_id === row.user_id) bestSame = a
    bestAny = a
  }
  const src = bestSame || bestAny
  if (!src) return false
  const a = {
    video_id: videoId,
    episode_number: src.episode_number,
    method,
    score: null,
    existing_sb: row.storyboard_id,
  }
  assignments.push(a)
  assignById.set(videoId, a)
  inherited += 1
  return true
}

for (const u of unmatched.filter((x) => x.face_swap)) inheritOne(u.id, 'inherit_faceswap')
for (const u of unmatched.filter((x) => !x.face_swap)) inheritOne(u.id, 'inherit_nearby')
for (const u of unmatched.filter((x) => !assignById.has(x.id))) {
  inheritOne(u.id, 'inherit_forward', { hours: 24, forward: true })
    || inheritOne(u.id, 'inherit_nearby_long', { hours: 48 })
}
const unmatchedFinal = unmatched.filter((u) => !assignById.has(u.id))

const summary = {
  drama_id: DRAMA_ID,
  apply: APPLY,
  created_episodes: createdEps,
  total_videos: rows.length,
  matched: assignments.length,
  unmatched: unmatchedFinal.length,
  inherited_faceswap: inherited,
  by_method: {},
  by_ep: {},
}
for (const a of assignments) {
  summary.by_method[a.method] = (summary.by_method[a.method] || 0) + 1
  summary.by_ep[a.episode_number] = (summary.by_ep[a.episode_number] || 0) + 1
}

let linked = 0
let skippedExisting = 0
const maxSbNumStmt = db.prepare(`
  SELECT COALESCE(MAX(storyboard_number), 0) AS n
  FROM storyboards WHERE episode_id = ? AND deleted_at IS NULL
`)
const insertSb = db.prepare(`
  INSERT INTO storyboards (
    episode_id, storyboard_number, title, clip_source, status, video_prompt, created_at, updated_at
  ) VALUES (?, ?, ?, 'video_studio', 'pending', ?, ?, ?)
`)
const updateVideo = db.prepare(`
  UPDATE video_generations SET storyboard_id = ?, updated_at = ? WHERE id = ?
`)

if (APPLY) {
  const writeTx = db.transaction(() => {
    for (const a of assignments) {
      if (a.existing_sb) {
        skippedExisting += 1
        continue
      }
      const episodeId = epByNum.get(a.episode_number)
      if (!episodeId) throw new Error('missing episode ' + a.episode_number)
      const nextNum = Number(maxSbNumStmt.get(episodeId).n || 0) + 1
      const prompt = rows.find((r) => r.id === a.video_id)?.prompt || null
      const sb = insertSb.run(
        episodeId,
        nextNum,
        `\u901a\u9053\u7247\u6bb5 ${nextNum}`,
        prompt ? String(prompt).slice(0, 4000) : null,
        ts,
        ts,
      )
      updateVideo.run(Number(sb.lastInsertRowid), ts, a.video_id)
      linked += 1
    }
  })
  writeTx()
}

fs.writeFileSync(
  '/tmp/heiress_episode_apply_report.json',
  JSON.stringify({ summary, unmatched_sample: unmatchedFinal.slice(0, 30), linked, skippedExisting }, null, 2),
)

console.log(JSON.stringify({ summary, linked, skippedExisting, unmatched_sample: unmatchedFinal.slice(0, 12) }, null, 2))
console.log(APPLY ? 'APPLIED' : 'DRY_RUN')
