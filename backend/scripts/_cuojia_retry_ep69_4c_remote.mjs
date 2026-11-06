/**
 * 第69集重出 69-4C：含「如果痴傻的人是我」整段高潮。
 * Seedance 2.0 / 480p / 语速与节奏按正常 1.3 倍加快。
 * 替换不合格的 9950(69-4B)。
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
const AFTER_ID = 9950
const CODE = '69-4C'
const OUT = path.join(APP, 'data/tmp/cuojia-retry-ep69-4c.json')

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
        if (u === raw || u.endsWith(base) || raw.endsWith(path.posix.basename(u))) {
          return `asset://${aid}`
        }
      }
    }
  }
  return raw
}

const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=69 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第69集不存在')
console.log('replace', AFTER_ID, 'ep', ep.id, 'credits', admin.credits_balance, 'model', MODEL)

const xfm = pickCostume('许非墨·三维短剧')
const xy = pickCostume('祝小萤·青灰披风·三维短剧')
const sc = pickScene('徐府前院', '白日') || pickScene('徐府前院', '夜')
const vXy = pickVoice('祝小萤的声音')
const vXfm = pickVoice('许非墨的声音')

const xfmUrl = sparkRewrite(xfm.url)
const xyUrl = sparkRewrite(xy.url)
console.log('refs', { xfm: xfmUrl, xy: xyUrl, sc: sc?.url, vXy: vXy?.url, vXfm: vXfm?.url })

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光、禁止眼神特效、禁止荧光眼。眼睛正常人眼，深棕或黑色瞳孔，只有自然高光。

[画风]
红果竖屏三维CG短剧。角色必须是三维渲染模型：皮肤光滑细腻带高光，五官精致立体略美型，有轮廓光，一眼能看出是3D不是真人。
写实人体比例。古装身份、发型、服装跟参考图同一人。
禁止真人实拍，禁止照片级毛孔皮肤，禁止纪录片摄影。
禁止二次元平涂卡通，禁止大眼睛2D动漫，禁止Q版。
竖屏9:16、台词驱动、正反打硬切。
禁止横屏，禁止风景空镜。每个镜头第一帧就要有人在说话，或0.3秒内立刻接上台词。
禁止任何人眼睛闪金光。

[节奏·强制 1.3倍]
整体节奏必须是正常语速的 1.3 倍：口齿更快、句间几乎无停顿、正反打硬切间隔极短。
禁止拖腔、禁止长留白、禁止为凑时长加空镜。想了很久的停顿最多 0.4 秒就切下一句。
衣裳掉地动作干脆，禁止慢镜头。

[强制情绪·不准平]
禁止播音腔，禁止面无表情念词，禁止闭嘴配音。口型对准正在说的那一句。有@音频时音色必须跟着对应@音频。一句一镜。

[强制音效·不准静]
每镜必须有环境音效。对白时音效让后，但不能消失。`

const voiceBits = []
if (vXfm) voiceBits.push('@音频1是许非墨的声音，许非墨每句只用@音频1。')
if (vXy) voiceBits.push(`@音频${vXfm ? 2 : 1}是祝小萤的声音，祝小萤每句只用@音频${vXfm ? 2 : 1}。`)

const header = `@图片1是许非墨（深黑官常服，冷清；脸必须跟@图片1同一人；不是徐风清）。@图片2是祝小萤（十八岁女主，内穿鹅黄袄裙外罩青灰披风；脸必须跟@图片2同一人）。${sc ? '@图片3是徐府前院场景（只用空间陈设，黄昏光）。' : ''}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。${voiceBits.join('')}`

const aXfm = vXfm ? '@音频1' : ''
const aXy = vXfm ? (vXy ? '@音频2' : '') : (vXy ? '@音频1' : '')

const prompt = `${header}
[分镜编号]：${CODE}｜痴傻是我·一辈子·能呀·衣裳掉
时长：约 12s｜镜头数：5 个｜画幅：9:16 竖屏｜3D｜语速 1.3 倍

[场景空间]
黄昏，徐府前院。本镜必须从第一句「如果痴傻的人是我」开口，禁止省略第一句。
许非墨手里一直拿着一件衣裳（深色外袍或衣料），直到最后一镜才掉到地上。
禁止空镜。祝小萤穿着青灰披风。整体节奏 1.3 倍速，少留白。

[人物、动作与台词]
【镜头1·如果痴傻的人是我 / 近景】
【85mm｜许非墨，低声，手里握着衣裳｜常速硬切｜语速 1.3 倍｜焦点锁许非墨嘴】
【音效】黄昏院落风声，衣料轻响。
许非墨（低声${aXfm ? '，只用' + aXfm : ''}）：“如果痴傻的人是我。”

【镜头2·一辈子对我好吗 / 近景】
【85mm｜许非墨，顿，手里仍握衣裳｜常速硬切｜语速 1.3 倍｜焦点锁许非墨嘴】
【音效】环境音。
许非墨（顿${aXfm ? '，只用' + aXfm : ''}）：“你难道就能一辈子对我好吗。”

【镜头3·想了很久 / 近景】
【85mm｜祝小萤，认真想，极短停顿｜常速硬切｜焦点锁祝小萤眼】
【音效】风声。停顿最多 0.4 秒。
禁止这镜说出台词。只看她想一下。

【镜头4·能呀 / 近景】
【85mm｜祝小萤，认真地，抬眼看他｜常速硬切｜语速 1.3 倍｜焦点锁祝小萤嘴】
【音效】环境音一静。
祝小萤（认真地${aXy ? '，只用' + aXy : ''}）：“能呀。”

【镜头5·衣裳掉地 / 中近景收尾】
【50mm｜许非墨手里衣裳滑落掉在地上，他钉在原地不去捡｜常速硬切｜焦点先锁手中衣裳再锁落地】
【音效】衣裳落地一声轻响。他没去捡。动作干脆，禁止慢镜头。
禁止他捡起来。禁止任何人再说台词。钩子：能呀两个字把他钉在原地。

[镜头语言]
如果痴傻的人是我 → 一辈子对我好吗 → 想了很久 → 能呀 → 衣裳掉地。

${STYLE}`

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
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

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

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
  { type: 'image', role: 'reference_image', label: '许非墨·三维短剧', url: xfmUrl, index: 1 },
  { type: 'image', role: 'reference_image', label: '祝小萤·青灰披风·三维短剧', url: xyUrl, index: 2 },
]
if (sc) imgs.push({ type: 'image', role: 'reference_image', label: `${sc.location}·${sc.time || '黄昏'}`, url: sc.url, index: 3 })

const audios = []
if (vXfm) audios.push({ type: 'audio', role: 'reference_audio', label: '许非墨的声音', url: vXfm.url, index: audios.length + 1 })
if (vXy) audios.push({ type: 'audio', role: 'reference_audio', label: '祝小萤的声音', url: vXy.url, index: audios.length + 1 })

const body = {
  prompt,
  jimeng: true,
  provider: 'jimeng_web',
  model: MODEL,
  resolution: RESOLUTION,
  duration: 12,
  aspect_ratio: ASPECT,
  drama_id: DRAMA_ID,
  episode_id: ep.id,
  episode_number: 69,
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

fs.mkdirSync(path.dirname(OUT), { recursive: true })
const result = {
  ok: true,
  replace_of: AFTER_ID,
  code: CODE,
  id: row.id,
  status: row.status,
  provider: row.provider,
  model: row.model || MODEL,
  duration: row.duration,
  resolution: RESOLUTION,
  prompt_len: prompt.length,
}
fs.writeFileSync(OUT, JSON.stringify(result, null, 2))
console.log('SUBMITTED', JSON.stringify(result))
