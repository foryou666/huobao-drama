/**
 * 重提 R44-E（旧任务 8924）：信使必须张嘴说话。新视频 ID，不覆盖 8924。
 * cd /opt/hongguoduanju/backend && npx tsx scripts/xianhui-retry-r44e-lipsync.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.XIANHUI_APP || '/opt/hongguoduanju'
const API = process.env.XIANHUI_API || 'http://127.0.0.1:5679/api/v1'
const TITLE = '我发誓做一个贤惠女人'
const LIVE_STATE = path.join(APP, 'data/tmp/xianhui-live-gen-state.json')
const D3_STATE = path.join(APP, 'data/tmp/xianhui-gen-state.json')
const SHOTS_PATH = process.env.XIANHUI_FULL_SHOTS || path.join(APP, 'data/tmp/xianhui-full-shots.json')
const JOBS_META = path.join(APP, 'data/tmp/xianhui-live-jobs.json')
const OUT = path.join(APP, 'data/tmp/xianhui-retry-r44e-jobs.json')
const CODE = 'R44-E'
const MODEL = 'doubao_seedance_2'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const DURATION = 15
const WAIT_MS = Number(process.env.XIANHUI_SHOT_WAIT_MS || 62000)
const CREDIT_NEED = Number(process.env.XIANHUI_SHOT_CREDITS || 1680)
const LIP_MARK = '【口型】说话必须张嘴，口型对台词，有清晰人声。禁止闭着嘴说话。'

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
loadEnvFile(path.join(APP, 'deploy/.env'))

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')
console.log('admin', JSON.stringify({ id: admin.id, username: admin.username, credits: admin.credits_balance }))

const payload = JSON.parse(fs.readFileSync(SHOTS_PATH, 'utf8'))
const jobsMeta = fs.existsSync(JOBS_META) ? JSON.parse(fs.readFileSync(JOBS_META, 'utf8')) : { jobs: [] }
const CODE_META = {}
for (const job of jobsMeta.jobs || []) {
  CODE_META[job.code] = {
    name: job.entity_name,
    label: job.group_label && job.group_label !== '定妆' && job.group_label !== '主图' && job.group_label !== '正反打'
      ? `${job.entity_name}·${job.group_label}`
      : job.entity_name,
  }
}

function loadState(p) {
  if (!fs.existsSync(p)) return { items: {} }
  try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch { return { items: {} } }
}

function pathFromGen(id) {
  const row = db.prepare('SELECT local_path, image_url FROM image_generations WHERE id=?').get(id)
  const raw = String(row?.local_path || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}

function resolveCode(code) {
  const live = loadState(LIVE_STATE).items?.[code]
  if (live?.status === 'ok' && live.generation_id) {
    const url = pathFromGen(live.generation_id)
    if (url) return { url, src: 'live', code }
  }
  const old = loadState(D3_STATE).items?.[code]
  if (old?.status === 'ok' && old.generation_id) {
    const url = pathFromGen(old.generation_id)
    if (url) return { url, src: '3d', code }
  }
  return null
}

const shot = payload.episodes.flatMap((ep) => ep.shots.map((s) => ({ ...s, episode: ep }))).find((s) => s.code === CODE)
if (!shot) throw new Error('missing shot ' + CODE)

const ASSET_URLS = {}
for (const code of shot.assets) {
  const hit = resolveCode(code)
  ASSET_URLS[code] = hit
  console.log('asset', code, CODE_META[code]?.label || '', hit ? `${hit.src} ${hit.url}` : 'MISSING')
  if (!hit?.url) throw new Error('缺少资产 ' + code)
}
if (!String(ASSET_URLS.C08?.url || '').includes('2d06a0ce')) {
  throw new Error('C08 不是纠错女主图: ' + (ASSET_URLS.C08?.url || ''))
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }
function labelOf(code) { return CODE_META[code]?.label || code }
function kindOf(code) {
  if (String(code).startsWith('S')) return 'scene'
  if (String(code).startsWith('P')) return 'prop'
  return 'character'
}
function refs(codes) {
  return codes.filter((c) => ASSET_URLS[c]?.url).map((code, i) => ({
    type: 'image', role: 'reference_image', label: labelOf(code), url: ASSET_URLS[code].url, index: i + 1,
  }))
}
function headerOf(codes) {
  return codes.filter((c) => ASSET_URLS[c]?.url).map((code, i) => {
    const extra = kindOf(code) === 'scene'
      ? '（场景锁定，只用空间陈设，不要把正反打拼图格子带进成片）'
      : '（人物身份锁定，只用五官与服装，不要把三视图格子带进成片）'
    return `@图片${i + 1}是${labelOf(code)}${extra}。`
  }).join('')
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕。无特效。无BGM。台词只出声，屏幕上不许出现任何文字。

[光影氛围]
明清写实。皮肤毛孔真实，布料真实，禁止塑料脸。内景油灯堂灯。

[风格]
好莱坞电影级写实、仿真人竖屏9:16、明清古装短剧。单人正反打，85mm 近景为主。禁止3D、CG、动漫、卡通。林惠贞是成年村女。信使是成年男子。
${LIP_MARK}
说话的近景必须看得见嘴唇张开闭合，口型跟上台词，同时出人声。不要闭唇、不要只眨眼点头装说话。`

function expandShot(s) {
  const body = (s.beats || []).map((b, i) => {
    const [title, size, lens, cam, action, who, tone, line] = b
    let t = `【镜头${i + 1}·${title} / ${size}】\n【${lens}｜${cam}｜常速定机｜${action}｜焦点锁${who || '主体'}】`
    if (line && who) t += `\n${who}${tone ? `（${tone}）` : ''}：“${line}”`
    return t
  }).join('\n\n')
  return `[分镜编号]：${s.code}｜${s.title}
时长：约 14-15s｜镜头数：${(s.beats || []).length} 个｜画幅：9:16 竖屏｜仿真人
${LIP_MARK}

[场景空间]
${s.space}

[人物站位与轴线]
${s.axis}

[人物、动作与台词]
${body}

[镜头语言]
${s.flow}

${STYLE}`
}

async function req(pathname, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API}${pathname}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try { json = text ? JSON.parse(text) : {} } catch {
    throw new Error(`非JSON ${res.status} ${pathname}: ${text.slice(0, 240)}`)
  }
  if (!res.ok || (json.code && json.code >= 400)) {
    throw new Error(json.message || `${res.status} ${pathname}: ${text.slice(0, 240)}`)
  }
  return json.data ?? json
}

const token = await signUserToken({
  id: admin.id, username: admin.username,
  displayName: admin.display_name || admin.username, role: 'admin',
})
const drama = db.prepare("SELECT id, title FROM dramas WHERE title LIKE '%贤惠女人%' AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1").get()
if (!drama) throw new Error('找不到剧：' + TITLE)
const dramaId = drama.id
const epRow = db.prepare(`
  SELECT id, episode_number FROM episodes
  WHERE drama_id=? AND episode_number=? AND (deleted_at IS NULL OR deleted_at='')
`).get(dramaId, shot.episode.number)
if (!epRow) throw new Error('缺少分集 ' + shot.episode.number)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')
console.log('drama', dramaId, 'ep', epRow.id, 'spark', configId)

function existingLipTake() {
  const rows = db.prepare(`
    SELECT id, status, prompt FROM video_generations
    WHERE drama_id=? AND user_id=? AND (deleted_at IS NULL OR deleted_at='')
      AND prompt LIKE ? ORDER BY id DESC
  `).all(dramaId, admin.id, `%${CODE}｜%`)
  return rows.find((r) => String(r.prompt || '').includes(LIP_MARK)) || null
}

async function waitForAdminThrottle() {
  const last = db.prepare(`
    SELECT id, created_at FROM video_generations
    WHERE user_id=? AND (deleted_at IS NULL OR deleted_at='')
    ORDER BY id DESC LIMIT 1
  `).get(admin.id)
  if (!last?.created_at) return
  const t = Date.parse(String(last.created_at))
  if (!Number.isFinite(t)) { await sleep(WAIT_MS); return }
  const wait = t + WAIT_MS - Date.now() + 2000
  if (wait > 0) {
    console.log('wait', Math.ceil(wait / 1000), 's after last admin video', last.id)
    await sleep(wait)
  }
}

const exist = existingLipTake()
if (exist && ['pending', 'processing', 'queued', 'completed'].includes(String(exist.status || '').toLowerCase())) {
  console.log('already', exist.id, exist.status)
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, id: exist.id, status: exist.status, reused: true }, null, 2))
} else {
  const left = db.prepare('SELECT credits_balance FROM users WHERE id=?').get(admin.id)?.credits_balance || 0
  if (left < CREDIT_NEED + 50) throw new Error('STOP_LOW_CREDITS ' + left)
  const contentRefs = refs(shot.assets)
  const body = {
    prompt: `${headerOf(shot.assets)}\n${expandShot(shot)}`,
    spark_hub: true,
    config_id: configId,
    model: MODEL,
    resolution: RESOLUTION,
    duration: DURATION,
    aspect_ratio: ASPECT,
    drama_id: dramaId,
    episode_id: epRow.id,
    episode_number: shot.episode.number,
    reference_mode: 'multiple',
    reference_image_urls: contentRefs.map((r) => r.url),
    content_refs: contentRefs,
    studio_submit_grace: true,
    submit_grace_sec: 8,
    generate_audio: true,
  }
  let video = null
  for (let attempt = 1; attempt <= 8; attempt++) {
    await waitForAdminThrottle()
    try {
      video = await req('/videos', { method: 'POST', token, body })
      break
    } catch (err) {
      const msg = String(err?.message || err)
      const retrySec = Number((msg.match(/请\s*(\d+)\s*秒后再试/) || [])[1] || 0)
      if (msg.includes('积分') || msg.includes('余额')) throw err
      if (!retrySec && !msg.includes('过于频繁')) throw err
      console.log('throttle attempt', attempt, msg)
      await sleep(Math.max((retrySec + 3) * 1000, WAIT_MS))
    }
  }
  if (!video) throw new Error('submit failed')
  if (video.provider !== 'spark_hub') throw new Error('expected spark_hub got ' + video.provider)
  console.log('submitted', CODE, 'id', video.id, 'status', video.status, 'provider', video.provider)
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, old_id: 8924, id: video.id, status: video.status }, null, 2))
}

const job = JSON.parse(fs.readFileSync(OUT, 'utf8'))
const id = job.id
const deadline = Date.now() + 25 * 60 * 1000
while (Date.now() < deadline) {
  const row = await req(`/videos/${id}`, { token })
  console.log(new Date().toISOString(), `#${row.id}:${row.status}`)
  if (['completed', 'failed', 'cancelled'].includes(row.status)) {
    console.log('FINAL', row.id, row.status, row.error_msg || row.local_path || row.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ ...job, status: row.status, error: row.error_msg, local_path: row.local_path }, null, 2))
    if (row.status !== 'completed') throw new Error(CODE + ' ' + row.status + ' ' + (row.error_msg || ''))
    break
  }
  await sleep(12000)
}
db.close()
console.log('NEW_ID', id)
console.log('done')
