/**
 * Shared helpers for 《请别叫醒我》 Seedance batch (NO hei by default, fast rhythm).
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

export const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
export const API = process.env.KONGCHENG_API || 'http://127.0.0.1:5679/api/v1'
export const MODEL = 'doubao_seedance_2'
export const RESOLUTION = '480p'
export const ASPECT = '9:16'
export const WAIT_MS = Number(process.env.KONGCHENG_SHOT_WAIT_MS || 62000)
export const DRAMA_ID = 45
export const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
/** 默认不挂 hei；KONGCHENG_NO_HEI=0 才挂 */
export const NO_HEI = !['0', 'false', 'no'].includes(String(process.env.KONGCHENG_NO_HEI ?? '1').toLowerCase())

export const EPISODE_IDS = Object.fromEntries(
  Array.from({ length: 62 }, (_, i) => [i + 1, 776 + i]),
) // ep1=777 … ep62=838

export function loadEnvFiles() {
  for (const p of [path.join(APP, 'backend/.env'), path.join(APP, 'deploy/.env')]) {
    if (!fs.existsSync(p)) continue
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
      if (!m) continue
      const k = m[1]
      let v = m[2].replace(/^["']|["']$/g, '').trim()
      if (!(k in process.env) || !String(process.env[k] || '').trim()) process.env[k] = v
    }
  }
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

export async function req(pathname, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API}${pathname}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let json
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    throw new Error(`非JSON ${res.status}: ${text.slice(0, 200)}`)
  }
  if (!res.ok || (json.code && json.code >= 400)) throw new Error(json.message || `${res.status} ${pathname}`)
  return json.data ?? json
}

export function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/') || raw.startsWith('asset://')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}

/** 剧本角色名 → 库内角色名 */
export const CHAR_ALIAS = {
  邻座大姐: '王翠兰',
  多话男乘客: '过道吃瓜乘客',
  乘客: '过道吃瓜乘客',
  年轻人: '过道吃瓜乘客',
  戴耳机的年轻人: '过道吃瓜乘客',
  先生: '过道吃瓜乘客',
  乘务员: '乘务同事',
  同事: '乘务同事',
  老板: '张总',
  工作人员: '客户前台',
  李经理: '李广发',
}

/** 剧本场景 → {location,time} */
export const SCENE_ALIAS = {
  客机客舱: { location: '客机客舱', time: '日' },
  客机客舱过道: { location: '客机客舱过道', time: '日' },
  机舱工作间: { location: '客机客舱过道', time: '日' },
  机舱洗手间: { location: '客机洗手间', time: '日' },
  客机洗手间: { location: '客机洗手间', time: '日' },
  机场行李提取大厅: { location: '机场到达厅行李提取区', time: '日' },
  机场到达厅行李提取区: { location: '机场到达厅行李提取区', time: '日' },
  机场到达大厅: { location: '机场到达大厅', time: '日' },
  机场到达大厅外: { location: '机场到达大厅', time: '日' },
  '机场到达大厅 外': { location: '机场到达大厅', time: '日' },
  机场到达厅: { location: '机场到达厅', time: '日' },
  机场问询处: { location: '机场到达大厅', time: '日' },
  机场咖啡馆: { location: '机场到达大厅', time: '日' },
  机场停车场: { location: '机场到达大厅', time: '日' },
  机场地勤柜台: { location: '机场到达大厅', time: '日' },
  出租车: { location: '网约车后排', time: '日' },
  网约车后排: { location: '网约车后排', time: '日' },
  'H 城客户公司 会议室': { location: '客户会议室', time: '日' },
  'H 城客户公司 走廊': { location: '客户会议室', time: '日' },
  五星级酒店房间: { location: '酒店房间', time: '日' },
  '五星级酒店房间 门口': { location: '酒店房间', time: '日' },
  苏然卧室: { location: '苏然卧室', time: '日' },
  '明昇咨询 老板办公室': { location: '客户会议室', time: '日' },
  '明昇咨询 走廊': { location: '客户会议室', time: '日' },
  '明昇咨询 会议室': { location: '客户会议室', time: '日' },
  'H 航总部 · 服务质量管理部': { location: '客户会议室', time: '日' },
  'H 航总部 · 董事会会议室': { location: '客户会议室', time: '日' },
  'H 航总部 · 走廊': { location: '客户会议室', time: '日' },
  'H 航 H 城分公司 · 走廊': { location: '客户会议室', time: '日' },
  'H 航 H 城分公司 · 会议室': { location: '客户会议室', time: '日' },
  'H 航 H 城分公司 · 通报会': { location: '客户会议室', time: '日' },
  'H 航培训基地 · 教室': { location: '客户会议室', time: '日' },
  'H 航培训基地 · 走廊': { location: '客户会议室', time: '日' },
}

