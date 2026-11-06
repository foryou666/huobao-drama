/**
 * 重修喜娘、祝小萤成年定妆、过现代的道具。强制覆盖本地 3d资产。
 * 用法: node scripts/_gen_cuojia_fix.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { FIX_JOBS } from './_cuojia_fix_jobs.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const API = process.env.API_BASE || 'http://localhost:5679/api/v1'
const STATE_PATH = path.resolve(__dirname, '../../data/tmp/cuojia-fix-state.json')
const OUT_ROOT = process.env.CUOJIA_OUT || 'z:\\错嫁有喜\\3d资产'
const REPO_STATIC = path.resolve(__dirname, '../../data')
const FACE_REL = 'static/cuojia-refs/xiaoying-adult.jpg'
const CONCURRENCY = 3
const DRAMA_TITLE = '错嫁有喜'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) }
  catch { return { items: {} } }
}
function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true })
  fs.writeFileSync(STATE_PATH + '.tmp', JSON.stringify(state, null, 2))
  fs.renameSync(STATE_PATH + '.tmp', STATE_PATH)
}
function folderFor(job) {
  return job.type === 'character' ? '人物' : '道具'
}
function destPath(job) {
  return path.join(OUT_ROOT, folderFor(job), job.filename)
}

async function api(token, method, p, body) {
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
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
  const rel = String(localPath || '').replace(/^\/+/, '').replace(/\\/g, '/')
  const src = path.isAbsolute(rel) ? rel : path.join(REPO_STATIC, rel)
  if (!fs.existsSync(src)) return null
  const dest = destPath(job)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(src, dest)
  if (job.first_face) {
    const faceAbs = path.join(REPO_STATIC, FACE_REL)
    fs.mkdirSync(path.dirname(faceAbs), { recursive: true })
    fs.copyFileSync(src, faceAbs)
  }
  return dest
}

const login = await api(null, 'POST', '/auth/login', { username: 'admin', password: 'admin123' })
const token = login.token
const list = await api(token, 'GET', '/dramas?page_size=100')
const drama = (list.items || list || []).find((d) => d.title === DRAMA_TITLE)
if (!drama) throw new Error('drama not found')
const dramaId = drama.id
console.log('login ok drama', dramaId, 'credits', login.credits_balance ?? login.user?.credits_balance)

const state = loadState()
const first = FIX_JOBS.find((j) => j.first_face)
const rest = FIX_JOBS.filter((j) => !j.first_face)

async function runOne(job, index, total) {
  if (state.items[job.code]?.status === 'ok' && process.env.CUOJIA_FORCE !== '1') {
    console.log('skip', job.code)
    return
  }
  const prompt = job.look
  const payload = {
    image_type: 'studio',
    model: 'gpt-image-2',
    aspect_ratio: '16:9',
    resolution: '1k',
    drama_id: dramaId,
    prompt,
  }
  if (job.use_face && fs.existsSync(path.join(REPO_STATIC, FACE_REL))) {
    payload.reference_images = [FACE_REL]
  }
  console.log(`[${index}/${total}] submit`, job.code, job.entity_name, job.group_label || '', payload.reference_images ? 'ref' : 'text')
  const submitted = await api(token, 'POST', '/images', payload)
  console.log('  id', job.code, submitted.id)
  const done = await poll(token, submitted.id)
  const imgPath = done.local_path || done.image_url
  const isProp = job.type === 'prop'
  await api(token, 'POST', '/images/' + submitted.id + '/attach', {
    entity_type: job.type,
    drama_id: dramaId,
    create_entity: {
      name: job.entity_name,
      description: job.group_label || job.entity_name,
      appearance: job.type === 'character' ? job.look : undefined,
      prompt,
    },
    group_id: isProp ? 'hero' : String(job.group_label || '定妆').replace(/\s+/g, '_').slice(0, 48),
    group_label: job.group_label || (isProp ? '主图' : '定妆'),
    set_as_default: job.set_default === true || isProp,
  })
  const copied = copyOut(job, imgPath)
  state.items[job.code] = { status: 'ok', image_id: submitted.id, copied }
  saveState(state)
  console.log('  ok', job.code, copied)
}

try {
  if (first) await runOne(first, 1, FIX_JOBS.length)
  let cursor = 0
  async function worker() {
    while (cursor < rest.length) {
      const job = rest[cursor++]
      try {
        await runOne(job, cursor + 1, FIX_JOBS.length)
      } catch (err) {
        console.error('  FAIL', job.code, err.message)
        state.items[job.code] = { status: 'fail', error: String(err.message) }
        saveState(state)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, rest.length) }, () => worker()))
} catch (err) {
  console.error('FAIL first', err.message)
  process.exit(1)
}
const fail = FIX_JOBS.filter((j) => state.items[j.code]?.status === 'fail').length
const ok = FIX_JOBS.filter((j) => state.items[j.code]?.status === 'ok').length
console.log('finished ok', ok, 'fail', fail, 'total', FIX_JOBS.length)
