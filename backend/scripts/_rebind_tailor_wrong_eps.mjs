/**
 * Rebind 神级裁缝 (drama 41) studio clips whose prompt episode != bound episode.
 *
 *   cd /opt/hongguoduanju/backend && npx tsx /tmp/_rebind_tailor_wrong_eps.mjs           # dry-run
 *   cd /opt/hongguoduanju/backend && npx tsx /tmp/_rebind_tailor_wrong_eps.mjs --apply    # write
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'

const APP = '/opt/hongguoduanju'
const DRAMA_ID = 41
const MAX_EP = 41
const APPLY = process.argv.includes('--apply')

process.chdir(path.join(APP, 'backend'))

function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    const k = m[1]
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(k in process.env) || !String(process.env[k] || '').trim()) process.env[k] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))

const { db, schema } = await import(pathToFileURL(path.join(APP, 'backend/src/db/index.ts')).href)
const { rebindVideoGenerationEpisode } = await import(
  pathToFileURL(path.join(APP, 'backend/src/utils/studio-video-episode.ts')).href
)
const { isNull, eq, and } = await import('drizzle-orm')

function clampEp(n) {
  return Number.isFinite(n) && n >= 1 && n <= MAX_EP ? n : null
}

function extractEpisode(prompt) {
  const t = String(prompt || '')
  let m = t.match(/分镜编号\]\s*[:：]?\s*(\d{1,2})\s*[-－]/)
  if (m) {
    const n = clampEp(Number(m[1]))
    if (n) return { n, method: 'shot_board', raw: m[0].slice(0, 40) }
  }
  m = t.match(/#{1,6}\s*第\s*(\d{1,2})\s*集/)
  if (m) {
    const n = clampEp(Number(m[1]))
    if (n) return { n, method: 'hash_ep', raw: m[0].slice(0, 40) }
  }
  m = t.match(/####\s*第\s*(\d{1,2})\s*集/)
  if (m) {
    const n = clampEp(Number(m[1]))
    if (n) return { n, method: 'md_ep', raw: m[0].slice(0, 40) }
  }
  const head = t.slice(0, 280)
  m = head.match(/第\s*(\d{1,2})\s*集/)
  if (m) {
    const n = clampEp(Number(m[1]))
    if (n) return { n, method: 'head_ep', raw: m[0].slice(0, 40) }
  }
  return null
}

const eps = db.select().from(schema.episodes)
  .where(and(eq(schema.episodes.dramaId, DRAMA_ID), isNull(schema.episodes.deletedAt)))
  .all()
const epById = new Map(eps.map((e) => [e.id, e]))
const epByNum = new Map(eps.map((e) => [e.episodeNumber, e]))

const videos = db.select().from(schema.videoGenerations)
  .where(and(eq(schema.videoGenerations.dramaId, DRAMA_ID), isNull(schema.videoGenerations.deletedAt)))
  .all()

const sbIds = [...new Set(videos.map((v) => v.storyboardId).filter(Boolean))]
const sbs = sbIds.length
  ? db.select().from(schema.storyboards).where(isNull(schema.storyboards.deletedAt)).all()
    .filter((s) => sbIds.includes(s.id))
  : []
const sbMap = new Map(sbs.map((s) => [s.id, s]))

const moves = []
const alreadyOk = []
const unmatched = []
const sharedConflict = []

const bySbTarget = new Map()
for (const v of videos) {
  const hit = extractEpisode(v.prompt)
  const sb = v.storyboardId ? sbMap.get(v.storyboardId) : null
  const boundEp = sb?.episodeId ? epById.get(sb.episodeId)?.episodeNumber ?? null : null
  if (!hit) {
    unmatched.push({
      id: v.id,
      status: v.status,
      bound: boundEp,
      head: String(v.prompt || '').slice(0, 90).replace(/\s+/g, ' '),
    })
    continue
  }
  if (boundEp === hit.n) {
    alreadyOk.push({ id: v.id, ep: hit.n, method: hit.method })
    continue
  }
  const rec = {
    video_id: v.id,
    status: v.status,
    from: boundEp,
    to: hit.n,
    method: hit.method,
    raw: hit.raw,
    storyboard_id: v.storyboardId,
    clip_source: sb?.clipSource || null,
  }
  moves.push(rec)
  if (v.storyboardId) {
    const list = bySbTarget.get(v.storyboardId) || []
    list.push(hit.n)
    bySbTarget.set(v.storyboardId, list)
  }
}

for (const [sbId, nums] of bySbTarget) {
  const uniq = [...new Set(nums)]
  if (uniq.length > 1) sharedConflict.push({ storyboard_id: sbId, targets: uniq })
}

const byFromTo = {}
for (const m of moves) {
  const k = `${m.from ?? 'none'}->${m.to}`
  byFromTo[k] = (byFromTo[k] || 0) + 1
}

const byTo = {}
for (const m of moves) byTo[m.to] = (byTo[m.to] || 0) + 1

console.log(JSON.stringify({
  apply: APPLY,
  videos: videos.length,
  already_ok: alreadyOk.length,
  unmatched: unmatched.length,
  to_move: moves.length,
  shared_conflict: sharedConflict,
  by_from_to: byFromTo,
  by_to: byTo,
  unmatched_sample: unmatched.slice(0, 15),
  move_sample: moves.slice(0, 25),
}, null, 2))

if (sharedConflict.length) {
  console.error('ABORT: shared storyboard with conflicting episode targets')
  process.exit(1)
}

if (!APPLY) {
  console.log('DRY_RUN — pass --apply to write')
  process.exit(0)
}

const results = []
for (const m of moves) {
  const r = rebindVideoGenerationEpisode(m.video_id, {
    dramaId: DRAMA_ID,
    episodeNumber: m.to,
  })
  results.push({
    video_id: m.video_id,
    from: m.from,
    to: r.episode_number,
    storyboard_id: r.storyboard_id,
  })
}

const after = db.select().from(schema.videoGenerations)
  .where(and(eq(schema.videoGenerations.dramaId, DRAMA_ID), isNull(schema.videoGenerations.deletedAt)))
  .all()
const afterSbIds = [...new Set(after.map((v) => v.storyboardId).filter(Boolean))]
const afterSbs = afterSbIds.length
  ? db.select().from(schema.storyboards).all().filter((s) => afterSbIds.includes(s.id) && !s.deletedAt)
  : []
const afterSbMap = new Map(afterSbs.map((s) => [s.id, s]))
const afterByEp = new Map()
for (const v of after) {
  const sb = v.storyboardId ? afterSbMap.get(v.storyboardId) : null
  const n = sb?.episodeId ? epById.get(sb.episodeId)?.episodeNumber : null
  if (!n) continue
  const rec = afterByEp.get(n) || { total: 0, ok: 0 }
  rec.total += 1
  if (v.status === 'completed' || v.status === 'success') rec.ok += 1
  afterByEp.set(n, rec)
}

const verifyWrong = []
for (const v of after) {
  const hit = extractEpisode(v.prompt)
  if (!hit) continue
  const sb = v.storyboardId ? afterSbMap.get(v.storyboardId) : null
  const boundEp = sb?.episodeId ? epById.get(sb.episodeId)?.episodeNumber ?? null : null
  if (boundEp !== hit.n) verifyWrong.push({ id: v.id, bound: boundEp, prompt: hit.n })
}

console.log(JSON.stringify({
  applied: results.length,
  remaining_wrong: verifyWrong.length,
  after_by_ep: Object.fromEntries([...afterByEp.entries()].sort((a, b) => a[0] - b[0])),
  remaining_sample: verifyWrong.slice(0, 10),
}, null, 2))
console.log('APPLIED', results.length)
