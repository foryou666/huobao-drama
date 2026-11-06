/**
 * 《我发誓做一个贤惠女人》60集按剧本重生。旧成片挪到备用集，不删。
 * 新编号 R01-A…。admin + 通道10 Seedance 2.0 480p 9:16 15s。积分不够则停，可重跑续交。
 * cd /opt/hongguoduanju/backend && npx tsx scripts/xianhui-full-spark-on-server.mjs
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
const OUT = process.env.XIANHUI_FULL_OUT || path.join(APP, 'data/tmp/xianhui-primary-spark-jobs.json')
const MODEL = 'doubao_seedance_2'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const DURATION = 15
const WAIT_MS = Number(process.env.XIANHUI_SHOT_WAIT_MS || 62000)
const CREDIT_NEED = Number(process.env.XIANHUI_SHOT_CREDITS || 1680)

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
    type: job.type,
    name: job.entity_name,
    label: job.group_label && job.group_label !== '定妆' && job.group_label !== '主图' && job.group_label !== '正反打'
      ? `${job.entity_name}·${job.group_label}`
      : job.entity_name,
  }
}

function loadState(p) {
  if (!fs.existsSync(p)) return { items: {} }
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'))
  } catch {
    return { items: {} }
  }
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
    if (url) return { url, src: 'live', code, generation_id: live.generation_id }
  }
  const old = loadState(D3_STATE).items?.[code]
  if (old?.status === 'ok' && old.generation_id) {
    const url = pathFromGen(old.generation_id)
    if (url) return { url, src: '3d', code, generation_id: old.generation_id }
  }
  return null
}

const ASSET_URLS = {}
for (const ep of payload.episodes) {
  for (const shot of ep.shots) {
    for (const code of shot.assets) {
      if (ASSET_URLS[code]) continue
      const hit = resolveCode(code)
      ASSET_URLS[code] = hit
      console.log('asset', code, CODE_META[code]?.label || '', hit ? `${hit.src} ${hit.url}` : 'MISSING')
    }
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function labelOf(code) {
  return CODE_META[code]?.label || code
}

function kindOf(code) {
  if (String(code).startsWith('S')) return 'scene'
  if (String(code).startsWith('P')) return 'prop'
  return 'character'
}

function refs(codes) {
  return codes.filter((c) => ASSET_URLS[c]?.url).map((code, i) => ({
    type: 'image',
    role: 'reference_image',
    label: labelOf(code),
    url: ASSET_URLS[code].url,
    index: i + 1,
  }))
}

function headerOf(codes) {
  return codes.filter((c) => ASSET_URLS[c]?.url).map((code, i) => {
    const kind = kindOf(code)
    const extra = kind === 'scene'
      ? '（场景锁定，只用空间陈设，不要把正反打拼图格子带进成片）'
      : kind === 'character'
        ? '（人物身份锁定，只用五官与服装，不要把三视图格子带进成片）'
        : '（道具参考）'
    return `@图片${i + 1}是${labelOf(code)}${extra}。`
  }).join('')
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕。无特效。无BGM。台词只出声，屏幕上不许出现任何文字。

[光影氛围]
明清写实。皮肤毛孔真实，布料真实，禁止塑料脸。内景油灯或堂灯，外景自然光，雨夜湿冷。

[风格]
好莱坞电影级写实、仿真人竖屏9:16、明清古装短剧、男频黑色幽默、高级克制、镜头语言叙事优先。单人正反打，50/85/100mm 为主。禁止3D、CG、动漫、卡通、横屏、风景空镜、无台词气氛镜头。每个镜头必须有台词或立刻接台词。角色五官身份锁定参考图，渲染成真人电影角色。林惠贞是成年村女，不是幼童。`

function expandShot(shot) {
  const beats = shot.beats || []
  const body = beats.map((b, i) => {
    const [title, size, lens, cam, action, who, tone, line] = b
    let s = `【镜头${i + 1}·${title} / ${size}】\n【${lens}｜${cam}｜常速定机｜${action}｜焦点锁${who || '主体'}】`
    if (line && who) {
      const t = tone ? `（${tone}）` : ''
      s += `\n${who}${t}：“${line}”`
    }
    return s
  }).join('\n\n')
  return `[分镜编号]：${shot.code}｜${shot.title}
时长：约 14-15s｜镜头数：${beats.length} 个｜画幅：9:16 竖屏｜仿真人

[场景空间]
${shot.space}

[人物站位与轴线]
${shot.axis}

[人物、动作与台词]
${body}

[镜头语言]
${shot.flow}

${STYLE}`
}

async function req(pathname, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    throw new Error(`非JSON ${res.status} ${pathname}: ${text.slice(0, 240)}`)
  }
  if (!res.ok || (json.code && json.code >= 400)) {
    throw new Error(json.message || `${res.status} ${pathname}: ${text.slice(0, 240)}`)
  }
  return json.data ?? json
}

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

const row = db.prepare("SELECT id, title FROM dramas WHERE title LIKE '%贤惠女人%' AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1").get()
const dramaId = row?.id
if (!dramaId) throw new Error('找不到剧：' + TITLE)
console.log('drama_row', JSON.stringify(row))

function isoNow() {
  return new Date().toISOString()
}

function ensureEpisode(num, title, script) {
  let ep = db.prepare(`
    SELECT id, episode_number, title FROM episodes
    WHERE drama_id=? AND episode_number=? AND (deleted_at IS NULL OR deleted_at='')
  `).get(dramaId, num)
  const ts = isoNow()
  if (!ep) {
    db.prepare(`
      INSERT INTO episodes (drama_id, episode_number, title, content, script_content, status, created_at, updated_at)
      VALUES (?,?,?,?,?,'draft',?,?)
    `).run(dramaId, num, title, script, script, ts, ts)
    ep = db.prepare(`
      SELECT id, episode_number, title FROM episodes
      WHERE drama_id=? AND episode_number=? AND (deleted_at IS NULL OR deleted_at='')
    `).get(dramaId, num)
    console.log('created_episode', num, ep.id, title)
  } else {
    db.prepare(`
      UPDATE episodes SET title=?, content=?, script_content=?, updated_at=? WHERE id=?
    `).run(title, script, script, ts, ep.id)
    console.log('updated_episode', num, ep.id, title)
  }
  return ep
}

const backupEp = ensureEpisode(901, '备用·旧切镜头', '压缩12集与误挂时期成片，仅备用，不删。')
function parkBackupVideos() {
  const rows = db.prepare(`
    SELECT id, storyboard_id, prompt, status FROM video_generations
    WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='')
  `).all(dramaId)
  let n = 0
  const upd = db.prepare('UPDATE storyboards SET episode_id=? WHERE id=?')
  for (const row of rows) {
    const m = String(row.prompt || '').match(/：([A-Z0-9-]+)｜/)
    const code = m?.[1] || ''
    if (code.startsWith('R')) continue
    if (!row.storyboard_id) continue
    try {
      upd.run(backupEp.id, row.storyboard_id)
      n += 1
    } catch (err) {
      console.log('park_fail', row.id, code, String(err?.message || err))
    }
  }
  console.log('parked_backup_storyboards', n, 'of', rows.length, 'to_ep', backupEp.id)
}
parkBackupVideos()

const epRows = {}
for (const ep of payload.episodes) {
  epRows[ep.number] = ensureEpisode(ep.number, ep.title, ep.script)
}

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')
console.log('spark config', configId)

function fileKey(p) {
  return String(p || '').trim().replace(/^\/+/, '').split('/').pop() || ''
}

function parseOutfits(raw) {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed.filter((x) => x && x.outfit_id) : []
  } catch {
    return []
  }
}

const failedCerts = new Set()

async function certifyUsedCharacters() {
  const charCodes = new Set()
  for (const ep of payload.episodes) {
    for (const shot of ep.shots) {
      for (const code of shot.assets) {
        if (kindOf(code) === 'character') charCodes.add(code)
      }
    }
  }
  console.log('certify characters', [...charCodes].join(','))
  for (const code of charCodes) {
    const url = ASSET_URLS[code]?.url
    const name = CODE_META[code]?.name
    if (!url || !name) {
      console.log('certify_skip_no_asset', code)
      failedCerts.add(code)
      continue
    }
    const charRow = db.prepare(`
      SELECT id, name, reference_images FROM characters
      WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='')
      ORDER BY id LIMIT 1
    `).get(dramaId, name)
    if (!charRow) {
      console.log('certify_skip_no_char', code, name)
      failedCerts.add(code)
      continue
    }
    const outfits = parseOutfits(charRow.reference_images)
    const key = fileKey(url)
    const outfit = outfits.find((o) => {
      const urls = [o.url, ...(o.candidates || []).map((c) => c.url)]
      return urls.some((u) => fileKey(u) === key) || o.outfit_id === code
    }) || outfits.find((o) => o.outfit_id === code) || outfits[0]
    const q = outfit?.outfit_id ? `&outfit_id=${encodeURIComponent(outfit.outfit_id)}` : ''
    try {
      const st0 = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub${q}`, { token })
      const already = String(st0.spark_hub_asset_status || st0.status || '').toLowerCase()
      if (already === 'active') {
        console.log('certify_already', name, code, st0.spark_hub_asset_id || st0.asset_id)
        continue
      }
    } catch (err) {
      console.log('certify_status_skip', name, code, String(err?.message || err))
    }
    const body = { provider: 'spark_hub', force: false }
    if (outfit?.outfit_id) body.outfit_id = outfit.outfit_id
    console.log('certify', name, code, 'char', charRow.id, 'outfit', outfit?.outfit_id || 'primary')
    let result
    try {
      result = await req(`/portraits/characters/${charRow.id}/sync-asset`, { method: 'POST', token, body })
    } catch (err) {
      console.log('certify_error', name, code, String(err?.message || err))
      failedCerts.add(code)
      continue
    }
    let status = String(result.spark_hub_asset_status || result.status || '').toLowerCase()
    console.log('certify_result', name, code, status, result.spark_hub_asset_id || result.asset_id)
    for (let i = 0; i < 40 && (status === 'processing' || status === 'pending'); i++) {
      await sleep(4000)
      const st = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub${q}`, { token })
      status = String(st.spark_hub_asset_status || st.status || '').toLowerCase()
      console.log('certify_poll', name, code, status)
      if (status === 'active' || status === 'failed') break
    }
    if (status !== 'active') {
      console.log('certify_failed', name, code, status)
      failedCerts.add(code)
    }
  }
  if (failedCerts.size) console.log('certify_failed_codes', [...failedCerts].join(','))
}

await certifyUsedCharacters()

function existingShotRow(code) {
  return db.prepare(`
    SELECT id, status, provider, model, resolution, aspect_ratio, duration, config_id, prompt
    FROM video_generations
    WHERE drama_id=? AND user_id=?
      AND (deleted_at IS NULL OR deleted_at='')
      AND prompt LIKE ?
    ORDER BY id DESC LIMIT 1
  `).get(dramaId, admin.id, `%${code}｜%`)
}

function loadSubmitted() {
  if (!fs.existsSync(OUT)) return []
  try {
    const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'))
    const items = Array.isArray(prev.submitted) ? prev.submitted : []
    return items.filter((s) => {
      const row = existingShotRow(s.code)
      const status = String(row?.status || s.status || '').toLowerCase()
      return ['pending', 'processing', 'queued', 'completed'].includes(status)
    }).map((s) => {
      const row = existingShotRow(s.code)
      return row ? { ...s, id: row.id, status: row.status } : s
    })
  } catch {
    return []
  }
}

async function waitForAdminThrottle() {
  const last = db.prepare(`
    SELECT id, created_at FROM video_generations
    WHERE user_id=? AND (deleted_at IS NULL OR deleted_at='')
    ORDER BY id DESC LIMIT 1
  `).get(admin.id)
  if (!last?.created_at) return
  const t = Date.parse(String(last.created_at))
  if (!Number.isFinite(t)) {
    await sleep(WAIT_MS)
    return
  }
  const wait = t + WAIT_MS - Date.now() + 2000
  if (wait > 0) {
    console.log('wait', Math.ceil(wait / 1000), 's after last admin video', last.id)
    await sleep(wait)
  }
}

function creditsNow() {
  return db.prepare('SELECT credits_balance FROM users WHERE id=?').get(admin.id)?.credits_balance || 0
}

const submitted = loadSubmitted()
const doneCodes = new Set(submitted.map((s) => s.code))
const allShots = payload.episodes.flatMap((ep) => ep.shots.map((shot) => ({ ...shot, episode: ep })))

for (const shot of allShots) {
  const hasLine = (shot.beats || []).some((b) => String(b[7] || '').trim())
  if (!hasLine) {
    console.log('skip_silent', shot.code, shot.title)
    continue
  }
  if (doneCodes.has(shot.code)) {
    console.log('skip', shot.code, 'already', submitted.find((s) => s.code === shot.code)?.id)
    continue
  }
  const existing = existingShotRow(shot.code)
  if (existing && ['pending', 'processing', 'queued', 'completed'].includes(String(existing.status || '').toLowerCase())) {
    submitted.push({
      code: shot.code,
      title: shot.title,
      id: existing.id,
      status: existing.status,
      episode: shot.episode.number,
      reused: true,
    })
    doneCodes.add(shot.code)
    fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, submitted }, null, 2))
    console.log('skip', shot.code, 'already', existing.id, existing.status)
    continue
  }
  const uncertified = shot.assets.filter((c) => failedCerts.has(c))
  if (uncertified.length) {
    console.log('skip_uncertified', shot.code, uncertified.join(','))
    continue
  }
  const missing = shot.assets.filter((c) => !ASSET_URLS[c]?.url)
  if (missing.length) throw new Error(shot.code + ' 缺少资产 ' + missing.join(','))
  const left = Number(creditsNow())
  if (left < CREDIT_NEED + 50) {
    console.log('STOP_LOW_CREDITS', left, 'need', CREDIT_NEED, 'at', shot.code)
    fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, submitted, stopped: 'low_credits', next: shot.code }, null, 2))
    break
  }
  const contentRefs = refs(shot.assets)
  const epRow = epRows[shot.episode.number]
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
      if (msg.includes('积分') || msg.includes('余额')) {
        console.log('STOP_CREDIT_ERROR', shot.code, msg)
        fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, submitted, stopped: 'credit_error', next: shot.code, error: msg }, null, 2))
        video = 'CREDIT_STOP'
        break
      }
      if (!retrySec && !msg.includes('过于频繁')) throw err
      const wait = Math.max((retrySec + 3) * 1000, WAIT_MS)
      console.log('throttle', shot.code, 'attempt', attempt, msg)
      await sleep(wait)
    }
  }
  if (video === 'CREDIT_STOP') break
  if (!video) throw new Error(shot.code + ' submit failed after retries')
  submitted.push({
    code: shot.code,
    title: shot.title,
    id: video.id,
    status: video.status,
    provider: video.provider,
    episode: shot.episode.number,
    refs: contentRefs.map((r) => r.label),
  })
  doneCodes.add(shot.code)
  console.log('submitted', shot.code, 'ep', shot.episode.number, 'id', video.id, 'status', video.status, 'provider', video.provider, 'credits', creditsNow())
  if (video.provider !== 'spark_hub') throw new Error(`expected spark_hub, got ${video.provider}`)
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, submitted }, null, 2))
}

console.log('submitted_total', submitted.length)
const ids = submitted.map((s) => s.id).filter(Boolean)
const deadline = Date.now() + 180 * 60 * 1000
while (ids.length && Date.now() < deadline) {
  await sleep(15000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  const line = rows.map((r) => `#${r.id}:${r.status}`).join(' ')
  console.log(new Date().toISOString(), line)
  if (rows.every((r) => r.status === 'completed' || r.status === 'failed' || r.status === 'cancelled')) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({
      drama_id: dramaId,
      submitted,
      final: rows.map((r) => ({ id: r.id, status: r.status, error: r.error_msg, url: r.video_url })),
    }, null, 2))
    break
  }
}

db.close()
console.log('done')
