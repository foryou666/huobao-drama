/**
 * 《错嫁有喜》补时长 ep85：两镜各 15s（Seedance 2.0 上限），共约 30s。
 * 85-1A 文书打断→旧案结清；85-1B 摸耳验谎→不堵门了。
 * 接 10010/10011。10285 为误提 30s 被钳成 15s 的挤镜，本脚本 FORCE 新条。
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
const DURATION = 15
const WAIT_MS = 62000
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
const LUOZI = 'static/props/490a89fa-1484-4fb4-81c2-740b722831b5.jpg'
const OUT = path.join(APP, 'data/tmp/cuojia-ep85.json')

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
禁止空镜。禁止对白机械复读。禁止复读「认门」「手心热」「数一辈子」。

[强制一致]
祝小萤脸服装锁参考图立春月白。徐风清锁知府常服，不是许非墨。管家锁青灰长袍总管，不是许家族叔。
门框洛子必须跟同心络道具同一编法外形。有@音频则跟音色。一句一镜。语速偏快。

[强制音效]
每镜必须有环境音效。`

const xy = pickCostume('祝小萤·立春月白·三维短剧')
const xfq = pickCostume('徐风清·知府常服·三维短剧')
const gj = pickCostume('管家·定妆·三维短剧')
const sc = pickScene('徐府东院', '白日') || pickScene('徐府廊下', '白日')
const vXy = pickVoice('祝小萤的声音')
const vXfq = pickVoice('徐风清的声音')
const vGj = pickVoice('管家的声音')
const xyUrl = sparkRewrite(xy.url)
const xfqUrl = sparkRewrite(xfq.url)
const gjUrl = sparkRewrite(gj.url)
if (!xyUrl.startsWith('asset://') || !xfqUrl.startsWith('asset://') || !gjUrl.startsWith('asset://')) {
  throw new Error(`asset not certified xy=${xyUrl} xfq=${xfqUrl} gj=${gjUrl}`)
}
if (!fs.existsSync(path.join(APP, 'data', LUOZI))) throw new Error('luozi missing')

const ep = ensureEpisode(85, '不堵门了', '傍晚东院，文书打断；旧案结清；摸耳验谎；洛子看家。拆两镜各15s。')
console.log('ep', ep.id, 'credits', admin.credits_balance)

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

const baseImgs = [
  { type: 'image', role: 'reference_image', label: '祝小萤·立春月白·三维短剧', url: xyUrl, index: 1 },
  { type: 'image', role: 'reference_image', label: '徐风清·知府常服·三维短剧', url: xfqUrl, index: 2 },
  { type: 'image', role: 'reference_image', label: '管家·定妆·三维短剧', url: gjUrl, index: 3 },
]
if (sc) baseImgs.push({ type: 'image', role: 'reference_image', label: `${sc.location}·${sc.time || '白日'}`, url: sc.url, index: 4 })
baseImgs.push({ type: 'image', role: 'reference_image', label: '同心络', url: LUOZI, index: sc ? 5 : 4 })

const baseAudios = []
if (vXy) baseAudios.push({ type: 'audio', role: 'reference_audio', label: '祝小萤的声音', url: vXy.url, index: 1 })
if (vXfq) baseAudios.push({ type: 'audio', role: 'reference_audio', label: '徐风清的声音', url: vXfq.url, index: 2 })
if (vGj) baseAudios.push({ type: 'audio', role: 'reference_audio', label: '管家的声音', url: vGj.url, index: 3 })
if (baseAudios.length > 3) baseAudios.length = 3

const scRef = sc ? '@图片4是徐府东院场景（只用空间陈设，傍晚光）。' : ''
const luoziIdx = sc ? 5 : 4

const SHOTS = [
  {
    code: '85-1A',
    title: '文书打断',
    first: '管家',
    promptBody: `[场景空间]
傍晚，徐府东院门框。门上已挂着@图片${luoziIdx}那只整只洛子。第一句必须管家先开口。禁止空镜。禁止对白复读。公文纸可入画，纸上不许出现可读文字。

[人物、动作与台词]
【镜头1·文书到了 / 近景】
【85mm｜管家急步入画抱拳｜常速硬切｜焦点锁管家】
【音效】脚步急、木廊响。
管家（急，只用@音频3）：“大人。衙门文书到了，请您连夜回堂问案。”

【镜头2·又要走 / 近景】
【85mm｜祝小萤猛回头｜常速硬切｜焦点锁祝小萤】
祝小萤（急，只用@音频1）：“连夜？又要丢小萤一夜？”

【镜头3·搬箱子 / 近景】
【85mm｜祝小萤抬脚要去搬箱子｜常速硬切｜焦点锁裙摆与手】
祝小萤（认真地，只用@音频1）：“那小萤搬箱子堵门。”

【镜头4·拦一下 / 近景】
【85mm｜徐风清伸手拦住她｜常速硬切｜焦点锁交握的手】
徐风清（低声，只用@音频2）：“先别堵。你摸这页末尾。”

【镜头5·旧案结清 / 近景收尾】
【85mm｜徐风清把折好公文递到她掌心｜常速硬切｜焦点锁纸与脸】
徐风清（顿，只用@音频2）：“许氏旧案结了。洛子已还，人不必再追。”
徐风清（补一句，只用@音频2）：“许非墨销籍离境。这场债，清了。”

[镜头语言]
文书到 → 又要走 → 搬箱子 → 拦一下 → 旧案结清。`,
  },
  {
    code: '85-1B',
    title: '不堵门了',
    first: '祝小萤',
    promptBody: `[场景空间]
傍晚，徐府东院门框。接上文书告知旧案已结。门上挂着@图片${luoziIdx}那只整只洛子。第一句必须祝小萤先开口。禁止空镜。禁止对白复读。

[人物、动作与台词]
【镜头1·摸耳朵 / 近景】
【85mm｜祝小萤踮脚摸徐风清耳根｜常速硬切｜焦点锁耳与指尖】
【音效】极轻呼吸、廊下风。
祝小萤（认真地，只用@音频1）：“耳朵不红。这次没瞒小萤。”

【镜头2·不堵门了 / 近景】
【85mm｜祝小萤松手抬头｜常速硬切｜焦点锁祝小萤】
祝小萤（小声，只用@音频1）：“那小萤不堵门了。你去问案。”

【镜头3·洛子看家 / 近景】
【85mm｜祝小萤抬下巴指门上洛子｜常速硬切｜焦点锁洛子与脸】
祝小萤（认真地，只用@音频1）：“洛子替小萤看家。”

【镜头4·审完就回 / 近景】
【85mm｜徐风清应一声侧身｜常速硬切｜焦点锁徐风清】
徐风清（低声，只用@音频2）：“好。审完就回，粥留着。”

【镜头5·出门点灯 / 近景收尾】
【85mm｜徐风清出门，洛子门框停稳；管家侧后｜常速硬切｜焦点先锁出门再锁洛子】
【音效】门枢轻响、线结碰木。
管家（侧后跟一步，只用@音频3）：“夫人，灯我给您点上。”

[镜头语言]
摸耳朵 → 不堵门了 → 洛子看家 → 审完就回 → 出门点灯。`,
  },
]

const results = []
for (const shot of SHOTS) {
  const prompt = `@图片1是祝小萤（十八岁，立春月白交领长裙；脸服装必须跟@图片1同一人）。@图片2是徐风清（深青织金知府常服，温润；不是许非墨；脸必须跟@图片2同一人）。@图片3是管家（青灰长袍总管，中年男；不是许家族叔；脸必须跟@图片3同一人）。${scRef}@图片${luoziIdx}是同心络道具（手工丝线同心结洛子；门框上挂的必须是这只外形，禁止换成香囊绣球）。@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。@音频1是祝小萤的声音，祝小萤每句只用@音频1。@音频2是徐风清的声音，徐风清每句只用@音频2。@音频3是管家的声音，管家每句只用@音频3。
[分镜编号]：${shot.code}｜${shot.title}
时长：约 ${DURATION}s｜镜头数：5 个｜画幅：9:16 竖屏｜3D｜Seedance2.0

${shot.promptBody}

${STYLE}`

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
    episode_number: 85,
    reference_mode: 'multiple',
    reference_image_urls: baseImgs.map((r) => r.url),
    content_refs: [
      ...baseImgs,
      { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
      ...baseAudios,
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
      console.log('throttle', shot.code, attempt, msg, 'wait', wait)
      await sleep(wait)
    }
  }
  if (!row) throw new Error('submit failed ' + shot.code)
  const one = { ok: true, code: shot.code, id: row.id, status: row.status, duration: DURATION, model: MODEL }
  results.push(one)
  console.log('SUBMITTED', JSON.stringify(one))
}

const result = { ok: true, supersedes: 10285, duration_each: DURATION, model: MODEL, results }
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify(result, null, 2))
console.log('DONE', JSON.stringify(result))
