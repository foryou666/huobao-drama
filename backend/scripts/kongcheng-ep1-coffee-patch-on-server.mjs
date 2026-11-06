/**
 * 《请别叫醒我》第1集补拍：原剧本场1「泼咖啡」（此前整场漏拍）
 * Seedance 2.0 + 480p + hei.mp4
 * 线上：npx tsx scripts/kongcheng-ep1-coffee-patch-on-server.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const API = process.env.KONGCHENG_API || 'http://127.0.0.1:5679/api/v1'
const OUT = process.env.KONGCHENG_EP1_COFFEE_OUT || path.join(APP, 'data/tmp/kongcheng-ep1-coffee-jobs.json')
const MODEL = 'doubao_seedance_2'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = Number(process.env.KONGCHENG_SHOT_WAIT_MS || 62000)
const DRAMA_ID = 45
const EPISODE_ID = 777
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
const ONLY_CODES = new Set(
  String(process.env.KONGCHENG_ONLY_CODES || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean),
)
const FORCE_NEW = ['1', 'true', 'yes'].includes(String(process.env.KONGCHENG_FORCE_NEW || '').toLowerCase())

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

const heiAbs = path.join(APP, 'data', HEI_PATH)
if (!fs.existsSync(heiAbs)) throw new Error('hei.mp4 missing: ' + heiAbs)
console.log('hei.mp4 ok', HEI_PATH, fs.statSync(heiAbs).size)

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')
console.log('admin', JSON.stringify({ id: admin.id, username: admin.username, credits: admin.credits_balance }))

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/') || raw.startsWith('asset://')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}
function pickChar(name) {
  const row = db.prepare(`SELECT id, name, image_url, local_path FROM characters WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('missing char ' + name)
  return { ...row, url: urlOf(row) }
}
function pickScene(location, time = '日') {
  const row = db.prepare(`SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND time=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, location, time)
  if (!row || !urlOf(row)) throw new Error('missing scene ' + location)
  return { ...row, url: urlOf(row) }
}
function pickProp(name) {
  const row = db.prepare(`SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('missing prop ' + name)
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const char = db.prepare(`SELECT id, name, voice_sample_url FROM characters WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, name)
  let url = String(char?.voice_sample_url || '').trim()
  if (!url) {
    const asset = db.prepare(`SELECT local_path, url FROM assets WHERE drama_id=? AND type='voice' AND name=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1`).get(DRAMA_ID, `${name}的声音`)
    url = String(asset?.local_path || asset?.url || '').trim()
  }
  if (!url) throw new Error('missing voice ' + name)
  return { name, url: url.replace(/^\/+/, '').startsWith('static/') ? url.replace(/^\/+/, '') : `static/${url.replace(/^\/+/, '').replace(/^static\//, '')}` }
}

const ASSETS = {
  cabin: pickScene('客机客舱', '日'),
  suran: pickChar('苏然'),
  zhouxiao: pickChar('周晓'),
  coffee: pickProp('纸杯咖啡'),
}
const VOICES = { suran: pickVoice('苏然'), zhouxiao: pickVoice('周晓') }
const LABELS = { cabin: '客机客舱', suran: '苏然', zhouxiao: '周晓', coffee: '纸杯咖啡' }
console.log('assets ok', Object.keys(ASSETS).map((k) => `${k}:${ASSETS[k].url}`).join(' | '))

function imageRefs(...keys) {
  return keys.map((key, i) => ({ type: 'image', role: 'reference_image', label: LABELS[key], url: ASSETS[key].url, index: i + 1 }))
}
function audioRefs(...keys) {
  return keys.map((key, i) => ({ type: 'audio', role: 'reference_audio', label: `${LABELS[key]}的声音`, url: VOICES[key].url, index: i + 1 }))
}
function contentRefs(imageKeys, voiceKeys = []) {
  return [...imageRefs(...imageKeys), ...audioRefs(...voiceKeys), { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH }]
}
function headerOf(imageKeys, voiceKeys = []) {
  const imgs = imageKeys.map((key, i) => {
    if (key === 'cabin') return `@图片${i + 1}是客机客舱（场景结构跟参考图；不要把定妆拼图带进成片）。`
    if (key === 'suran' || key === 'zhouxiao') return `@图片${i + 1}是${LABELS[key]}（五官发型服装画风跟参考图；数字人质感，禁止真人实拍）。`
    return `@图片${i + 1}是${LABELS[key]}（道具外形跟参考图）。`
  }).join('')
  const auds = voiceKeys.map((key, i) => `@音频${i + 1}是${LABELS[key]}的声音，${LABELS[key]}每句只用@音频${i + 1}，禁止换声。`).join('')
  return `${imgs}${auds}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。`
}

const CABIN_LOCK = `[机舱几何·全剧锁定]
窄体单通道；左 A-B-C | 过道 | 右 D-E-F；第14排。
苏然坐死 14A 面向机头。周晓站中央过道贴 14C 外侧，面向左舷服务（站立，禁止对坐）。
全体乘客面向机头。禁止空舱。不越轴：拍苏然左窗右过道。`

const STYLE = `[视觉特效/UI]无字幕无花字无水印。台词只出声。
[风格]竖屏9:16、短剧数字人质感、台词驱动正反打硬切。禁止真人实拍。@视频1只计费禁止抄画面。
谁说话切谁；对白单人近景；硬切；口型对准台词。`

const SHOTS = [
  {
    code: '1-0A',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'coffee'],
    voices: ['suran', 'zhouxiao'],
    title: '泼咖啡·手滑·先看自己袖子·补拍v1',
    prompt: `[分镜编号]：1-0A｜泼咖啡·手滑·先看自己袖子·补拍v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。本条为第1集原剧本场1补拍，时间线在贴便签之前。

[场景空间]
日，内景，H航经济舱第14排。第一帧托盘斜插撞肘，咖啡泼袖。禁止空镜。

${CABIN_LOCK}

[人物站位与轴线]
苏然坐 14A；周晓站过道推餐车，纸杯咖啡跟参考图。

[人物、动作与台词]
【镜头1·泼洒 / 近景】
【85mm｜拍苏然袖肘｜常速硬切｜托盘撞上，咖啡浇半条袖子；她没叫，抬手看袖管往下淌｜焦点锁袖｜无字幕】
周晓（画外，惊）：“哎呀。”

【镜头2·手滑了 / 近景】
【85mm｜拍周晓｜常速定机｜先低头看自己制服袖口（干净），再抬眼假歉张嘴｜焦点锁周晓｜无字幕】
周晓（假歉）：“不好意思啊，手滑了。”

【镜头3·递纸巾不接 / 近景】
【85mm｜拍手｜常速硬切｜她抽纸巾递出；苏然不接｜焦点锁纸巾与苏然手｜无字幕】
（无台词，0.3秒切）

【镜头4·连看都没看 / 近景】
【85mm｜拍苏然｜常速定机｜仍坐 14A，冷看着她张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（冷）：“你连看都没看我一眼。”

【镜头5·看了呀 / 近景】
【85mm｜拍周晓｜常速定机｜站过道辩解张嘴｜焦点锁周晓｜无字幕】
周晓（辩）：“看了呀。您袖子上，这不是擦着呢嘛。”

【镜头6·先看自己袖子 / 近景】
【85mm｜拍苏然｜常速硬切｜盯死她张嘴｜焦点锁苏然｜无字幕】
苏然（钉死）：“你先看的是你自己的袖子。你先确认，你的制服没脏。”

【镜头7·怕耽误 / 近景收尾】
【85mm｜拍周晓｜常速定机｜噎住又找台阶张嘴｜焦点锁周晓｜无字幕】
周晓（虚）：“……我这不是怕耽误您时间嘛。”

[镜头语言]
泼洒 → 手滑 → 纸巾不接 → 连看都没看 → 看了呀 → 先看自己袖子 → 怕耽误。

${STYLE}`,
  },
  {
    code: '1-0B',
    duration: 14,
    assets: ['cabin', 'suran', 'zhouxiao', 'coffee'],
    voices: ['suran', 'zhouxiao'],
    title: '袖子不在乎·碾鞋尖·换毯子·补拍v1',
    prompt: `[分镜编号]：1-0B｜袖子不在乎·碾鞋尖·换毯子·补拍v1
时长：约 13-14s｜镜头数：5 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。接 1-0A，仍在贴便签之前。

[场景空间]
同一客舱第14排。周晓推车碾过鞋尖后假殷勤。禁止空镜。

${CABIN_LOCK}

[人物、动作与台词]
【镜头1·袖子不在乎 / 近景】
【85mm｜拍苏然｜常速定机｜仍坐 14A；湿袖拢起一点张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（冷）：“我的袖子脏了，你不在乎。你的制服脏了，你要重洗。”

【镜头2·笑着推车 / 近景】
【50mm｜拍周晓｜常速硬切｜她笑一下推车往前；车轮碾过苏然鞋尖｜焦点锁车轮与鞋｜无字幕】
（动作，0.4秒内接下句）

【镜头3·换毯子 / 近景】
【85mm｜拍周晓｜常速定机｜回头假关心张嘴，说完不等回答转身走｜焦点锁周晓｜无字幕】
周晓（回头，假热）：“女士，要不要给您换条毯子？这样湿着，容易着凉。”

【镜头4·苏然拢袖 / 近景】
【85mm｜拍苏然｜常速定机｜把湿袖拢紧；眼神冷｜画面左侧舷窗｜焦点锁苏然｜无字幕】
（无台词，0.3秒切）

【镜头5·舷窗收尾 / 近景收尾】
【85mm｜拍苏然侧脸｜常速定机｜看向舷窗；手指外套口袋里手机边缘一下（不亮屏、不烧录通话UI）｜焦点锁侧脸｜无字幕】
（无台词：场1收束，接后段贴便签线。）

[镜头语言]
袖子不在乎 → 碾鞋尖 → 换毯子假殷勤 → 拢袖 → 舷窗收束。

${STYLE}`,
  },
]

const { assertDialogueCoverage } = await import(pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href)
assertDialogueCoverage(1, SHOTS, { extraKeys: ['scene1'] })

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

async function req(pathname, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API}${pathname}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let json
  try { json = text ? JSON.parse(text) : {} } catch { throw new Error(`非JSON ${res.status}: ${text.slice(0, 200)}`) }
  if (!res.ok || (json.code && json.code >= 400)) throw new Error(json.message || `${res.status} ${pathname}`)
  return json.data ?? json
}

const token = await signUserToken({
  id: admin.id, username: admin.username, displayName: admin.display_name || admin.username, role: 'admin',
})

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_ID || Number(e.episode_number) === 1)
if (!ep) throw new Error('missing episode 1')
console.log('drama', DRAMA_ID, 'episode', ep.id, 'MODEL', MODEL, 'hei', HEI_PATH)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

async function certifySparkHubPortraits() {
  for (const name of ['苏然', '周晓']) {
    const charRow = db.prepare(`SELECT id FROM characters WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, name)
    const st0 = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub`, { token }).catch(() => ({}))
    if (String(st0.spark_hub_asset_status || st0.status || '').toLowerCase() === 'active') {
      console.log('certify_already', name, st0.spark_hub_asset_id || st0.asset_id)
      continue
    }
    const result = await req(`/portraits/characters/${charRow.id}/sync-asset`, { method: 'POST', token, body: { provider: 'spark_hub', force: false } })
    console.log('certify_result', name, result.spark_hub_asset_status || result.status, result.spark_hub_asset_id || result.asset_id)
  }
}
await certifySparkHubPortraits()

function existingShotRow(code, title) {
  return db.prepare(`
    SELECT id, status, provider, model FROM video_generations
    WHERE drama_id=? AND user_id=? AND (deleted_at IS NULL OR deleted_at='') AND prompt LIKE ?
    ORDER BY id DESC LIMIT 1
  `).get(DRAMA_ID, admin.id, `%${code}｜${title}%`)
}

async function waitForAdminThrottle() {
  const last = db.prepare(`SELECT id, created_at FROM video_generations WHERE user_id=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1`).get(admin.id)
  if (!last?.created_at) return
  const t = Date.parse(String(last.created_at).replace(' ', 'T') + (String(last.created_at).includes('Z') ? '' : 'Z'))
  if (!Number.isFinite(t)) { await sleep(WAIT_MS); return }
  const wait = t + WAIT_MS - Date.now() + 2000
  if (wait > 0) { console.log('wait', Math.ceil(wait / 1000), 's'); await sleep(wait) }
}

const submitted = []
const doneCodes = new Set()
if (ONLY_CODES.size) console.log('ONLY_CODES', [...ONLY_CODES].join(','))
if (FORCE_NEW) console.log('FORCE_NEW on')

for (const shot of SHOTS) {
  if (ONLY_CODES.size && !ONLY_CODES.has(shot.code)) { console.log('skip', shot.code); continue }
  if (!FORCE_NEW) {
    const existing = existingShotRow(shot.code, shot.title)
    const st = String(existing?.status || '').toLowerCase()
    if (existing && ['pending', 'processing', 'queued', 'completed'].includes(st)) {
      submitted.push({ code: shot.code, id: existing.id, status: existing.status, reused: true })
      doneCodes.add(shot.code)
      console.log('skip', shot.code, 'already', existing.id)
      continue
    }
  }
  const voiceKeys = shot.voices || []
  const refsPayload = contentRefs(shot.assets, voiceKeys)
  const body = {
    prompt: `${headerOf(shot.assets, voiceKeys)}\n${shot.prompt}`,
    spark_hub: true, config_id: configId, model: MODEL, resolution: RESOLUTION,
    duration: shot.duration, aspect_ratio: ASPECT, drama_id: DRAMA_ID, episode_id: ep.id, episode_number: 1,
    reference_mode: 'multiple',
    reference_image_urls: refsPayload.filter((r) => r.type === 'image').map((r) => r.url),
    content_refs: refsPayload, studio_submit_grace: true, submit_grace_sec: 8, generate_audio: true,
  }
  let row = null
  for (let attempt = 1; attempt <= 8; attempt++) {
    await waitForAdminThrottle()
    try { row = await req('/videos', { method: 'POST', token, body }); break }
    catch (err) {
      const msg = String(err?.message || err)
      const retrySec = Number((msg.match(/请\s*(\d+)\s*秒后再试/) || [])[1] || 0)
      if (!retrySec && !msg.includes('过于频繁')) throw err
      await sleep(Math.max((retrySec + 3) * 1000, WAIT_MS))
    }
  }
  if (!row) throw new Error(shot.code + ' submit failed')
  const hasHei = refsPayload.some((r) => r.type === 'video' && String(r.url).includes('jimeng-s25-discount-ref'))
  if (!hasHei) throw new Error(shot.code + ' missing hei')
  submitted.push({ code: shot.code, title: shot.title, id: row.id, status: row.status, model: row.model, hei: true })
  console.log('submitted', shot.code, 'id', row.id, 'model', row.model, 'hei', true)
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, hei: HEI_PATH, submitted }, null, 2))
}

console.log('jobs', JSON.stringify(submitted, null, 2))
const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 40 * 60 * 1000
while (Date.now() < deadline && ids.length) {
  await sleep(10000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    break
  }
}
fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, hei: HEI_PATH, submitted, finished_at: new Date().toISOString() }, null, 2))
console.log('done', OUT)
