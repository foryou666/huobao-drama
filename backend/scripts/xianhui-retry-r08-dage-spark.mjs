/**
 * 认证新 C22 路人图，按 Seedance 2.0 / 480p 重生第8集 R08-A~D（新视频 ID，不覆盖 8650-8653）。
 * cd /opt/hongguoduanju/backend && npx tsx scripts/xianhui-retry-r08-dage-spark.mjs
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
const C22_META = path.join(APP, 'data/tmp/xianhui-c22-passerby.json')
const OUT = path.join(APP, 'data/tmp/xianhui-retry-r08-dage-jobs.json')
const TARGET = ['R08-A', 'R08-B', 'R08-C', 'R08-D']
const CHAR_ID = 853
const CHAR_NAME = '高瘦书生'
const NEW_C22_FILE = 'e61de280-ffbb-4369-9248-61ab21842ae9'
const MODEL = 'doubao_seedance_2'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const DURATION = 15
const WAIT_MS = Number(process.env.XIANHUI_SHOT_WAIT_MS || 62000)
const CREDIT_NEED = Number(process.env.XIANHUI_SHOT_CREDITS || 1680)
const PASSERBY_MARK = '【路人】高瘦书生是县学路人同窗，不是杜林。杜林已经离开。画面里的这位大哥必须按图片里的土黄旧衣路人书生，禁止长成杜林。'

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

function currentC22Url() {
  const meta = fs.existsSync(C22_META) ? JSON.parse(fs.readFileSync(C22_META, 'utf8')) : {}
  if (String(meta.image_path || '').includes(NEW_C22_FILE)) return String(meta.image_path)
  const char = db.prepare('SELECT reference_images FROM characters WHERE id=?').get(CHAR_ID)
  try {
    const outfits = JSON.parse(char?.reference_images || '[]')
    const o = (Array.isArray(outfits) ? outfits : []).find((x) => x && x.outfit_id === 'C22')
    const url = String(o?.url || '')
    if (url.includes(NEW_C22_FILE)) return url
  } catch {}
  return ''
}

const allShots = payload.episodes.flatMap((ep) => ep.shots.map((s) => ({ ...s, episode: ep })))
  .filter((s) => TARGET.includes(s.code))
if (allShots.length !== TARGET.length) throw new Error('shots missing ' + TARGET.join(','))

const ASSET_URLS = {}
for (const shot of allShots) {
  for (const code of shot.assets) {
    if (ASSET_URLS[code]) continue
    ASSET_URLS[code] = resolveCode(code)
  }
}
const c22Url = currentC22Url()
if (!c22Url.includes(NEW_C22_FILE)) throw new Error('C22 不是新路人图: ' + (c22Url || 'MISSING'))
ASSET_URLS.C22 = { url: c22Url, src: 'passerby', code: 'C22' }
for (const code of ['S08', 'C03', 'C22']) {
  console.log('asset', code, CODE_META[code]?.label || '', ASSET_URLS[code]?.url || 'MISSING')
  if (!ASSET_URLS[code]?.url) throw new Error('缺少资产 ' + code)
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }
function labelOf(code) {
  if (code === 'C22') return '高瘦书生·路人同窗'
  return CODE_META[code]?.label || code
}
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
      : code === 'C22'
        ? '（路人同窗，不是杜林；只用这张土黄旧衣书生的五官与服装）'
        : '（人物身份锁定，只用五官与服装，不要把三视图格子带进成片）'
    return `@图片${i + 1}是${labelOf(code)}${extra}。`
  }).join('')
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕。无特效。无BGM。台词只出声，屏幕上不许出现任何文字。

[光影氛围]
明清写实。皮肤毛孔真实，布料真实，禁止塑料脸。外景自然光。

[风格]
好莱坞电影级写实、仿真人竖屏9:16、明清古装短剧。单人正反打，50/85/100mm 为主。禁止3D、CG、动漫、卡通。林惠贞是成年村女。高瘦书生是路人，不是杜林。
${PASSERBY_MARK}
说话的近景必须看得见嘴唇张开闭合，口型跟上台词，同时出人声。`

function expandShot(s) {
  const body = (s.beats || []).map((b, i) => {
    const [title, size, lens, cam, action, who, tone, line] = b
    let t = `【镜头${i + 1}·${title} / ${size}】\n【${lens}｜${cam}｜常速定机｜${action}｜焦点锁${who || '主体'}】`
    if (line && who) t += `\n${who}${tone ? `（${tone}）` : ''}：“${line}”`
    return t
  }).join('\n\n')
  return `[分镜编号]：${s.code}｜${s.title}
时长：约 14-15s｜镜头数：${(s.beats || []).length} 个｜画幅：9:16 竖屏｜仿真人
${PASSERBY_MARK}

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
  WHERE drama_id=? AND episode_number=8 AND (deleted_at IS NULL OR deleted_at='')
`).get(dramaId)
if (!epRow) throw new Error('缺少第8集')

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')
console.log('drama', dramaId, 'ep', epRow.id, 'spark', configId)

let newAssetId = ''
async function certifyC22() {
  const q = `&outfit_id=C22`
  console.log('certify_force', CHAR_NAME, 'C22', 'char', CHAR_ID)
  const result = await req(`/portraits/characters/${CHAR_ID}/sync-asset`, {
    method: 'POST', token, body: { provider: 'spark_hub', force: true, outfit_id: 'C22' },
  })
  let status = String(result.spark_hub_asset_status || result.status || '').toLowerCase()
  newAssetId = String(result.spark_hub_asset_id || result.asset_id || '').trim()
  console.log('certify_result', status, newAssetId, 'skipped', result.skipped)
  for (let i = 0; i < 60 && (status === 'processing' || status === 'pending'); i++) {
    await sleep(4000)
    const st = await req(`/portraits/characters/${CHAR_ID}/asset-status?provider=spark_hub${q}`, { token })
    status = String(st.spark_hub_asset_status || st.status || '').toLowerCase()
    newAssetId = String(st.spark_hub_asset_id || st.asset_id || newAssetId).trim()
    console.log('certify_poll', status, newAssetId)
    if (status === 'active' || status === 'failed') break
  }
  if (status !== 'active') throw new Error(`C22 Spark 认证失败 ${status}`)
  console.log('certify_ok', newAssetId)
}
await certifyC22()

async function certifyUsed(code) {
  if (kindOf(code) !== 'character' || code === 'C22') return
  const name = CODE_META[code]?.name
  if (!name) return
  const charRow = db.prepare(`
    SELECT id, name, reference_images FROM characters
    WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id LIMIT 1
  `).get(dramaId, name)
  if (!charRow) return
  const q = `&outfit_id=${encodeURIComponent(code)}`
  const st0 = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub${q}`, { token })
  const already = String(st0.spark_hub_asset_status || st0.status || '').toLowerCase()
  if (already === 'active') {
    console.log('certify_already', name, code)
    return
  }
  const result = await req(`/portraits/characters/${charRow.id}/sync-asset`, {
    method: 'POST', token, body: { provider: 'spark_hub', force: false, outfit_id: code },
  })
  let status = String(result.spark_hub_asset_status || result.status || '').toLowerCase()
  for (let i = 0; i < 40 && (status === 'processing' || status === 'pending'); i++) {
    await sleep(4000)
    const st = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub${q}`, { token })
    status = String(st.spark_hub_asset_status || st.status || '').toLowerCase()
    if (status === 'active' || status === 'failed') break
  }
  console.log('certify', name, code, status)
}

for (const shot of allShots) {
  for (const code of shot.assets) await certifyUsed(code)
}

function usesNewC22(videoRow) {
  const blob = `${videoRow?.reference_image_urls || ''}\n${videoRow?.reference_payload || ''}\n${videoRow?.prompt || ''}`
  return blob.includes(NEW_C22_FILE) || (newAssetId && blob.includes(newAssetId))
}

function existingNewTake(code) {
  const rows = db.prepare(`
    SELECT id, status, prompt, reference_image_urls, reference_payload
    FROM video_generations
    WHERE drama_id=? AND user_id=? AND (deleted_at IS NULL OR deleted_at='') AND prompt LIKE ?
    ORDER BY id DESC
  `).all(dramaId, admin.id, `%${code}｜%`)
  return rows.find((r) => usesNewC22(r)) || null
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

const submitted = []
for (const shot of allShots) {
  const exist = existingNewTake(shot.code)
  if (exist && ['pending', 'processing', 'queued', 'completed'].includes(String(exist.status || '').toLowerCase())) {
    submitted.push({ code: shot.code, title: shot.title, id: exist.id, status: exist.status, reused: true })
    console.log('skip', shot.code, exist.id, exist.status)
    continue
  }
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
    episode_number: 8,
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
      console.log('throttle', shot.code, 'attempt', attempt, msg)
      await sleep(Math.max((retrySec + 3) * 1000, WAIT_MS))
    }
  }
  if (!video) throw new Error(shot.code + ' submit failed')
  if (video.provider !== 'spark_hub') throw new Error('expected spark_hub got ' + video.provider)
  submitted.push({ code: shot.code, title: shot.title, id: video.id, status: video.status, old_ids: { 'R08-A': 8650, 'R08-B': 8651, 'R08-C': 8652, 'R08-D': 8653 }[shot.code] })
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, c22: c22Url, spark: newAssetId, submitted }, null, 2))
  console.log('submitted', shot.code, 'id', video.id, 'status', video.status)
}

const deadline = Date.now() + 40 * 60 * 1000
while (Date.now() < deadline) {
  let pending = 0
  for (const item of submitted) {
    const row = await req(`/videos/${item.id}`, { token })
    item.status = row.status
    item.error = row.error_msg || ''
    item.local_path = row.local_path || ''
    console.log(new Date().toISOString(), item.code, `#${row.id}:${row.status}`)
    if (!['completed', 'failed', 'cancelled'].includes(row.status)) pending += 1
  }
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, c22: c22Url, spark: newAssetId, submitted }, null, 2))
  if (!pending) break
  await sleep(12000)
}

const failed = submitted.filter((s) => s.status !== 'completed')
console.log('NEW_IDS', JSON.stringify(submitted.map((s) => ({ code: s.code, id: s.id, status: s.status })), null, 2))
if (failed.length) throw new Error('failed ' + failed.map((s) => `${s.code}#${s.id}:${s.status}`).join(','))
db.close()
console.log('done')
