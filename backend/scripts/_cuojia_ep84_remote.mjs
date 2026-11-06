/**
 * 《错嫁有喜》补时长 ep84：约 16s，Seedance 2.0 / 480p
 * 接 83 集后极短收束，锁立春月白+风清+洛子+音色。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 44
const MODEL = 'jimeng-video-seedance-2.0'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = 62000
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
const LUOZI = 'static/props/490a89fa-1484-4fb4-81c2-740b722831b5.jpg'
const OUT = path.join(APP, 'data/tmp/cuojia-ep84.json')

process.chdir(path.join(APP, 'backend'))
function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(m[1] in process.env) || !String(process.env[m[1]] || '').trim()) process.env[m[1]] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))
loadEnvFile(path.join(APP, 'deploy/.env'))

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/') || raw.startsWith('asset://')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}
function pickCostume(name) {
  const row = db.prepare("SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('costume missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickScene(location, time) {
  const row = db.prepare('SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL AND (? IS NULL OR time=?) LIMIT 1').get(DRAMA_ID, location, time || null, time || null)
    || db.prepare('SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, location)
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const row = db.prepare("SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='voice' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}
function parseOutfits(raw) {
  if (!raw) return []
  try {
    const j = typeof raw === 'string' ? JSON.parse(raw) : raw
    return Array.isArray(j) ? j : []
  } catch { return [] }
}
function sparkRewrite(url) {
  const raw = String(url || '').trim()
  if (!raw || raw.startsWith('asset://')) return raw
  const base = raw.split('/').pop()
  const chars = db.prepare("SELECT reference_images FROM characters WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='')").all(DRAMA_ID)
  for (const ch of chars) {
    for (const outfit of parseOutfits(ch.reference_images)) {
      const candidates = [outfit, ...(outfit.candidates || [])]
      for (const c of candidates) {
        const u = String(c.url || c.spark_hub_certified_url || '')
        const aid = c.spark_hub_asset_id || outfit.spark_hub_asset_id
        const st = String(c.spark_hub_asset_status || outfit.spark_hub_asset_status || '').toLowerCase()
        if (!aid || (st && st !== 'active')) continue
        if (u === raw || u.endsWith(base) || raw.endsWith(path.posix.basename(u))) return `asset://${aid}`
      }
    }
  }
  return raw
}
function ensureEpisode(num, title, body) {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
  let ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=? AND deleted_at IS NULL').get(DRAMA_ID, num)
  const full = `第${num}集 ${title}\n${body}`.trim()
  if (!ep) {
    const info = db.prepare(`INSERT INTO episodes (drama_id, episode_number, title, content, script_content, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'draft', ?, ?)`).run(DRAMA_ID, num, `第${num}集 ${title}`, full, full, now, now)
    ep = { id: Number(info.lastInsertRowid), episode_number: num, title: `第${num}集 ${title}` }
    console.log('created episode', ep.id, num)
  } else {
    db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(full, full, `第${num}集 ${title}`, now, ep.id)
  }
  return ep
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光。

[画风]
红果竖屏三维CG短剧。角色三维渲染：光滑CG皮肤、精致立体五官、轮廓光。
禁止真人实拍，禁止二次元卡通，禁止Q版。竖屏9:16、正反打硬切。
禁止空镜。禁止两人对白机械复读同一句。

[强制一致]
祝小萤脸服装锁参考图立春月白。徐风清锁知府常服，不是许非墨。
门上洛子必须跟同心络道具同一编法外形。有@音频则跟音色。一句一镜。

[强制音效]
每镜必须有环境音效。`

const xy = pickCostume('祝小萤·立春月白·三维短剧')
const xfq = pickCostume('徐风清·知府常服·三维短剧')
const sc = pickScene('徐府东院', '白日') || pickScene('徐府廊下', '白日')
const vXy = pickVoice('祝小萤的声音')
const vXfq = pickVoice('徐风清的声音')
const xyUrl = sparkRewrite(xy.url)
const xfqUrl = sparkRewrite(xfq.url)
if (!xyUrl.startsWith('asset://') || !xfqUrl.startsWith('asset://')) throw new Error('asset not certified')
if (!fs.existsSync(path.join(APP, 'data', LUOZI))) throw new Error('luozi missing')

const ep = ensureEpisode(84, '门上那只', '清晨东院，挂上补全的洛子，一句收束。')
console.log('ep', ep.id, 'credits', admin.credits_balance)

const CODE = '84-1A'
const DURATION = 16
const prompt = `@图片1是祝小萤（十八岁，立春月白交领长裙；脸服装必须跟@图片1同一人）。@图片2是徐风清（深青织金知府常服，温润；不是许非墨；脸必须跟@图片2同一人）。${sc ? '@图片3是徐府东院场景（只用空间陈设，清晨光）。' : ''}@图片4是同心络道具（手工丝线同心结洛子；门上挂的必须是这只外形，禁止换成香囊绣球）。@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。@音频1是祝小萤的声音，祝小萤每句只用@音频1。@音频2是徐风清的声音，徐风清每句只用@音频2。
[分镜编号]：${CODE}｜门上那只
时长：约 ${DURATION}s｜镜头数：5 个｜画幅：9:16 竖屏｜3D｜Seedance2.0

[场景空间]
清晨，徐府东院门框。第一句必须祝小萤先开口。门上要挂上@图片4那只补全的洛子。禁止空镜。禁止对白复读。

[人物、动作与台词]
【镜头1·挂上去 / 近景】
【85mm｜祝小萤踮脚把洛子挂上门框｜常速硬切｜焦点锁洛子与手】
【音效】线结轻碰木门。
祝小萤（认真地，只用@音频1）：“挂上去。这回是整只。”

【镜头2·以前缺一半 / 近景】
【85mm｜徐风清抬头看｜常速硬切｜焦点锁徐风清】
【音效】晨风。
徐风清（低声，只用@音频2）：“以前缺一半，风一吹就晃。”

【镜头3·现在不晃了 / 近景】
【85mm｜祝小萤仰头看洛子停稳｜常速硬切｜焦点锁祝小萤】
祝小萤（想，只用@音频1）：“现在线紧了。晃也晃不掉。”

【镜头4·谁来认门 / 近景】
【85mm｜徐风清｜常速硬切｜焦点锁徐风清】
徐风清（顿，只用@音频2）：“那以后谁来认门，先看这只。”

【镜头5·小萤的家 / 近景收尾】
【85mm｜祝小萤抓他袖口，洛子入画角｜常速硬切｜焦点锁祝小萤】
祝小萤（小声，只用@音频1）：“认到洛子，就认到小萤的家。”
徐风清（低声，只用@音频2）：“认到你，就够了。”

[镜头语言]
挂上去 → 以前缺一半 → 现在不晃 → 谁来认门 → 小萤的家。

${STYLE}`

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

async function req(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: body != null ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text } }
  if (!res.ok || json?.success === false || (json.code && json.code >= 400)) {
    throw new Error(json.message || json.error || `${res.status} ${text.slice(0, 400)}`)
  }
  return json.data ?? json
}

async function waitThrottle() {
  const last = db.prepare(`
    SELECT id, created_at FROM video_generations
    WHERE user_id=? AND (deleted_at IS NULL OR deleted_at='')
    ORDER BY id DESC LIMIT 1
  `).get(admin.id)
  if (!last?.created_at) return
  const raw = String(last.created_at)
  const t = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T') + (raw.includes('Z') ? '' : 'Z'))
  const wait = Number.isFinite(t) ? t + WAIT_MS - Date.now() + 2000 : WAIT_MS
  if (wait > 0) {
    console.log('wait', Math.ceil(wait / 1000), 's after', last.id)
    await sleep(wait)
  }
}

const imgs = [
  { type: 'image', role: 'reference_image', label: '祝小萤·立春月白·三维短剧', url: xyUrl, index: 1 },
  { type: 'image', role: 'reference_image', label: '徐风清·知府常服·三维短剧', url: xfqUrl, index: 2 },
]
if (sc) imgs.push({ type: 'image', role: 'reference_image', label: `${sc.location}·${sc.time || '白日'}`, url: sc.url, index: 3 })
imgs.push({ type: 'image', role: 'reference_image', label: '同心络', url: LUOZI, index: sc ? 4 : 3 })

const audios = []
if (vXy) audios.push({ type: 'audio', role: 'reference_audio', label: '祝小萤的声音', url: vXy.url, index: 1 })
if (vXfq) audios.push({ type: 'audio', role: 'reference_audio', label: '徐风清的声音', url: vXfq.url, index: 2 })

const body = {
  prompt,
  jimeng: true,
  provider: 'jimeng_web',
  model: MODEL,
  resolution: RESOLUTION,
  duration: DURATION,
  aspect_ratio: ASPECT,
  drama_id: DRAMA_ID,
  episode_id: ep.id,
  episode_number: 84,
  reference_mode: 'multiple',
  reference_image_urls: imgs.map((r) => r.url),
  content_refs: [
    ...imgs,
    { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
    ...audios,
  ],
  studio_submit_grace: true,
  submit_grace_sec: 8,
}

let row = null
for (let attempt = 1; attempt <= 8; attempt++) {
  await waitThrottle()
  try {
    row = await req('/videos', { method: 'POST', body })
    break
  } catch (err) {
    const msg = String(err?.message || err)
    const retrySec = Number((msg.match(/请\s*(\d+)\s*秒后再试/) || [])[1] || 0)
    if (!retrySec && !msg.includes('过于频繁')) throw err
    const wait = Math.max((retrySec + 3) * 1000, WAIT_MS)
    console.log('throttle', attempt, msg, 'wait', wait)
    await sleep(wait)
  }
}
if (!row) throw new Error('submit failed')

const result = { ok: true, code: CODE, id: row.id, status: row.status, duration: DURATION, model: MODEL }
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify(result, null, 2))
console.log('SUBMITTED', JSON.stringify(result))