export const CABIN_LOCK = `[机舱几何·全剧锁定]
窄体单通道；左 A-B-C | 过道 | 右 D-E-F；第14排。
苏然坐死 14A 面向机头。王翠兰坐 14C。林姐坐右侧过道附近可抱婴儿。
周岚/周晓：过道站立服务，禁止与乘客对坐。全体面向机头。禁止空舱。不越轴：拍苏然左窗右过道。`

export const FAST_STYLE = `[视觉特效/UI]无字幕无花字无水印无台词条。手机/问卷屏禁止可读乱码。台词只出声。
[风格]竖屏9:16、短剧数字人质感、台词驱动正反打硬切。禁止真人实拍。
[节奏·强制]语速偏快、口齿利落、一句一刀；正反打间隔短；禁止拖腔留白；动作镜≤0.3秒；禁止空镜拖时长。谁说话切谁；口型对准台词。有@音频则跟音色。`

export function openDb() {
  return new Database(path.join(APP, 'data/huobao_drama.db'))
}

export function pickAdmin(db) {
  return (
    db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get() ||
    db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
  )
}

export function makeAssetPickers(db) {
  function pickChar(name) {
    const row = db
      .prepare(`SELECT id, name, image_url, local_path FROM characters WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`)
      .get(DRAMA_ID, name)
    if (!row || !urlOf(row)) throw new Error('missing char ' + name)
    return { ...row, url: urlOf(row) }
  }
  function pickScene(location, time = '日') {
    const row = db
      .prepare(`SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND time=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`)
      .get(DRAMA_ID, location, time)
    if (!row || !urlOf(row)) throw new Error('missing scene ' + location + '/' + time)
    return { ...row, url: urlOf(row) }
  }
  function pickProp(name) {
    const row = db
      .prepare(`SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`)
      .get(DRAMA_ID, name)
    if (!row || !urlOf(row)) throw new Error('missing prop ' + name)
    return { ...row, url: urlOf(row) }
  }
  function pickVoice(name) {
    const char = db
      .prepare(`SELECT voice_sample_url FROM characters WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`)
      .get(DRAMA_ID, name)
    let url = String(char?.voice_sample_url || '').trim()
    if (!url) {
      const asset = db
        .prepare(`SELECT local_path, url FROM assets WHERE drama_id=? AND type='voice' AND name=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1`)
        .get(DRAMA_ID, `${name}的声音`)
      url = String(asset?.local_path || asset?.url || '').trim()
    }
    if (!url) return null
    return {
      name,
      url: url.replace(/^\/+/, '').startsWith('static/')
        ? url.replace(/^\/+/, '')
        : `static/${url.replace(/^\/+/, '').replace(/^static\//, '')}`,
    }
  }
  return { pickChar, pickScene, pickProp, pickVoice }
}

export function resolveCharName(who) {
  const base = String(who || '').replace(/[（(].*/, '').trim()
  return CHAR_ALIAS[base] || base
}

export function buildRefHelpers(ASSETS, VOICES, LABELS) {
  function imageRefs(...keys) {
    return keys.map((key, i) => ({
      type: 'image',
      role: 'reference_image',
      label: LABELS[key] || key,
      url: ASSETS[key].url,
      index: i + 1,
    }))
  }
  function audioRefs(...keys) {
    return keys
      .filter((k) => VOICES[k])
      .map((key, i) => ({
        type: 'audio',
        role: 'reference_audio',
        label: `${LABELS[key] || key}的声音`,
        url: VOICES[key].url,
        index: i + 1,
      }))
  }
  function contentRefs(imageKeys, voiceKeys = []) {
    const refs = [...imageRefs(...imageKeys), ...audioRefs(...voiceKeys)]
    if (!NO_HEI) refs.push({ type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH })
    return refs
  }
  function headerOf(imageKeys, voiceKeys = []) {
    const imgs = imageKeys
      .map((key, i) => {
        const label = LABELS[key] || key
        if (['cabin', 'aisle', 'bathroom', 'scene'].includes(key) || key.startsWith('sc_')) {
          return `@图片${i + 1}是${label}（场景跟参考图；不要定妆拼图格子）。`
        }
        if (ASSETS[key] && (LABELS[key] || '').length <= 6 && !['form', 'phone', 'note', 'laptop', 'coffee', 'pot'].includes(key)) {
          return `@图片${i + 1}是${label}（五官发型服装画风跟参考图；数字人质感，禁止真人实拍；禁止三视图拼板入画；禁止把${label}的脸换成别的角色）。`
        }
        return `@图片${i + 1}是${label}（道具/场景跟参考图）。`
      })
      .join('')
    const auds = voiceKeys
      .filter((k) => VOICES[k])
      .map((key, i) => {
        const label = LABELS[key] || key
        return `@音频${i + 1}是${label}的声音，只有${label}说话时才用@音频${i + 1}；其他角色禁止用此音色。`
      })
      .join('')
    const heiLine = !NO_HEI ? '@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。' : ''
    return `${imgs}${auds}${heiLine}`
  }
  return { contentRefs, headerOf }
}

export async function certifyNames(db, token, names) {
  for (const name of names) {
    const charRow = db
      .prepare(`SELECT id FROM characters WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`)
      .get(DRAMA_ID, name)
    if (!charRow) throw new Error('找不到角色 ' + name)
    try {
      const st0 = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub`, { token })
      if (String(st0.spark_hub_asset_status || st0.status || '').toLowerCase() === 'active') {
        console.log('certify_already', name, st0.spark_hub_asset_id || st0.asset_id)
        continue
      }
    } catch (err) {
      console.log('certify_status_skip', name, String(err?.message || err))
    }
    const result = await req(`/portraits/characters/${charRow.id}/sync-asset`, {
      method: 'POST',
      token,
      body: { provider: 'spark_hub', force: false },
    })
    let status = String(result.spark_hub_asset_status || result.status || '').toLowerCase()
    console.log('certify_result', name, status)
    for (let i = 0; i < 45 && (status === 'processing' || status === 'pending'); i++) {
      await sleep(4000)
      const st = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub`, { token })
      status = String(st.spark_hub_asset_status || st.status || '').toLowerCase()
      if (status === 'active' || status === 'failed') break
    }
    if (status !== 'active') throw new Error(`${name} 人像认证未通过：${status}`)
  }
}

