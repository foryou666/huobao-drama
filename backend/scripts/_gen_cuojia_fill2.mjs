/**
 * 补全缺的配角，并强制覆盖过现代的衣物道具。
 * 用法: node scripts/_gen_cuojia_fill2.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { FILL2_JOBS, buildFill2Prompt } from './_cuojia_fill2_jobs.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const API = process.env.API_BASE || 'http://localhost:5679/api/v1'
const STATE_PATH = path.resolve(__dirname, '../../data/tmp/cuojia-fill2-state.json')
const OUT_ROOT = process.env.CUOJIA_OUT || 'z:\\错嫁有喜\\3d资产'
const REPO_STATIC = path.resolve(__dirname, '../../data')
const CONCURRENCY = Math.max(1, Number(process.env.CUOJIA_CONCURRENCY || 2))
const DRAMA_TITLE = '错嫁有喜'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) }
  catch { return { items: {} } }
}
function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true })
  fs.writeFileSync(STATE_PATH + '.tmp', JSON.stringify(state, null, 2), 'utf8')
  fs.renameSync(STATE_PATH + '.tmp', STATE_PATH)
}
function folderFor(job) {
  return job.type === 'character' ? '人物' : job.type === 'scene' ? '场景' : '道具'
}
function destPath(job) {
  return path.join(OUT_ROOT, folderFor(job), job.filename)
}
function alreadyCopied(job) {
  if (job.force) return false
  try { return fs.existsSync(destPath(job)) && fs.statSync(destPath(job)).size > 1000 }
  catch { return false }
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
  for (let i = 0; i < 90; i++) {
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

const login = await api(null, 'POST', '/auth/login', { username: 'admin', password: 'admin123' })
const token = login.token
const list = await api(token, 'GET', '/dramas?page_size=100')
const drama = (list.items || list || []).find((d) => d.title === DRAMA_TITLE)
if (!drama) throw new Error('local drama not found: ' + DRAMA_TITLE)
console.log('login ok drama', drama.id, 'credits', login.credits_balance ?? login.user?.credits_balance)

const state = loadState()
state.drama_id = drama.id
saveState(state)

const ONLY = new Set(String(process.env.CUOJIA_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean))
const pending = []
let skip = 0
for (let i = 0; i < FILL2_JOBS.length; i++) {
  const job = FILL2_JOBS[i]
  if (ONLY.size && !ONLY.has(job.code)) {
    skip++
    continue
  }
  const st = state.items[job.code]
  if (!job.force && !ONLY.size && (st?.status === 'ok' || alreadyCopied(job))) {
    skip++
    continue
  }
  pending.push({ job, index: i })
}
console.log('remaining', pending.length, '/', FILL2_JOBS.length, 'skip', skip, 'concurrency', CONCURRENCY)

async function finishJob(job, imageId, prompt) {
  const done = await poll(token, imageId)
  const imgPath = done.local_path || done.image_url
  const isSceneOrProp = job.type === 'scene' || job.type === 'prop'
  await api(token, 'POST', '/images/' + imageId + '/attach', {
    entity_type: job.type,
    drama_id: drama.id,
    create_entity: {
      name: job.entity_name,
      location: job.type === 'scene' ? job.entity_name : undefined,
      time: job.time || (job.type === 'scene' ? '日' : undefined),
      description: job.group_label || job.entity_name,
      appearance: job.type === 'character' ? job.look : undefined,
      prompt,
    },
    group_id: isSceneOrProp ? 'hero' : job.code,
    group_label: job.group_label || (isSceneOrProp ? '主图' : '定妆'),
    set_as_default: true,
  })
  const copied = copyOut(job, imgPath)
  state.items[job.code] = { status: 'ok', image_id: imageId, path: imgPath, copied, entity_name: job.entity_name }
  saveState(state)
  console.log('  ok', job.code, copied)
}

async function runOne({ job, index }) {
  const prompt = buildFill2Prompt(job)
  try {
    const existingId = state.items[job.code]?.image_id
    if (existingId && state.items[job.code]?.status !== 'ok') {
      console.log(`[${index + 1}/${FILL2_JOBS.length}] resume`, job.code, existingId)
      await finishJob(job, existingId, prompt)
      return
    }
    console.log(`[${index + 1}/${FILL2_JOBS.length}] submit`, job.code, job.entity_name, job.group_label || '', job.ref_src_static ? 'ref' : '')
    const payload = {
      image_type: 'studio',
      model: 'gpt-image-2',
      aspect_ratio: '16:9',
      resolution: '1k',
      drama_id: drama.id,
      prompt,
    }
    if (job.ref_src_static && fs.existsSync(path.join(REPO_STATIC, job.ref_src_static))) {
      payload.reference_images = [job.ref_src_static]
    }
    const submitted = await api(token, 'POST', '/images', payload)
    console.log('  id', job.code, submitted.id)
    state.items[job.code] = { status: 'submitted', image_id: submitted.id, entity_name: job.entity_name }
    saveState(state)
    await finishJob(job, submitted.id, prompt)
  } catch (err) {
    console.error('  FAIL', job.code, err.message)
    const prev = state.items[job.code] || {}
    state.items[job.code] = { ...prev, status: prev.image_id ? 'submitted' : 'fail', error: String(err.message), entity_name: job.entity_name }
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
const fail = FILL2_JOBS.filter((j) => state.items[j.code]?.status === 'fail').length
const ok = FILL2_JOBS.filter((j) => state.items[j.code]?.status === 'ok').length
console.log('finished ok', ok, 'fail', fail, 'total', FILL2_JOBS.length)
