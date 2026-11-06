import Database from 'better-sqlite3'
import fs from 'fs'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const DRAMA_ID = 39
const MAX_EP = 46

const CN = {
  '\u96f6': 0, '\u3007': 0, '\u4e00': 1, '\u4e8c': 2, '\u4e24': 2, '\u4e09': 3,
  '\u56db': 4, '\u4e94': 5, '\u516d': 6, '\u4e03': 7, '\u516b': 8, '\u4e5d': 9,
  '\u5341': 10, '\u767e': 100,
}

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

const CN_NUM = '0-9\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e\u96f6\u3007\u4e24'
const RE_EP_HASH = new RegExp('#{1,6}\\s*\u7b2c\\s*([' + CN_NUM + ']+)\\s*\u96c6')
const RE_EP_PIPE = new RegExp('\u7b2c\\s*([' + CN_NUM + ']+)\\s*\u96c6\\s*[\\uFF5C|]')
const RE_EP_ANY = new RegExp('\u7b2c\\s*([' + CN_NUM + ']+)\\s*\u96c6')
const RE_SCRIPT_EP = new RegExp('\u7b2c([' + CN_NUM + ']+)\u96c6', 'g')

function extractEpisodeFromPrompt(prompt) {
  const t = String(prompt || '')
  for (const re of [RE_EP_HASH, RE_EP_PIPE, RE_EP_ANY]) {
    const m = t.match(re)
    if (!m) continue
    const n = clampEp(cnToInt(m[1]))
    if (n) return { n, method: 'marker', raw: m[0] }
  }

  const shotRes = [
    /#{1,6}\s*(\d{1,2})\s*[-－]\s*\d+[A-Za-z]?/,
    /(?:\u955c\u5934|\u573a\u6b21|\u573a\u666f|Shot|SHOT)\s*(\d{1,2})\s*[-－]\s*\d+[A-Za-z]?/i,
    /(?:^|[\n\r\uFF5C|:：])\s*(\d{1,2})\s*[-－]\s*\d+[A-Za-z]?(?=\s*[\uFF5C|\n\r]|[\u4e00-\u9fff])/,
  ]
  for (const re of shotRes) {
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
    eps.set(cur.n, { n: cur.n, body, freq, tokens })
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

function bestEpisodeByText(prompt, corpus) {
  const tokens = tokenize(prompt)
  if (tokens.length < 6) return null
  let best = null
  let second = 0
  for (const ep of corpus.values()) {
    const s = scoreAgainstEpisode(tokens, ep)
    if (!best || s > best.score) {
      second = best?.score || 0
      best = { n: ep.n, score: s, method: 'text' }
    } else if (s > second) {
      second = s
    }
  }
  if (!best) return null
  if (best.score < 2.2) return null
  if (best.score - second < 0.35 && best.score < 4) return null
  return best
}

const scriptPath = process.argv[2]
if (!scriptPath || !fs.existsSync(scriptPath)) {
  console.error('usage: node preview.mjs /path/to/script.txt')
  process.exit(1)
}
const scriptText = fs.readFileSync(scriptPath, 'utf8')
const corpus = buildEpisodeCorpus(scriptText)
console.log('corpus_eps', [...corpus.keys()].sort((a, b) => a - b).join(','))

const rows = db.prepare(`
  SELECT id, provider, status, storyboard_id, prompt, created_at
  FROM video_generations
  WHERE drama_id = ? AND deleted_at IS NULL
  ORDER BY id
`).all(DRAMA_ID)

const summary = {
  total: rows.length,
  byMethod: {},
  byEp: {},
  unmatched: 0,
  alreadyLinked: 0,
  faceSwapLikely: 0,
}
const unmatchedSamples = []
const assignments = []

for (const r of rows) {
  if (r.storyboard_id) summary.alreadyLinked += 1
  let hit = extractEpisodeFromPrompt(r.prompt)
  if (!hit) hit = bestEpisodeByText(r.prompt, corpus)
  if (!hit) {
    summary.unmatched += 1
    const head = String(r.prompt || '').slice(0, 120).replace(/\s+/g, ' ')
    if (/\u53ea\u5c06\s*@\u89c6\u9891|\u9ed1\u5757\u66ff\u6362|\u5bf9\u4e0d\u9f50\u53e3\u578b/.test(String(r.prompt || ''))) {
      summary.faceSwapLikely += 1
    }
    if (unmatchedSamples.length < 15) unmatchedSamples.push({ id: r.id, head })
    continue
  }
  summary.byMethod[hit.method] = (summary.byMethod[hit.method] || 0) + 1
  summary.byEp[hit.n] = (summary.byEp[hit.n] || 0) + 1
  assignments.push({
    video_id: r.id,
    episode_number: hit.n,
    method: hit.method,
    score: hit.score || null,
    raw: hit.raw || null,
    storyboard_id: r.storyboard_id,
  })
}

fs.writeFileSync('/tmp/heiress_episode_assignments.json', JSON.stringify({ summary, assignments }, null, 2))
console.log(JSON.stringify({ summary, unmatchedSamples }, null, 2))
console.log('wrote /tmp/heiress_episode_assignments.json', assignments.length)
