/**
 * 补生成祝小萤多套服装 + 重做崔姑娘/红雪脸。
 * 用法: node scripts/_gen_cuojia_extra_chars.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { EXTRA_JOBS, buildExtraPrompt } from './_cuojia_3d_extra_jobs.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const API = process.env.API_BASE || 'http://localhost:5679/api/v1'
const STATE_PATH = path.resolve(__dirname, '../../data/tmp/cuojia-3d-extra-state.json')
const OUT_ROOT = process.env.CUOJIA_OUT || 'C:\\lingjing\\错嫁有喜\\3d资产'
const REPO_STATIC = path.resolve(__dirname, '../../data')
const CONCURRENCY = Math.max(1, Number(process.env.CUOJIA_CONCURRENCY || 2))
const DRAMA_ID = 15

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'))
  } catch {
    return { items: {} }
  }
}
function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true })
  const tmp = STATE_PATH + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
  fs.renameSync(tmp, STATE_PATH)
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

function destPath(job) {
  return path.join(OUT_ROOT, '人物', job.filename)
}

const login = await api(null, 'POST', '/auth/login', { username: 'admin', password: 'admin123' })
const token = login.token
console.log('login ok, credits', login.credits_balance ?? login.user?.credits_balance)

const state = loadState()
const pending = EXTRA_JOBS.filter((job) => state.items[job.code]?.status !== 'ok')
console.log('extra remaining', pending.length, '/', EXTRA_JOBS.length, 'concurrency', CONCURRENCY)

let ok = EXTRA_JOBS.length - pending.length
let fail = 0

async function runOne(job) {
  const prompt = buildExtraPrompt(job)
  const refs = job.ref_src_static ? [job.ref_src_static] : undefined
  console.log('submit', job.code, job.entity_name, job.group_label, refs ? 'ref' : 'text')
  try {
    const submitted = await api(token, 'POST', '/images', {
      image_type: 'studio',
      model: 'gpt-image-2',
      aspect_ratio: '16:9',
      resolution: '1k',
      drama_id: DRAMA_ID,
      prompt,
      ...(refs ? { reference_images: refs } : {}),
    })
    console.log('  id', job.code, submitted.id)
    const done = await poll(token, submitted.id)
    const imgPath = done.local_path || done.image_url
    await api(token, 'POST', '/images/' + submitted.id + '/attach', {
      entity_type: 'character',
      drama_id: DRAMA_ID,
      create_entity: {
        name: job.entity_name,
        description: job.group_label,
        appearance: job.look,
        prompt,
      },
      group_id: job.code,
      group_label: job.group_label,
      set_as_default: job.set_default === true,
    })
    const dest = destPath(job)
    const rel = String(imgPath || '').replace(/^\/+/, '').replace(/\\/g, '/')
    const src = path.isAbsolute(rel) ? rel : path.join(REPO_STATIC, rel)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    if (fs.existsSync(src)) fs.copyFileSync(src, dest)
    state.items[job.code] = { status: 'ok', image_id: submitted.id, path: imgPath, copied: dest }
    saveState(state)
    ok++
    console.log('  done', job.code, dest)
  } catch (err) {
    fail++
    console.error('  FAIL', job.code, err.message)
    state.items[job.code] = { status: 'fail', error: String(err.message) }
    saveState(state)
  }
}

let cursor = 0
async function worker() {
  while (cursor < pending.length) {
    const job = pending[cursor++]
    await runOne(job)
  }
}
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length || 1) }, () => worker()))
console.log('extra finished ok', ok, 'fail', fail, 'total', EXTRA_JOBS.length)