export async function submitShot({
  db,
  admin,
  token,
  configId,
  ep,
  episodeNo,
  shot,
  contentRefs,
  headerOf,
  FORCE_NEW,
  OUT,
  submitted,
}) {
  function existingShotRow(code, title) {
    return db
      .prepare(
        `
      SELECT id, status, provider, model FROM video_generations
      WHERE drama_id=? AND user_id=? AND (deleted_at IS NULL OR deleted_at='') AND prompt LIKE ?
      ORDER BY id DESC LIMIT 1
    `,
      )
      .get(DRAMA_ID, admin.id, `%${code}｜${title}%`)
  }
  async function waitForAdminThrottle() {
    const last = db
      .prepare(`SELECT id, created_at FROM video_generations WHERE user_id=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1`)
      .get(admin.id)
    if (!last?.created_at) return
    const t = Date.parse(String(last.created_at).replace(' ', 'T') + (String(last.created_at).includes('Z') ? '' : 'Z'))
    if (!Number.isFinite(t)) {
      await sleep(WAIT_MS)
      return
    }
    const wait = t + WAIT_MS - Date.now() + 2000
    if (wait > 0) {
      console.log('wait', Math.ceil(wait / 1000), 's after', last.id)
      await sleep(wait)
    }
  }

  if (!FORCE_NEW) {
    const existing = existingShotRow(shot.code, shot.title)
    const st = String(existing?.status || '').toLowerCase()
    if (existing && ['pending', 'processing', 'queued', 'completed'].includes(st)) {
      submitted.push({ code: shot.code, id: existing.id, status: existing.status, reused: true, episode: episodeNo })
      console.log('skip', shot.code, 'already', existing.id)
      return
    }
  }
  const voiceKeys = shot.voices || []
  const refsPayload = contentRefs(shot.assets, voiceKeys)
  const body = {
    prompt: `${headerOf(shot.assets, voiceKeys)}\n${shot.prompt}`,
    spark_hub: true,
    config_id: configId,
    model: MODEL,
    resolution: RESOLUTION,
    duration: shot.duration || 15,
    aspect_ratio: ASPECT,
    drama_id: DRAMA_ID,
    episode_id: ep.id,
    episode_number: episodeNo,
    reference_mode: 'multiple',
    reference_image_urls: refsPayload.filter((r) => r.type === 'image').map((r) => r.url),
    content_refs: refsPayload,
    studio_submit_grace: true,
    submit_grace_sec: 8,
    generate_audio: true,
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
      console.log('throttle', shot.code, attempt, msg)
      await sleep(Math.max((retrySec + 3) * 1000, WAIT_MS))
    }
  }
  if (!row) throw new Error(shot.code + ' submit failed')
  const hasHei = refsPayload.some((r) => r.type === 'video' && String(r.url).includes('jimeng-s25-discount-ref'))
  if (NO_HEI && hasHei) throw new Error(shot.code + ' should NOT carry hei.mp4')
  if (!NO_HEI && !hasHei) throw new Error(shot.code + ' missing hei.mp4')
  submitted.push({
    code: shot.code,
    title: shot.title,
    id: row.id,
    status: row.status,
    model: row.model,
    hei: hasHei,
    episode: episodeNo,
    refs: refsPayload.map((r) => r.label),
  })
  console.log('submitted', `ep${episodeNo}`, shot.code, 'id', row.id, 'hei', hasHei)
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, hei: NO_HEI ? null : HEI_PATH, submitted }, null, 2))
}

export async function signAdminToken(db) {
  const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
  const admin = pickAdmin(db)
  if (!admin) throw new Error('找不到 admin')
  const token = await signUserToken({
    id: admin.id,
    username: admin.username,
    displayName: admin.display_name || admin.username,
    role: 'admin',
  })
  return { admin, token }
}
