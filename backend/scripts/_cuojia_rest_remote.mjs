/**
 * 《错嫁有喜》第10–80集。三维短剧立绘 + 通道4/10。第8集不重出。
 * CUOJIA_EP_START=10 CUOJIA_EP_END=80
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
const EP_START = Number(process.env.CUOJIA_EP_START || 10)
const EP_END = Number(process.env.CUOJIA_EP_END || 80)
const SKIP = new Set(String(process.env.CUOJIA_SKIP_EPS || '8').split(',').map((n) => Number(n.trim())).filter(Boolean))
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
const SCRIPT_PATH = process.env.CUOJIA_SCRIPT || path.join(APP, 'backend/scripts/_cuojia_script_v2.txt')
const OUT = process.env.CUOJIA_REST_OUT || path.join(APP, 'data/tmp/cuojia-rest-jobs.json')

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
console.log('admin', JSON.stringify({ id: admin.id, username: admin.username, credits: admin.credits_balance }))
if (!fs.existsSync(path.join(APP, 'data', HEI_PATH))) throw new Error('hei.mp4 missing')
if (!fs.existsSync(SCRIPT_PATH)) throw new Error('script missing ' + SCRIPT_PATH)

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光、禁止眼神特效、禁止荧光眼。眼睛正常人眼，深棕或黑色瞳孔，只有自然高光。

[画风]
红果竖屏三维CG短剧。角色必须是三维渲染模型：皮肤光滑细腻带高光，五官精致立体略美型，有轮廓光，一眼能看出是3D不是真人。
写实人体比例。古装身份、发型、服装跟参考图同一人。
禁止真人实拍，禁止照片级毛孔皮肤，禁止纪录片摄影。
禁止二次元平涂卡通，禁止大眼睛2D动漫，禁止Q版，禁止把人物画成动画片。
配角必须跟主角同一套三维短剧画风，禁止配角变成真人脸。
竖屏9:16、台词驱动、正反打硬切。
禁止横屏，禁止风景空镜，禁止无台词空场景。每个镜头第一帧就要有人在说话，或0.3秒内立刻接上台词。
念白里只说洛子。许非墨和徐风清必须是两张不同的脸。禁止任何人眼睛闪金光。

[强制情绪·不准平]
禁止播音腔，禁止面无表情念词，禁止闭嘴配音。口型对准正在说的那一句。有@音频时音色必须跟着对应@音频。一句一镜，禁止同一镜头里两个人抢着说。

[强制音效·不准静]
每镜必须有环境音效。对白时音效让后，但不能消失。`

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}
function tryCostume(name) {
  const row = db.prepare("SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}
function tryVoice(name) {
  const row = db.prepare("SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='voice' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}
function tryScene(location, time) {
  const t = time || null
  const row = db.prepare('SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL AND (? IS NULL OR time=?) LIMIT 1').get(DRAMA_ID, location, t, t)
    || db.prepare('SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, location)
    || db.prepare("SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND deleted_at IS NULL AND location LIKE ? LIMIT 1").get(DRAMA_ID, '%' + String(location || '').slice(0, 4) + '%')
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}
function tryProp(name) {
  const row = db.prepare('SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, name)
    || db.prepare("SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND deleted_at IS NULL AND name LIKE ? LIMIT 1").get(DRAMA_ID, '%' + name + '%')
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}

const SPEAKER_ALIAS = {
  '祝小萤': 'xy', '小萤': 'xy',
  '九岁的祝小萤': 'xyChild', '九岁祝小萤': 'xyChild',
  '许非墨': 'xfm', '少年许非墨': 'xfmYoung',
  '徐风清': 'xfq',
  '绿梅': 'lvmei', '随从': 'sui',
  '红雪': 'hx', '绿烟': 'ly',
  '徐老夫人': 'nai', '老夫人': 'nai', '祖母': 'nai',
  '厨娘': 'chu', '崔姑娘': 'cui',
  '洒墨': 'sm', '白眉大夫': 'doc', '管家': 'gj',
  '船夫': 'cf', '门房': 'mf', '喜娘': 'xn',
  '媒婆': 'mb', '礼官': 'lg', '族老': 'zl', '围观妇人': 'wg',
}

function xyCostumeName(ep, blob) {
  if (/九岁|那年/.test(blob) && ep <= 12) return '祝小萤·九岁·三维短剧'
  if (ep === 80) return '祝小萤·徐家大婚·三维短剧'
  if (ep >= 77) return '祝小萤·立春月白·三维短剧'
  if (ep >= 57 && /披风|医馆/.test(blob)) return '祝小萤·青灰披风·三维短剧'
  if (ep <= 11) return '祝小萤·许家藕粉旧衣·三维短剧'
  return '祝小萤·鹅黄徐家日常·三维短剧'
}

function costumeForKey(key, ep, blob) {
  const table = {
    xfm: ['许非墨·三维短剧'],
    xfmYoung: ['许非墨·少年·三维短剧'],
    lvmei: ['绿梅·三维短剧'],
    sui: ['随从·三维短剧'],
    xfq: ['徐风清·知府常服·三维短剧'],
    nai: ['徐老夫人·定妆·三维短剧'],
    hx: ['红雪·定妆·三维短剧'],
    ly: ['绿烟·定妆·三维短剧'],
    chu: ['厨娘·定妆·三维短剧'],
    cui: ['崔姑娘·定妆·三维短剧'],
    sm: ['洒墨·定妆·三维短剧'],
    doc: ['白眉大夫·定妆·三维短剧'],
    gj: ['管家·定妆·三维短剧'],
    xy: [xyCostumeName(ep, blob)],
    xyChild: ['祝小萤·九岁·三维短剧'],
  }
  for (const name of (table[key] || [])) {
    const hit = tryCostume(name)
    if (hit) return hit
  }
  return null
}

const VOICE_CANON = {
  xy: '祝小萤', xyChild: '祝小萤',
  xfm: '许非墨', xfmYoung: '许非墨',
  sui: '随从', cui: '崔姑娘',
  cf: '船夫', mf: '门房', xn: '喜娘',
  lvmei: '绿梅', xfq: '徐风清', nai: '徐老夫人',
  hx: '红雪', ly: '绿烟', chu: '厨娘',
  sm: '洒墨', doc: '白眉大夫', gj: '管家',
  mb: '媒婆', lg: '礼官', zl: '族老', wg: '围观妇人',
}

function voiceAssetForKey(key, speakerName) {
  const canon = VOICE_CANON[key] || canonSpeaker(speakerName)
  if (!canon) return null
  return tryVoice(`${canon}的声音`)
}
function canonSpeaker(name) {
  const n = String(name || '').trim()
  if (!n) return ''
  if (n === '小萤' || n.includes('祝小萤')) return '祝小萤'
  if (n.includes('许非墨')) return '许非墨'
  if (n === '老夫人' || n === '祖母') return '徐老夫人'
  return n
}

const LOOK = {
  xfm: '许非墨跟参考图同一人，深黑官常服，冷清。不是徐风清。必须男声。',
  xfmYoung: '少年许非墨跟参考图同一人，小孩，不是徐风清。',
  lvmei: '绿梅跟参考图同一人，青绿丫鬟装。禁止真人脸。不是祝小萤。',
  sui: '随从跟参考图同一人，青灰长随袍。禁止真人脸。',
  xfq: '徐风清跟参考图同一人，深青知府常服，温润。不是许非墨。必须男声。',
  nai: '徐老夫人跟参考图同一人，老年贵妇。禁止真人脸。',
  hx: '红雪跟参考图同一人，豆沙红丫鬟装。不是祝小萤。禁止真人脸。',
  ly: '绿烟跟参考图同一人，豆绿丫鬟。不是绿梅不是祝小萤。禁止真人脸。',
  xy: '祝小萤跟参考图同一人，心智未开。不是红雪不是崔姑娘。',
  xyChild: '九岁祝小萤跟参考图同一人，颈间银锁。',
  chu: '厨娘跟参考图同一人。禁止真人脸。',
  cui: '崔姑娘跟参考图同一人。不是祝小萤。',
  sm: '洒墨跟参考图同一人。禁止真人脸。',
  doc: '白眉大夫跟参考图同一人。禁止真人脸。',
  gj: '管家跟参考图同一人。禁止真人脸。',
}

function parseEpisodes(text) {
  const chunks = text.split(/(?=^第\d+集[ \t])/m)
  const eps = []
  for (const chunk of chunks) {
    const m = chunk.match(/^第(\d+)集[ \t]+(.+)$/m)
    if (!m) continue
    const num = Number(m[1])
    const title = m[2].trim()
    eps.push({ num, title, body: chunk.slice(m[0].length) })
  }
  return eps
}

function parseScenes(body) {
  const parts = body.split(/(?=【场景\s*\d+】)/)
  const scenes = []
  for (const part of parts) {
    const hm = part.match(/^【场景\s*\d+】\s*(.+)$/m)
    if (!hm) continue
    const head = hm[1].replace(/\s+/g, ' ').trim()
    const locM = head.match(/(?:内|外)\.\s*([^·]+)(?:\s*·\s*([^　\s]+))?/)
    const loc = (locM?.[1] || '').replace(/（.*?）/g, '').trim()
    let time = (locM?.[2] || '').replace(/（.*?）/g, '').trim()
    if (/夜/.test(head) && !time) time = '夜'
    if (/白日|日/.test(head) && !time) time = '白日'
    const appear = []
    const am = head.match(/出场[：:]\s*(.+)$/)
    if (am) {
      for (const n of am[1].split(/[、,，]/)) {
        const key = SPEAKER_ALIAS[n.trim()]
        if (key && !appear.includes(key)) appear.push(key)
      }
    }
    scenes.push({ loc, time, appear, text: part, blob: head + '\n' + part })
  }
  return scenes
}

function parseLines(sceneText) {
  const lines = sceneText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  const out = []
  for (const line of lines) {
    if (/^【场景/.test(line) || /^第\d+集/.test(line)) continue
    const hook = line.match(/^钩子[：:]\s*(.+)$/)
    if (hook) { out.push({ kind: 'hook', text: hook[1].replace(/络子/g, '洛子') }); continue }
    const act = line.match(/^△\s*(.+)$/)
    if (act) { out.push({ kind: 'action', text: act[1].replace(/络子/g, '洛子') }); continue }
    const dlg = line.match(/^(.+?)(?:（([^）]+)）)?[：:]\s*[“"'](.+?)[”"']\s*$/)
    if (dlg) {
      const speaker = dlg[1].trim()
      const key = SPEAKER_ALIAS[speaker] || speaker
      const lineText = dlg[3].replace(/络子/g, '洛子')
      out.push({ kind: 'dlg', speaker, key, paren: dlg[2] || '', text: lineText })
      continue
    }
  }
  return out
}

function shotDuration(dlgs, actions) {
  const chars = dlgs.reduce((n, d) => n + String(d.text || '').length, 0)
  const hasHook = actions.some((a) => a.kind === 'hook')
  // 对白约 4–5 字/秒，加切镜和动作；S2.5 最长 30 秒
  let sec = Math.ceil(chars / 4.6) + dlgs.length * 0.8 + Math.min(6, actions.length) * 0.6
  if (hasHook) sec += 2
  return Math.max(8, Math.min(30, Math.round(sec)))
}

function chunkShots(ep, scene, sceneIdx, maxDlg = 7) {
  const items = parseLines(scene.text)
  const shots = []
  let buf = []
  const flush = () => {
    const dlgs = buf.filter((x) => x.kind === 'dlg')
    if (!dlgs.length) { buf = []; return }
    const actions = buf.filter((x) => x.kind === 'action' || x.kind === 'hook')
    const letter = String.fromCharCode(65 + shots.length)
    const code = `${ep.num}-${sceneIdx}${letter}`
    const first = dlgs[0]
    const keys = []
    for (const k of [...scene.appear, ...dlgs.map((d) => d.key)]) {
      if (k && !keys.includes(k)) keys.push(k)
    }
    const duration = shotDuration(dlgs, actions)
    shots.push({ code, keys, firstKey: first.key, dlgs, actions, duration, loc: scene.loc, time: scene.time, blob: scene.blob, title: first.text.slice(0, 12) })
    buf = []
  }
  for (const it of items) {
    buf.push(it)
    const dlgs = buf.filter((x) => x.kind === 'dlg')
    const actions = buf.filter((x) => x.kind === 'action' || x.kind === 'hook')
    const est = shotDuration(dlgs, actions)
    if (dlgs.length >= maxDlg || (dlgs.length >= 4 && est >= 28)) flush()
  }
  flush()
  return shots
}

function buildPrompt(ep, shot) {
  const looks = shot.keys.map((k) => LOOK[k]).filter(Boolean).join('')
  const lens = []
  shot.dlgs.forEach((d, i) => {
    const acts = i === 0 ? shot.actions.map((a) => a.text).join('；') : ''
    const n = i + 1
    const last = i === shot.dlgs.length - 1
    lens.push(`【镜头${n}·${d.text.slice(0, 8)} / ${last ? '近景收尾' : '近景'}】
【85mm｜${d.speaker}${d.paren ? '，' + d.paren : ''}｜常速硬切｜焦点锁${d.speaker}】
【音效】${acts || '环境音。'}
${d.speaker}${d.paren ? '（' + d.paren + '）' : ''}：“${d.text}”`)
  })
  const firstMust = `第一句必须${shot.dlgs[0].speaker}先开口。第一帧就要有人在说话，把动作压进这句里，不要空镜。`
  return `[分镜编号]：${shot.code}｜${shot.title}
时长：约 ${shot.duration}s｜镜头数：${shot.dlgs.length} 个｜画幅：9:16 竖屏｜3D

[场景空间]
${shot.time || ''}，${shot.loc || ''}。${firstMust}${looks}

[人物、动作与台词]
${lens.join('\n\n')}

[镜头语言]
${shot.dlgs.map((d) => d.text.slice(0, 10)).join(' → ')}。

${STYLE}`
}

function headerOf(imageLabels, voiceLabels) {
  const imgs = imageLabels.map((lab, i) => {
    const extra = lab.kind === 'scene'
      ? '（场景锁定，只用空间陈设，不要把设定图画幅带进成片）'
      : lab.kind === 'prop'
        ? '（道具参考，白底图只取物件本身）'
        : '（人物身份锁定：同一人同一套古装。成片必须跟这张三维短剧立绘同一套画风：光滑CG皮肤、精致立体五官、轮廓光；禁止真人实拍，禁止二次元卡通；不要把白底带进成片）'
    return `@图片${i + 1}是${lab.label}${extra}。`
  }).join('')
  const auds = voiceLabels.map((lab, i) => `@音频${i + 1}是${lab}。`).join('')
  return `${imgs}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。${auds}`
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function req(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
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
  id: admin.id, username: admin.username,
  displayName: admin.display_name || admin.username, role: 'admin',
})

const LIVE_STATUSES = new Set(['pending', 'processing', 'queued', 'completed'])
const REUSABLE_STATUSES = new Set(['failed', 'cancelled', 'expired'])

function shotCodeLike(code) {
  return `%[分镜编号]：${code}｜%`
}

function existingShotRow(code) {
  const live = db.prepare(`
    SELECT v.id, v.status, v.provider, v.model, v.resolution, v.aspect_ratio, v.duration, v.config_id
    FROM video_generations v
    WHERE v.drama_id=? AND v.user_id=?
      AND (v.deleted_at IS NULL OR v.deleted_at='')
      AND lower(v.status) IN ('pending','processing','queued','completed')
      AND v.prompt LIKE ?
    ORDER BY v.id ASC LIMIT 1
  `).get(DRAMA_ID, admin.id, shotCodeLike(code))
  if (live) return live
  return db.prepare(`
    SELECT v.id, v.status, v.provider, v.model, v.resolution, v.aspect_ratio, v.duration, v.config_id
    FROM video_generations v
    WHERE v.drama_id=? AND v.user_id=?
      AND (v.deleted_at IS NULL OR v.deleted_at='')
      AND lower(v.status) IN ('failed','cancelled','expired')
      AND v.prompt LIKE ?
    ORDER BY v.id ASC LIMIT 1
  `).get(DRAMA_ID, admin.id, shotCodeLike(code))
}

function parseOutfits(raw) {
  if (!raw) return []
  try {
    const j = typeof raw === 'string' ? JSON.parse(raw) : raw
    return Array.isArray(j) ? j : []
  } catch { return [] }
}

function sparkAssetMap() {
  const map = new Map()
  const chars = db.prepare("SELECT id, name, reference_images FROM characters WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='')").all(DRAMA_ID)
  const remember = (url, assetId, status) => {
    const id = String(assetId || '').trim()
    const st = String(status || '').toLowerCase()
    if (!id || (st && st !== 'active')) return
    const raw = String(url || '').trim().replace(/^\/+/, '')
    if (!raw) return
    const uri = raw.startsWith('asset://') ? raw : `asset://${id}`
    map.set(raw, uri)
    map.set(raw.split('/').pop(), uri)
  }
  for (const ch of chars) {
    for (const outfit of parseOutfits(ch.reference_images)) {
      remember(outfit.url || outfit.spark_hub_certified_url, outfit.spark_hub_asset_id, outfit.spark_hub_asset_status)
      for (const cand of outfit.candidates || []) {
        remember(cand.url, cand.spark_hub_asset_id, cand.spark_hub_asset_status)
      }
    }
  }
  return map
}

let SPARK_ASSETS = sparkAssetMap()
function rewriteSparkUrl(url) {
  const raw = String(url || '').trim()
  if (!raw || raw.startsWith('asset://')) return raw
  return SPARK_ASSETS.get(raw) || SPARK_ASSETS.get(raw.split('/').pop()) || raw
}

async function recertMissing3d() {
  const chars = db.prepare("SELECT id, name, reference_images FROM characters WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='')").all(DRAMA_ID)
  for (const ch of chars) {
    for (const outfit of parseOutfits(ch.reference_images)) {
      const label = String(outfit.label || outfit.outfit_id || '')
      if (!label.includes('三维')) continue
      const cand = (outfit.candidates || []).find((c) => c?.id) || (outfit.candidates || [])[0]
      const status = String(cand?.spark_hub_asset_status || outfit.spark_hub_asset_status || '').toLowerCase()
      const assetId = cand?.spark_hub_asset_id || outfit.spark_hub_asset_id
      if (assetId && (!status || status === 'active')) continue
      console.log('recert', ch.name, outfit.outfit_id, cand?.id || '')
      try {
        const synced = await req(`/portraits/characters/${ch.id}/sync-asset`, {
          method: 'POST',
          body: {
            provider: 'spark_hub',
            outfit_id: outfit.outfit_id,
            candidate_id: cand?.id,
            force: false,
          },
        })
        console.log('  cert', synced.spark_hub_asset_status || synced.status, synced.spark_hub_asset_id || synced.asset_id)
      } catch (err) {
        console.log('  cert fail', err.message)
      }
    }
  }
  SPARK_ASSETS = sparkAssetMap()
  console.log('spark-assets', SPARK_ASSETS.size)
}

function softDeleteDuplicateFailed(code, keepId) {
  const rows = db.prepare(`
    SELECT id FROM video_generations
    WHERE drama_id=? AND user_id=?
      AND (deleted_at IS NULL OR deleted_at='')
      AND lower(status) IN ('failed','cancelled','expired')
      AND prompt LIKE ?
      AND id!=?
  `).all(DRAMA_ID, admin.id, shotCodeLike(code), keepId)
  if (!rows.length) return
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
  const upd = db.prepare('UPDATE video_generations SET deleted_at=?, updated_at=? WHERE id=?')
  for (const row of rows) {
    upd.run(now, now, row.id)
    console.log('soft-delete duplicate', code, row.id, 'keep', keepId)
  }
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
  if (!Number.isFinite(t)) { await sleep(WAIT_MS); return }
  const wait = t + WAIT_MS - Date.now() + 2000
  if (wait > 0) {
    console.log('wait', Math.ceil(wait / 1000), 's after', last.id)
    await sleep(wait)
  }
}

function loadState() {
  try {
    if (!fs.existsSync(OUT)) return { submitted: [] }
    return JSON.parse(fs.readFileSync(OUT, 'utf8'))
  } catch { return { submitted: [] } }
}
function saveState(state) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify(state, null, 2))
}

function gatherShotRefs(epNum, shot) {
  const imageLabels = []
  const imageUrls = []
  const pushImg = (kind, label, row) => {
    if (!row?.url) return
    const url = rewriteSparkUrl(row.url)
    if (imageUrls.includes(url)) return
    imageUrls.push(url)
    imageLabels.push({ kind, label, url })
  }
  for (const key of shot.keys) {
    const row = costumeForKey(key, epNum, shot.blob)
    if (row) pushImg('char', row.name, row)
    else console.log('  no 3d costume', key, 'shot', shot.code)
  }
  const sc = tryScene(shot.loc, shot.time)
  if (sc) pushImg('scene', `${sc.location}·${sc.time || ''}`, sc)
  const blob = shot.dlgs.map((d) => d.text).join('') + shot.actions.map((a) => a.text).join('')
  if (/银锁/.test(blob)) pushImg('prop', '小银锁', tryProp('小银锁'))
  if (/洛子|络子/.test(blob)) pushImg('prop', '同心络', tryProp('同心络'))
  if (/碗筷|筷子/.test(blob)) pushImg('prop', '茶碗', tryProp('茶碗'))

  const voiceLabels = []
  const voiceUrls = []
  const ordered = []
  ordered.push({ key: shot.firstKey, speaker: shot.dlgs[0]?.speaker })
  for (const d of shot.dlgs) {
    if (d.key && d.key !== shot.firstKey && !ordered.some((x) => x.key === d.key)) {
      ordered.push({ key: d.key, speaker: d.speaker })
    }
  }
  const firstRow = voiceAssetForKey(shot.firstKey, shot.dlgs[0]?.speaker)
  if (!firstRow) {
    console.log('  missing first-speaker voice', shot.code, shot.dlgs[0]?.speaker || shot.firstKey)
  }
  for (const item of ordered) {
    const row = voiceAssetForKey(item.key, item.speaker)
    if (!row) continue
    if (voiceUrls.includes(row.url)) continue
    if (!voiceLabels.length && item.key !== shot.firstKey && !firstRow) continue
    voiceUrls.push(row.url)
    voiceLabels.push(row.name)
  }
  if (firstRow && (voiceLabels[0] !== firstRow.name)) {
    // 强制 @音频1 = 第一说话人
    const idx = voiceLabels.indexOf(firstRow.name)
    if (idx > 0) {
      voiceLabels.unshift(voiceLabels.splice(idx, 1)[0])
      voiceUrls.unshift(voiceUrls.splice(idx, 1)[0])
    }
  }

  const content_refs = [
    ...imageLabels.map((lab, i) => ({ type: 'image', role: 'reference_image', label: lab.label, url: lab.url, index: i + 1 })),
    { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
    ...voiceLabels.map((lab, i) => ({ type: 'audio', role: 'reference_audio', label: lab, url: voiceUrls[i], index: i + 1 })),
  ]
  return { imageLabels, imageUrls, voiceLabels, voiceUrls, content_refs }
}

const scriptText = fs.readFileSync(SCRIPT_PATH, 'utf8')
const episodes = parseEpisodes(scriptText)
const state = loadState()
state.submitted = Array.isArray(state.submitted) ? state.submitted : []
const doneCodes = new Set()
for (const s of state.submitted) {
  const row = existingShotRow(s.code)
  const st = String(row?.status || s.status || '').toLowerCase()
  if (LIVE_STATUSES.has(st)) doneCodes.add(s.code)
}
const livePromptRows = db.prepare(`
  SELECT prompt FROM video_generations
  WHERE drama_id=? AND user_id=?
    AND (deleted_at IS NULL OR deleted_at='')
    AND lower(status) IN ('pending','processing','queued','completed')
    AND prompt LIKE '%[分镜编号]：%'
`).all(DRAMA_ID, admin.id)
for (const r of livePromptRows) {
  const m = String(r.prompt || '').match(/\[分镜编号\]：(\d+-\d+[A-Z])｜/)
  if (m) doneCodes.add(m[1])
}
const failedKeep = db.prepare(`
  SELECT id, prompt FROM video_generations
  WHERE drama_id=? AND user_id=?
    AND (deleted_at IS NULL OR deleted_at='')
    AND lower(status) IN ('failed','cancelled','expired')
    AND prompt LIKE '%[分镜编号]：%'
    AND id>=9066
  ORDER BY id ASC
`).all(DRAMA_ID, admin.id)
const failedByCode = new Map()
for (const r of failedKeep) {
  const m = String(r.prompt || '').match(/\[分镜编号\]：(\d+-\d+[A-Z])｜/)
  if (!m || doneCodes.has(m[1])) continue
  if (!failedByCode.has(m[1])) failedByCode.set(m[1], r.id)
}
console.log('reuse-failed', [...failedByCode.entries()].map(([code, id]) => `${code}#${id}`).join(' ') || 'none')
const initialLiveCodes = new Set(doneCodes)
const frontierEp = Math.max(0, ...[...doneCodes].map((c) => Number(String(c).split('-')[0]) || 0))
console.log('frontier ep', frontierEp)
await recertMissing3d()

function findShotByCode(code) {
  const parsed = String(code).match(/^(\d+)-(\d+)([A-Z])$/)
  if (!parsed) return null
  const epNum = Number(parsed[1])
  const sceneIdx = Number(parsed[2])
  const epInfo = episodes.find((e) => e.num === epNum)
  if (!epInfo) return null
  const scenes = parseScenes(epInfo.body)
  const sc = scenes[sceneIdx - 1]
  if (!sc) return null
  for (const maxDlg of [4, 7]) {
    const hit = chunkShots(epInfo, sc, sceneIdx, maxDlg).find((s) => s.code === code)
    if (hit) return { epInfo, shot: hit }
  }
  return null
}

async function submitShot(epInfo, epRow, shot, reuseId) {
  if (reuseId) softDeleteDuplicateFailed(shot.code, reuseId)
  const refs = gatherShotRefs(epInfo.num, shot)
  const prompt = `${headerOf(refs.imageLabels, refs.voiceLabels)}\n${buildPrompt(epInfo, shot)}`
  const body = {
    prompt,
    jimeng: true,
    provider: 'jimeng_web',
    model: MODEL,
    resolution: RESOLUTION,
    duration: shot.duration,
    aspect_ratio: ASPECT,
    drama_id: DRAMA_ID,
    episode_id: epRow.id,
    episode_number: epInfo.num,
    reference_mode: 'multiple',
    reference_image_urls: refs.imageUrls,
    content_refs: refs.content_refs,
    studio_submit_grace: true,
    submit_grace_sec: 8,
  }
  if (reuseId) body.reuse_generation_id = reuseId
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
  if (!row) throw new Error(shot.code + ' submit failed')
  if (reuseId && Number(row.id) !== reuseId) {
    throw new Error(shot.code + ' expected reuse id ' + reuseId + ' got ' + row.id)
  }
  const p = String(row.provider || '')
  if (p !== 'jimeng_web' && p !== 'spark_hub') throw new Error(shot.code + ' bad provider ' + p)
  if (p === 'spark_hub') console.log('channel-failover', shot.code, 'spark_hub')
  state.submitted.push({
    code: shot.code, title: shot.title, id: row.id, status: row.status,
    provider: row.provider, ep: epInfo.num, prompt_len: prompt.length,
    reused_failed_id: reuseId || undefined,
  })
  doneCodes.add(shot.code)
  saveState(state)
  console.log(
    reuseId ? 'reused' : 'submitted',
    shot.code, 'id', row.id, 'ep', epInfo.num, row.provider, 'd', shot.duration,
  )
  return row
}

for (const [code, reuseId] of failedByCode) {
  const found = findShotByCode(code)
  if (!found) {
    console.log('cannot rebuild failed', code, reuseId)
    continue
  }
  const epRow = ensureEpisode(found.epInfo.num, found.epInfo.title, found.epInfo.body)
  console.log('retry-inplace', code, reuseId)
  await submitShot(found.epInfo, epRow, found.shot, reuseId)
}

const continueFrom = Math.max(EP_START, frontierEp || EP_START)
console.log('continue from', continueFrom, 'to', EP_END)

for (const epInfo of episodes) {
  if (epInfo.num < continueFrom || epInfo.num > EP_END) continue
  if (SKIP.has(epInfo.num)) { console.log('skip frozen ep', epInfo.num); continue }
  const epRow = ensureEpisode(epInfo.num, epInfo.title, epInfo.body)
  const scenes = parseScenes(epInfo.body)
  console.log('episode', epInfo.num, epInfo.title, 'scenes', scenes.length, 'id', epRow.id)
  let shotList = []
  scenes.forEach((sc, i) => {
    const letters = [...initialLiveCodes].filter((c) => {
      const m = String(c).match(/^(\d+)-(\d+)[A-Z]$/)
      return m && Number(m[1]) === epInfo.num && Number(m[2]) === i + 1
    })
    const maxDlg = letters.length >= 3 ? 4 : 7
    shotList = shotList.concat(chunkShots(epInfo, sc, i + 1, maxDlg))
  })
  console.log('  shots', shotList.map((s) => s.code).join(' '))
  for (const shot of shotList) {
    if (doneCodes.has(shot.code)) {
      console.log('skip', shot.code)
      continue
    }
    const existing = existingShotRow(shot.code)
    if (existing && LIVE_STATUSES.has(String(existing.status || '').toLowerCase())) {
      state.submitted.push({ code: shot.code, id: existing.id, status: existing.status, provider: existing.provider, reused: true, ep: epInfo.num })
      doneCodes.add(shot.code)
      saveState(state)
      console.log('skip existing', shot.code, existing.id, existing.status)
      continue
    }
    const reuseId = existing && REUSABLE_STATUSES.has(String(existing.status || '').toLowerCase())
      ? Number(existing.id)
      : 0
    await submitShot(epInfo, epRow, shot, reuseId)
  }
}

console.log('DONE rest', state.submitted.length)
saveState({ ok: true, ...state })
