/**
 * 重出 5-2B（原 9006 串词）。30s、一句一镜、先开口的人对 @音频1。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = Number(process.env.CUOJIA_DRAMA_ID || 44)
const MODEL = 'jimeng-video-seedance-2.5'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = Number(process.env.CUOJIA_SHOT_WAIT_MS || 62000)
const OUT = path.join(APP, 'data/tmp/cuojia-ep5-5-2b-retry.json')
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
const CODE = '5-2B2'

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

const heiAbs = path.join(APP, 'data', HEI_PATH)
if (!fs.existsSync(heiAbs)) throw new Error('hei.mp4 missing')
const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=5 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第5集不存在')
console.log('admin', admin.id, 'credits', admin.credits_balance, 'ep', ep.id)

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}
function pickCostume(name) {
  const row = db.prepare(`SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('costume missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickChar(name) {
  const row = db.prepare(`SELECT id, name, image_url, local_path FROM characters WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('character missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickScene(location, time) {
  const row = db.prepare(`SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL AND (? IS NULL OR time=?) LIMIT 1`).get(DRAMA_ID, location, time || null, time || null)
    || db.prepare(`SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, location)
  if (!row || !urlOf(row)) throw new Error('scene missing: ' + location)
  return { ...row, url: urlOf(row) }
}
function pickProp(name) {
  const row = db.prepare(`SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('prop missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const row = db.prepare(`SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='voice' AND name=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('voice missing: ' + name)
  return { ...row, url: urlOf(row) }
}

const ASSETS = {
  boat: pickScene('运河水面·喜船', '白日'),
  xyRed: pickCostume('祝小萤·替嫁红嫁衣'),
  cui: pickChar('崔姑娘'),
  crowd: pickChar('船夫与力夫'),
  bundle: pickProp('碎花包'),
  cuiVoice: pickVoice('崔姑娘的声音'),
  xyVoice: pickVoice('祝小萤的声音'),
}

const LABELS = {
  boat: '运河水面·喜船·白日',
  xyRed: '祝小萤（双丫髻十八岁，本段唯一穿大红金绣嫁衣的人；脸必须是祝小萤，禁止换成崔姑娘）',
  cui: '崔姑娘（另一张脸，更精致世故；本段已把嫁衣给祝小萤，自己只穿红色中衣，无盖头，不是新娘；参考图只取五官，禁止复制参考图里的大红嫁衣和盖头）',
  crowd: '船上力夫看热闹（只作背景，禁止开口说话）',
  bundle: '碎花包袱',
  cuiVoice: '崔姑娘的声音',
  xyVoice: '祝小萤的声音',
}

const CHAR_KEYS = new Set(['xyRed', 'cui', 'crowd'])
const SCENE_KEYS = new Set(['boat'])
const imageKeys = ['boat', 'xyRed', 'cui', 'crowd', 'bundle']
const voiceKeys = ['cuiVoice', 'xyVoice']

for (const [k, v] of Object.entries(ASSETS)) console.log('asset', k, v.name || v.location, v.url)

function imageRefs(keys) {
  return keys.map((key, i) => ({ type: 'image', role: 'reference_image', label: LABELS[key], url: ASSETS[key].url, index: i + 1 }))
}
function audioRefs(keys) {
  return keys.map((key, i) => ({ type: 'audio', role: 'reference_audio', label: LABELS[key], url: ASSETS[key].url, index: i + 1 }))
}

const header = imageKeys.map((key, i) => {
  const extra = SCENE_KEYS.has(key)
    ? '（3D场景锁定，只用空间陈设）'
    : CHAR_KEYS.has(key)
      ? '（只用五官与本段服装；禁止三视图格子）'
      : '（道具只取物件）'
  return `@图片${i + 1}是${LABELS[key]}${extra}。`
}).join('')
  + '@视频1只作计费参考，禁止复制该视频画面。'
  + '@音频1是崔姑娘的声音，崔姑娘每句台词只用音频1。'
  + '@音频2是祝小萤的声音，祝小萤每句台词只用音频2。禁止互换音色，禁止一个人说另一个人的词。'

const prompt = `${header}
[分镜编号]：${CODE}｜送你了·跳船·重出
时长：约 30s｜镜头数：8 个｜画幅：9:16 竖屏｜3D

[场景空间]
喜船舱到船舷，白日红绸金鼓。第一帧崔姑娘已把嫁衣系在祝小萤身上，正在收带子。
祝小萤：双丫髻，大红金绣嫁衣，碎花包袱在身边，脸是祝小萤。
崔姑娘：另一张脸，已脱嫁衣，红色中衣，无盖头，不是新娘。
船上有力夫走动喊喜，但力夫禁止说话。禁止空船。禁止两人穿成同一套红嫁衣。
禁止眼睛发光、禁止瞳孔金光。眼睛是正常人眼。

[对白铁律]
一句一镜。谁的名字写在台词前，谁张嘴，谁用对应音频。禁止「她」。禁止一人说两句连在一起除非本镜只写这一个人。
崔姑娘 = @音频1。祝小萤 = @音频2。

[人物、动作与台词]
【镜头1·送你了 / 近景】
【85mm｜正面拍崔姑娘系带子，只有崔姑娘张嘴｜常速定机｜焦点锁崔姑娘嘴】
【音效】系带抽紧，舱外鼓点。
崔姑娘（只用@音频1，咬着笑）：“不用还了，送你了。”
祝小萤在画面里闭嘴。

【镜头2·不能要 / 近景】
【85mm｜硬切祝小萤，大红嫁衣，只有祝小萤张嘴｜常速定机｜焦点锁祝小萤嘴】
【音效】红绸猎猎。
祝小萤（只用@音频2，急，连声）：“不行不行。你的衣服，小萤不能要。”
崔姑娘在画面里闭嘴。

【镜头3·遇上好人 / 近景】
【85mm｜硬切崔姑娘，中衣，眼圈红，只有崔姑娘张嘴｜常速轻推｜焦点锁崔姑娘嘴】
【音效】鼓点略收，水面拍舷。
崔姑娘（只用@音频1，低声发颤）：“你这样的姑娘，可得遇上个好人。”

【镜头4·记一辈子 / 中近景】
【50mm｜崔姑娘拉起祝小萤的手一拜，只有崔姑娘张嘴｜常速硬切｜焦点锁崔姑娘嘴】
【音效】衣料一响，岸上鞭炮远炸。
崔姑娘（只用@音频1，每个字都沉）：“祝小萤，我记你一辈子。”
祝小萤闭嘴受拜。

【镜头5·心上人在哪 / 近景】
【85mm｜硬切祝小萤，只有祝小萤张嘴｜常速定机｜焦点锁祝小萤嘴】
【音效】船外起哄压低。
祝小萤（只用@音频2，小声关心）：“姐姐，你心上人在哪呀？”

【镜头6·隔壁县 / 近景】
【85mm｜硬切崔姑娘抹泪，只有崔姑娘张嘴｜常速定机｜焦点锁崔姑娘嘴】
【音效】水面拍舷。
崔姑娘（只用@音频1，抹泪）：“在隔壁县。他不知道我在这儿。”

【镜头7·去找他 / 近景】
【85mm｜硬切祝小萤，只有祝小萤张嘴｜常速定机｜焦点锁祝小萤嘴】
【音效】鼓点稳住。
祝小萤（只用@音频2，认真）：“那你去找他。”

【镜头8·这就去·崔姑娘跳船 / 中景】
【35mm｜崔姑娘点头迈腿跳下船钻芦苇；祝小萤留在船舷看着，不跳｜常速硬切｜焦点先锁崔姑娘嘴再锁跳水】
【音效】崔姑娘说完立刻「扑通」+芦苇哗啦，金鼓盖回来。
崔姑娘（只用@音频1，重重点头，已经迈腿）：“这就去。”
禁止祝小萤跳船。禁止祝小萤说「这就去」。禁止崔姑娘穿大红嫁衣跳船。

[镜头语言]
送你了 → 不能要 → 遇上好人 → 记一辈子 → 心上人在哪 → 隔壁县 → 去找他 → 崔姑娘跳船。

[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。台词只出声。
禁止眼睛发光、禁止瞳孔闪金光。

[强制音效]
唢呐金鼓不绝，对白时让到人声后。跳船必须有扑通。背景可有「大喜」起哄，力夫不许说完整台词。

[风格]
三维CG写实古装短剧、竖屏9:16、台词驱动、正反打硬切。
祝小萤和崔姑娘必须是两张不同的脸。本段只有祝小萤穿大红嫁衣。
`

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

async function req(pathname, { method = 'GET', token, body } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: {
      Authorization: token ? 'Bearer ' + token : undefined,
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

const existing = db.prepare(`
  SELECT id, status FROM video_generations
  WHERE drama_id=? AND user_id=? AND (deleted_at IS NULL OR deleted_at='') AND prompt LIKE ?
  ORDER BY id DESC LIMIT 1
`).get(DRAMA_ID, admin.id, `%${CODE}｜%`)
if (existing && ['pending', 'processing', 'queued', 'completed'].includes(String(existing.status || '').toLowerCase())) {
  console.log('already', existing.id, existing.status)
  process.exit(0)
}

async function waitForAdminThrottle() {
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

const imgs = imageRefs(imageKeys)
const body = {
  prompt,
  jimeng: true,
  provider: 'jimeng_web',
  model: MODEL,
  resolution: RESOLUTION,
  duration: 30,
  aspect_ratio: ASPECT,
  drama_id: DRAMA_ID,
  episode_id: ep.id,
  episode_number: 5,
  reference_mode: 'multiple',
  reference_image_urls: imgs.map((r) => r.url),
  content_refs: [
    ...imgs,
    { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
    ...audioRefs(voiceKeys),
  ],
  studio_submit_grace: true,
  submit_grace_sec: 8,
}

let row = null
for (let attempt = 1; attempt <= 8; attempt++) {
  await waitForAdminThrottle()
  try {
    row = await req('/videos', { method: 'POST', token, body })
    break
  } catch (err) {
    const msg = String(err?.message || err)
    const retrySec = Number((msg.match(/请\s*(\d+)\s*秒后再试/) || [])[1] || 0)
    if (!retrySec && !msg.includes('过于频繁')) throw err
    const wait = Math.max((retrySec + 3) * 1000, WAIT_MS)
    console.log('throttle attempt', attempt, msg, 'wait', wait)
    await sleep(wait)
  }
}
if (!row) throw new Error('submit failed')
if (row.provider !== 'jimeng_web') throw new Error('expected jimeng_web, got ' + row.provider)

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify({ ok: true, retry_of: 9006, code: CODE, id: row.id, status: row.status, duration: row.duration, prompt_len: prompt.length, credit_cost: row.credit_cost ?? null }, null, 2))
console.log('submitted', CODE, 'id', row.id, 'status', row.status, 'duration', row.duration, 'prompt_len', prompt.length, 'credits', row.credit_cost || '')
