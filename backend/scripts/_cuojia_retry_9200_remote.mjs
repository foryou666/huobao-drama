/**
 * 重出 9200(26-3B)、9201(26-3C)。
 * 剧本铁律：徐府前厅有大屏风。
 * - 屏风那头：祝小萤 + 徐风清（编草兔）
 * - 屏风这头：许非墨端茶听声，禁止与祝小萤同框
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 44
const MODEL = 'jimeng-video-seedance-2.5'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = 62000
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
const OUT = path.join(APP, 'data/tmp/cuojia-retry-9200.json')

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
function pickProp(name) {
  const row = db.prepare('SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, name)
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

const ep = db.prepare('SELECT id FROM episodes WHERE drama_id=? AND episode_number=26 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第26集不存在')
console.log('ep', ep.id, 'credits', admin.credits_balance)

const xfm = pickCostume('许非墨·三维短剧')
const xfq = pickCostume('徐风清·知府常服·三维短剧')
const xy = pickCostume('祝小萤·鹅黄徐家日常·三维短剧')
const sc = pickScene('徐家前厅', '傍晚') || pickScene('徐家前厅', '白日')
const rabbit = pickProp('草兔子')
const vXy = pickVoice('祝小萤的声音')
const vXfq = pickVoice('徐风清的声音')
const vXfm = pickVoice('许非墨的声音')

const xfmUrl = sparkRewrite(xfm.url)
const xfqUrl = sparkRewrite(xfq.url)
const xyUrl = sparkRewrite(xy.url)
console.log('refs', { xfm: xfmUrl, xfq: xfqUrl, xy: xyUrl, sc: sc?.url, rabbit: rabbit?.url })

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光。眼睛正常人眼，深棕或黑色瞳孔，只有自然高光。

[画风]
红果竖屏三维CG短剧。角色必须是三维渲染模型：皮肤光滑细腻带高光，五官精致立体略美型，有轮廓光。
禁止真人实拍，禁止二次元卡通，禁止Q版。竖屏9:16、正反打硬切。
许非墨和徐风清必须是两张不同的脸。

[强制空间·屏风铁律]
徐府前厅中央有一座高大古风屏风，把空间分成两侧。
屏风那头（内侧/内间）：祝小萤与徐风清编草兔子；镜头拍这边时，画面里禁止出现许非墨的脸、身体、手、影子。
屏风这头（客座/外间）：许非墨独自端茶坐着听声；镜头拍这边时，画面里禁止出现祝小萤，最多只露出屏风背面。
禁止三人同框。禁止许非墨站在祝小萤身边。禁止许非墨从屏风后探头。

[强制情绪·不准平]
禁止播音腔，禁止面无表情念词。口型对准正在说的那一句。有@音频时音色跟着对应@音频。一句一镜。

[强制音效·不准静]
每镜必须有环境音效。对白时音效让后，但不能消失。`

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

async function submitOne(shot) {
  let row = null
  for (let attempt = 1; attempt <= 8; attempt++) {
    await waitThrottle()
    try {
      row = await req('/videos', { method: 'POST', body: shot.body })
      break
    } catch (err) {
      const msg = String(err?.message || err)
      const retrySec = Number((msg.match(/请\s*(\d+)\s*秒后再试/) || [])[1] || 0)
      if (!retrySec && !msg.includes('过于频繁')) throw err
      const wait = Math.max((retrySec + 3) * 1000, WAIT_MS)
      console.log('throttle', shot.code, attempt, msg, 'wait', wait)
      await sleep(wait)
    }
  }
  if (!row) throw new Error(shot.code + ' submit failed')
  console.log('SUBMITTED', shot.code, 'old', shot.oldId, '->', row.id, row.provider, row.status)
  return { ...shot, id: row.id, status: row.status, provider: row.provider }
}

// 9200 / 26-3B：屏风那头对话为主，插一条许非墨独处切镜
const headerB = `@图片1是祝小萤（十八岁女主，浅鹅黄交领袄裙，心智未开；脸必须跟@图片1同一人）。@图片2是徐风清（二十八岁知府，深青织金常服，温润；脸必须跟@图片2同一人；不是许非墨）。@图片3是许非墨（青年官员，深黑官常服，冷清；脸必须跟@图片3同一人；不是徐风清）。@图片4是徐家前厅黄昏场景（必须有高大屏风把空间分成两侧）。${rabbit ? '@图片5是草兔子道具（只取物件）。' : ''}@视频1只作计费参考，禁止复制该视频画面。@音频1是祝小萤的声音。@音频2是徐风清的声音。@音频3是许非墨的声音。`

const promptB = `${headerB}
[分镜编号]：26-3B｜前厅是不是有人·屏风重出
时长：约 22s｜镜头数：8 个｜画幅：9:16 竖屏｜3D

[场景空间]
黄昏，徐府前厅。中央高大屏风。
徐风清已在屏风那头陪祝小萤。许非墨独自在屏风这头客座端茶，一口没喝。
第一句必须祝小萤先开口。
铁律：祝小萤镜头里禁止出现许非墨；许非墨镜头里禁止出现祝小萤。

[人物、动作与台词]
【镜头1·前厅是不是有人 / 近景·屏风那头】
【85mm｜祝小萤，小声，背景可见屏风｜常速硬切｜焦点锁祝小萤】
【音效】屏风后搬凳子轻响。
祝小萤（小声，只用@音频1）：“前厅是不是有人。”
禁止许非墨入画。

【镜头2·有 / 近景·屏风那头】
【85mm｜徐风清，低声｜常速硬切｜焦点锁徐风清】
【音效】环境音。
徐风清（低声，只用@音频2）：“有。”
禁止许非墨入画。

【镜头3·那兔子，先收起来 / 近景·屏风那头】
【85mm｜祝小萤，想了想，把草兔往怀里收｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（想了想，只用@音频1）：“那兔子，先收起来。”
禁止许非墨入画。

【镜头4·切屏风这头·许非墨听 / 近景】
【85mm｜许非墨独自端着茶，屏风挡住另一侧，一口没喝，侧耳｜常速硬切｜焦点锁许非墨】
【音效】屏风那头隐约人声。
禁止祝小萤入画。禁止许非墨说话。只听。

【镜头5·夫君，这只给谁 / 近景·屏风那头】
【85mm｜祝小萤，认真地｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（认真地，只用@音频1）：“夫君，这只给谁。”
禁止许非墨入画。

【镜头6·给洒墨 / 近景·屏风那头】
【85mm｜徐风清，低声｜常速硬切｜焦点锁徐风清】
【音效】环境音。
徐风清（低声，只用@音频2）：“给洒墨。”
禁止许非墨入画。

【镜头7·洒墨的那只，昨天给过啦 / 近景·屏风那头】
【85mm｜祝小萤，摇头｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（摇头，只用@音频1）：“洒墨的那只，昨天给过啦。”
禁止许非墨入画。

【镜头8·那给管家 / 近景收尾·屏风那头】
【85mm｜徐风清，顿｜常速硬切｜焦点锁徐风清】
【音效】环境音。
徐风清（顿，只用@音频2）：“那给管家。”
禁止许非墨入画。

[镜头语言]
前厅是不是有人 → 有 → 先收起来 → 许非墨听 → 这只给谁 → 给洒墨 → 昨天给过 → 那给管家。

${STYLE}`

// 9201 / 26-3C：前半屏风那头，后半回到席上
const headerC = `@图片1是祝小萤（浅鹅黄交领袄裙；脸必须跟@图片1同一人）。@图片2是徐风清（深青知府常服；脸必须跟@图片2同一人；不是许非墨）。@图片3是许非墨（深黑官常服；脸必须跟@图片3同一人；不是徐风清）。@图片4是徐家前厅黄昏场景（必须有高大屏风分两侧）。${rabbit ? '@图片5是草兔子道具。' : ''}@视频1只作计费参考。@音频1是祝小萤的声音。@音频2是徐风清的声音。@音频3是许非墨的声音。`

const promptC = `${headerC}
[分镜编号]：26-3C｜管家要两只·屏风重出
时长：约 24s｜镜头数：8 个｜画幅：9:16 竖屏｜3D

[场景空间]
黄昏，徐府前厅，中央高大屏风。
前半段：徐风清仍在屏风那头陪祝小萤。
后半段：徐风清走回屏风这头客席，与许非墨对坐；祝小萤留在屏风那头，不再入画。
铁律：祝小萤与许非墨全程禁止同框。

[人物、动作与台词]
【镜头1·管家要两只 / 近景·屏风那头】
【85mm｜祝小萤，想了想｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（想了想，只用@音频1）：“管家要两只。他有个弟弟。”
禁止许非墨入画。

【镜头2·夫君你笑了 / 近景·屏风那头】
【85mm｜祝小萤，小声；徐风清嘴角一动｜常速硬切｜焦点锁祝小萤】
【音效】徐风清轻笑。
祝小萤（小声，只用@音频1）：“夫君，你笑了。”
禁止许非墨入画。

【镜头3·没有 / 近景·屏风那头】
【85mm｜徐风清，低声｜常速硬切｜焦点锁徐风清】
【音效】环境音。
徐风清（低声，只用@音频2）：“没有。”
禁止许非墨入画。

【镜头4·有。小萤看见了 / 近景·屏风那头】
【85mm｜祝小萤，认真地｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（认真地，只用@音频1）：“有。小萤看见了。”
禁止许非墨入画。

【镜头5·切屏风这头·许非墨听 / 近景】
【85mm｜许非墨独自端茶侧耳，屏风挡住另一侧｜常速硬切｜焦点锁许非墨】
【音效】屏风那头隐约人声。
禁止祝小萤入画。禁止许非墨说话。

【镜头6·徐风清回到席上 / 中近景·屏风这头】
【50mm｜徐风清从屏风后走出，回到客席坐下；许非墨在席上｜常速硬切｜焦点锁徐风清】
【音效】衣料脚步。
禁止祝小萤入画。

【镜头7·风清兄 / 近景·屏风这头客席】
【85mm｜许非墨，低声｜常速硬切｜焦点锁许非墨】
【音效】环境音。
许非墨（低声，只用@音频3）：“风清兄。”
禁止祝小萤入画。

【镜头8·你府里真热闹 / 近景收尾·屏风这头客席】
【85mm｜许非墨，举杯｜常速硬切｜焦点锁许非墨】
【音效】茶碗轻碰。
许非墨（举杯，只用@音频3）：“你府里真热闹。”
禁止祝小萤入画。

[镜头语言]
管家要两只 → 你笑了 → 没有 → 看见了 → 许非墨听 → 风清回席 → 风清兄 → 真热闹。

${STYLE}`

function buildBody(prompt, duration, imageOrder) {
  const imgs = []
  const push = (label, url) => {
    if (!url) return
    imgs.push({ type: 'image', role: 'reference_image', label, url, index: imgs.length + 1 })
  }
  for (const item of imageOrder) push(item.label, item.url)
  return {
    prompt,
    jimeng: true,
    provider: 'jimeng_web',
    model: MODEL,
    resolution: RESOLUTION,
    duration,
    aspect_ratio: ASPECT,
    drama_id: DRAMA_ID,
    episode_id: ep.id,
    episode_number: 26,
    reference_mode: 'multiple',
    reference_image_urls: imgs.map((r) => r.url),
    content_refs: [
      ...imgs,
      { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
      { type: 'audio', role: 'reference_audio', label: '祝小萤的声音', url: vXy.url, index: 1 },
      { type: 'audio', role: 'reference_audio', label: '徐风清的声音', url: vXfq.url, index: 2 },
      { type: 'audio', role: 'reference_audio', label: '许非墨的声音', url: vXfm.url, index: 3 },
    ],
    studio_submit_grace: true,
    submit_grace_sec: 8,
  }
}

const imageOrder = [
  { label: '祝小萤·鹅黄徐家日常·三维短剧', url: xyUrl },
  { label: '徐风清·知府常服·三维短剧', url: xfqUrl },
  { label: '许非墨·三维短剧', url: xfmUrl },
  { label: '徐家前厅·傍晚', url: sc?.url },
]
if (rabbit) imageOrder.push({ label: '草兔子', url: rabbit.url })

const jobs = [
  { oldId: 9200, code: '26-3B', body: buildBody(promptB, 22, imageOrder) },
  { oldId: 9201, code: '26-3C', body: buildBody(promptC, 24, imageOrder) },
]

const results = []
for (const job of jobs) {
  results.push(await submitOne(job))
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
const summary = {
  ok: true,
  note: '屏风两侧重出：许非墨不得与祝小萤同框',
  results: results.map((r) => ({ oldId: r.oldId, code: r.code, id: r.id, status: r.status, provider: r.provider })),
}
fs.writeFileSync(OUT, JSON.stringify(summary, null, 2))
console.log('DONE', JSON.stringify(summary))
