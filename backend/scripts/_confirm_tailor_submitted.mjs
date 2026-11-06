/**
 * Confirm 神级裁缝 submitted vs missing episodes, including unbound / prompt-matched videos.
 */
import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const DRAMA_ID = 41
const USER_MISSING = [4, 5, 6, 7, 8, 14, 15, 16, 21, 22, 23, 24, 31, 32, 33, 34, 35, 36]
const SUSPECT_RECEIVED = [11, 12, 19, 20, 40]

function cnToInt(s) {
  const CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100 }
  if (/^\d+$/.test(s)) return Number(s)
  let n = 0
  let t = s
  if (t.includes('百')) {
    const [a, b] = t.split('百')
    n += (a ? (CN[a] ?? 0) : 1) * 100
    t = b || ''
  }
  if (t.includes('十')) {
    const [a, b] = t.split('十')
    n += (a ? (CN[a] ?? 0) : 1) * 10
    t = b || ''
  }
  if (t) n += CN[t] ?? 0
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
    if (n && n >= 1 && n <= 80) return n
  }
  return null
}

const eps = db.prepare(`
  SELECT id, episode_number, title
  FROM episodes
  WHERE drama_id=? AND deleted_at IS NULL
  ORDER BY episode_number
`).all(DRAMA_ID)
const epByNum = Object.fromEntries(eps.map((e) => [e.episode_number, e]))
const epById = Object.fromEntries(eps.map((e) => [e.id, e]))

const linked = db.prepare(`
  SELECT e.episode_number, e.title,
         COUNT(*) AS v_total,
         SUM(CASE WHEN v.status IN ('completed','success') THEN 1 ELSE 0 END) AS v_ok,
         SUM(CASE WHEN v.status IN ('completed','success') AND COALESCE(v.video_url,'')!='' THEN 1 ELSE 0 END) AS v_ok_url,
         SUM(CASE WHEN COALESCE(s.video_url,'')!='' THEN 1 ELSE 0 END) AS sb_vid,
         COUNT(DISTINCT s.id) AS sb
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id AND s.deleted_at IS NULL
  JOIN episodes e ON e.id=s.episode_id AND e.deleted_at IS NULL
  WHERE v.drama_id=? AND v.deleted_at IS NULL
  GROUP BY e.episode_number
  ORDER BY e.episode_number
`).all(DRAMA_ID)
const linkedMap = Object.fromEntries(linked.map((r) => [r.episode_number, r]))

const allVids = db.prepare(`
  SELECT v.id, v.status, v.storyboard_id, v.user_id, v.created_at, v.completed_at,
         COALESCE(v.video_url,'') AS video_url,
         substr(COALESCE(v.prompt,''),1,180) AS prompt_head,
         v.prompt
  FROM video_generations v
  WHERE v.drama_id=? AND v.deleted_at IS NULL
  ORDER BY v.id
`).all(DRAMA_ID)

const byPrompt = new Map()
const unbound = []
const boundWrong = []
for (const v of allVids) {
  const n = extractEpisode(v.prompt)
  if (n) byPrompt.set(n, (byPrompt.get(n) || 0) + (v.status === 'completed' || v.status === 'success' ? 1 : 0))
  if (!v.storyboard_id) {
    unbound.push({ id: v.id, status: v.status, n, head: v.prompt_head })
  }
}

const sbRows = db.prepare(`
  SELECT s.id, s.episode_id, e.episode_number, COALESCE(s.video_url,'') video_url, s.clip_source
  FROM storyboards s
  JOIN episodes e ON e.id=s.episode_id
  WHERE e.drama_id=? AND s.deleted_at IS NULL
`).all(DRAMA_ID)
const sbByEp = new Map()
for (const s of sbRows) {
  const rec = sbByEp.get(s.episode_number) || { sb: 0, withVid: 0 }
  rec.sb += 1
  if (s.video_url) rec.withVid += 1
  sbByEp.set(s.episode_number, rec)
}

console.log('=== linked completed videos ===')
for (let i = 1; i <= 41; i++) {
  const L = linkedMap[i]
  const S = sbByEp.get(i) || { sb: 0, withVid: 0 }
  const p = byPrompt.get(i) || 0
  const title = epByNum[i]?.title || ''
  const userMissing = USER_MISSING.includes(i)
  const userReceived = !userMissing
  const onlineHas = (L?.v_ok || 0) > 0 || S.withVid > 0
  let flag = ''
  if (userReceived && !onlineHas) flag = 'USER_SAYS_RECEIVED_BUT_ONLINE_EMPTY'
  if (userMissing && onlineHas) flag = 'USER_SAYS_MISSING_BUT_ONLINE_HAS'
  console.log([
    i,
    title,
    `linked_ok=${L?.v_ok || 0}/${L?.sb || S.sb || 0}`,
    `sb_vid=${S.withVid}`,
    `prompt_ok=${p}`,
    userMissing ? 'user=NOT_SUBMITTED' : 'user=RECEIVED',
    flag,
  ].join('\t'))
}

console.log('\n=== unbound videos ===', unbound.length)
for (const u of unbound.slice(0, 30)) console.log(JSON.stringify(u))

console.log('\n=== videos whose prompt says 11/12/19/20/40 ===')
for (const v of allVids) {
  const n = extractEpisode(v.prompt)
  if (!SUSPECT_RECEIVED.includes(n)) continue
  console.log(JSON.stringify({
    id: v.id,
    n,
    status: v.status,
    sb: v.storyboard_id,
    hasUrl: !!v.video_url,
    created: v.created_at,
    head: String(v.prompt_head || '').replace(/\s+/g, ' '),
  }))
}

const merges = db.prepare(`
  SELECT id, episode_id, title, status, merged_url, created_at
  FROM video_merges
  WHERE drama_id=? AND deleted_at IS NULL
  ORDER BY id
`).all(DRAMA_ID)
console.log('\n=== video_merges ===', merges.length)
for (const m of merges) {
  const ep = m.episode_id ? epById[m.episode_id] : null
  console.log(JSON.stringify({
    id: m.id,
    ep: ep?.episode_number || null,
    title: m.title,
    status: m.status,
    hasUrl: !!m.merged_url,
    created: m.created_at,
  }))
}

const deletedVids = db.prepare(`
  SELECT COUNT(*) c,
         SUM(CASE WHEN status IN ('completed','success') THEN 1 ELSE 0 END) ok
  FROM video_generations WHERE drama_id=? AND deleted_at IS NOT NULL
`).get(DRAMA_ID)
console.log('\ndeleted videos', deletedVids)

console.log('\n=== user missing vs online empty ===')
const onlineEmpty = []
const onlineHas = []
for (let i = 1; i <= 41; i++) {
  const L = linkedMap[i]
  if ((L?.v_ok || 0) > 0) onlineHas.push(i)
  else onlineEmpty.push(i)
}
console.log('user_not_submitted', USER_MISSING.join(','))
console.log('online_empty', onlineEmpty.join(','))
const extraOnlineEmpty = onlineEmpty.filter((n) => !USER_MISSING.includes(n))
const extraUserMissing = USER_MISSING.filter((n) => !onlineEmpty.includes(n))
console.log('online_empty_but_user_says_received', extraOnlineEmpty)
console.log('user_says_missing_but_online_has', extraUserMissing)

db.close()
