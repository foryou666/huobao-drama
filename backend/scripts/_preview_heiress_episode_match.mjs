import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const DRAMA_ID = 39

const CN = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5,
  六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100,
}

function cnToInt(s) {
  if (/^\d+$/.test(s)) return Number(s)
  let n = 0
  if (s.includes('百')) {
    const [a, b] = s.split('百')
    n += (a ? (CN[a] ?? 0) : 1) * 100
    s = b || ''
  }
  if (s.includes('十')) {
    const [a, b] = s.split('十')
    n += (a ? (CN[a] ?? 0) : 1) * 10
    s = b || ''
  }
  if (s) n += CN[s] ?? 0
  return n || null
}

function extractEpisode(prompt) {
  const t = String(prompt || '')
  const patterns = [
    /#{1,6}\s*第\s*([0-9一二三四五六七八九十百零〇两]+)\s*集/,
    /第\s*([0-9一二三四五六七八九十百零〇两]+)\s*集/,
    /(?:^|[^\d])([1-4]\d|0?[1-9])\s*[-－]\s*\d+[A-Za-z]?(?=[^\d]|$)/,
  ]
  for (const re of patterns) {
    const m = t.match(re)
    if (!m) continue
    const n = cnToInt(m[1])
    if (n && n >= 1 && n <= 80) return { n, via: String(re) }
  }
  return null
}

const rows = db.prepare(`
  SELECT id, provider, status, storyboard_id, prompt
  FROM video_generations
  WHERE drama_id = ? AND deleted_at IS NULL
`).all(DRAMA_ID)

let matched = 0
let unmatched = 0
const byEp = new Map()
const unmatchedSamples = []
const viaCount = new Map()

for (const r of rows) {
  const hit = extractEpisode(r.prompt)
  if (!hit) {
    unmatched += 1
    if (unmatchedSamples.length < 20) {
      unmatchedSamples.push({
        id: r.id,
        provider: r.provider,
        head: String(r.prompt || '').slice(0, 160).replace(/\s+/g, ' '),
      })
    }
    continue
  }
  matched += 1
  viaCount.set(hit.via, (viaCount.get(hit.via) || 0) + 1)
  byEp.set(hit.n, (byEp.get(hit.n) || 0) + 1)
}

console.log(JSON.stringify({
  total: rows.length,
  matched,
  unmatched,
  alreadyLinked: rows.filter((r) => r.storyboard_id).length,
  viaCount: Object.fromEntries(viaCount),
  byEp: Object.fromEntries([...byEp.entries()].sort((a, b) => a[0] - b[0])),
  unmatchedSamples,
}, null, 2))
