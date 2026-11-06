/**
 * 《请别叫醒我》3D 半写实资产图：平台工作室 gpt-image-2 生成并保存到本地目录。
 * 用法: node scripts/_gen_kongcheng_3d_assets.mjs
 * 可选: KONGCHENG_ONLY=C01,S01  KONGCHENG_CONCURRENCY=3
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { JOBS, STYLE_REF_REL, buildPrompt } from './_kongcheng_3d_jobs.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const API = process.env.API_BASE || 'http://localhost:5679/api/v1'
const STATE_PATH = path.resolve(__dirname, '../../data/tmp/kongcheng-3d-gen-state.json')
const OUT_ROOT = process.env.KONGCHENG_OUT || 'Z:\\听不懂人话的空乘'
const REPO_STATIC = path.resolve(__dirname, '../../data')
const DRAMA_TITLE = '请别叫醒我'

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'))
  } catch {
    return { drama_id: null, items: {} }
  }
}

function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true })
  const tmp = STATE_PATH + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
  fs.renameSync(tmp, STATE_PATH)
}

function folderFor(job) {
  return job.type === 'character' ? '角色' : job.type === 'scene' ? '场景' : '道具'
}

function destPath(job) {
  return path.join(OUT_ROOT, folderFor(job), job.filename)
}

function alreadyCopied(job) {
  try {
    return fs.existsSync(destPath(job)) && fs.statSync(destPath(job)).size > 1000
  } catch {
    return false
  }
}

async function api(token, method, p, body) {
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let lastErr
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(API + p, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || (json.code && json.code >= 400)) {
        throw new Error(method + ' ' + p + ' -> ' + (json.message || res.status))
      }
      return json.data ?? json
    } catch (err) {
      lastErr = err
      const msg = String(err.message || err)
      if (!/fetch failed|ECONNRESET|ETIMEDOUT|network/i.test(msg) || attempt === 3) break
      await sleep(2000 * (attempt + 1))
    }
  }
  throw lastErr
}

async function poll(token, id) {
  for (let i = 0; i < 120; i++) {
    const row = await api(token, 'GET', '/images/' + id)
    if (row.status === 'completed') return row
    if (row.status === 'failed') throw new Error(row.error_msg || row.errorMsg || 'failed')
    await sleep(4000)
  }
  throw new Error('timeout ' + id)
}

function copyOut(job, localPath) {
  if (!localPath) return null
  const rel = String(localPath).replace(/^\/+/, '').replace(/\\/g, '/')
  const src = path.isAbsolute(rel) ? rel : path.join(REPO_STATIC, rel)
  if (!fs.existsSync(src)) {
    console.log('  missing file', src)
    return null
  }
  const dest = destPath(job)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(src, dest)
  return dest
}

function ensureStyleRef() {
  const abs = path.join(REPO_STATIC, STYLE_REF_REL)
  if (!fs.existsSync(abs)) {
    throw new Error('style ref missing: ' + abs)
  }
  return STYLE_REF_REL
}

async function ensureDrama(token) {
  const list = await api(token, 'GET', '/dramas?page_size=100')
  const items = list.items || list || []
  const existing = items.find((d) => d.title === DRAMA_TITLE || d.title === '听不懂人话的空乘')
  if (existing) {
    const id = existing.id
    await api(token, 'PUT', '/dramas/' + id, {
      title: DRAMA_TITLE,
      style: '3d_realistic',
      genre: '都市',
      image_aspect_ratio: '16:9',
      description: '都市航空客诉题材。半写实三维CG资产，非真人实拍。',
    })
    console.log('reuse drama', id)
    return id
  }
  const created = await api(token, 'POST', '/dramas', {
    title: DRAMA_TITLE,
    description: '都市航空客诉题材。半写实三维CG资产，非真人实拍。原著《听不懂人话的空乘》。',
    genre: '都市',
    style: '3d_realistic',
    director_style: 'cinematic',
    total_episodes: 40,
  })
  const id = created.id
  await api(token, 'PUT', '/dramas/' + id, { image_aspect_ratio: '16:9' })
  console.log('created drama', id)
  return id
}

for (const dir of ['角色', '场景', '道具']) {
  fs.mkdirSync(path.join(OUT_ROOT, dir), { recursive: true })
}

const login = await api(null, 'POST', '/auth/login', { username: 'admin', password: 'admin123' })
const token = login.token
console.log('login ok, credits', login.user?.credits_balance ?? login.credits_balance)

const dramaId = await ensureDrama(token)
const styleRef = ensureStyleRef()
const state = loadState()
state.drama_id = dramaId
state.title = DRAMA_TITLE
state.started_at = state.started_at || new Date().toISOString()
saveState(state)

const only = new Set(
  String(process.env.KONGCHENG_ONLY || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
)
const queue = only.size ? JOBS.filter((j) => only.has(j.code)) : JOBS

const CONCURRENCY = Math.max(1, Number(process.env.KONGCHENG_CONCURRENCY || 3))

const seenDefault = new Set()
for (const job of JOBS) {
  const prev = state.items[job.code]
  if (prev?.status === 'ok' || alreadyCopied(job)) seenDefault.add(`${job.type}:${job.entity_name}`)
}

let ok = 0
let fail = 0
const pending = []
for (let i = 0; i < queue.length; i++) {
  const job = queue[i]
  const prev = state.items[job.code]
  if (prev?.status === 'ok' || alreadyCopied(job)) {
    if (prev?.status !== 'ok' && alreadyCopied(job)) {
      state.items[job.code] = {
        status: 'ok',
        path: prev?.path || destPath(job),
        copied: destPath(job),
        entity_name: job.entity_name,
        group_label: job.group_label,
        recovered: true,
      }
    }
    ok++
    continue
  }
  pending.push({ job, index: i })
}
saveState(state)
console.log('resume remaining', pending.length, '/', queue.length, 'concurrency', CONCURRENCY)

async function runOne({ job, index }) {
  const prompt = buildPrompt(job)
  const key = `${job.type}:${job.entity_name}`
  const setDefault = job.set_default !== false && !seenDefault.has(key)
  console.log(`[${index + 1}/${queue.length}] submit`, job.code, job.entity_name, job.group_label || job.time || '')

  try {
    const submitted = await api(token, 'POST', '/images', {
      image_type: 'studio',
      model: 'gpt-image-2',
      aspect_ratio: '16:9',
      resolution: '1k',
      drama_id: dramaId,
      prompt,
      reference_images: [styleRef],
    })
    console.log('  id', job.code, submitted.id, 'balance', submitted.credits_balance)
    const done = await poll(token, submitted.id)
    const imgPath = done.local_path || done.image_url
    console.log('  done', job.code, done.status, imgPath)

    const createEntity = {
      name: job.entity_name,
      location: job.type === 'scene' ? job.entity_name : undefined,
      time: job.time || undefined,
      description: job.group_label || job.time || job.entity_name,
      appearance: job.type === 'character' ? job.look : undefined,
      prompt,
    }
    await api(token, 'POST', '/images/' + submitted.id + '/attach', {
      entity_type: job.type,
      drama_id: dramaId,
      create_entity: createEntity,
      group_id: job.code,
      group_label: job.group_label || job.time || '主图',
      set_as_default: setDefault,
    })
    if (setDefault) seenDefault.add(key)

    const copied = copyOut(job, imgPath)
    state.items[job.code] = {
      status: 'ok',
      image_id: submitted.id,
      path: imgPath,
      copied,
      entity_name: job.entity_name,
      group_label: job.group_label,
    }
    saveState(state)
    ok++
    console.log('  attached + copied', job.code, copied)
  } catch (err) {
    fail++
    console.error('  FAIL', job.code, err.message)
    state.items[job.code] = { status: 'fail', error: String(err.message), entity_name: job.entity_name }
    saveState(state)
  }
}

let cursor = 0
async function worker() {
  while (cursor < pending.length) {
    const item = pending[cursor++]
    await runOne(item)
  }
}

await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length || 1) }, () => worker()))
console.log('finished ok', ok, 'fail', fail, 'total', JOBS.length)
console.log('output', OUT_ROOT)
