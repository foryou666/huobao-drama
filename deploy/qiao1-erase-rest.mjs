import 'dotenv/config'
import fs from 'fs'
import Database from 'better-sqlite3'
import { signUserToken } from '../src/middleware/auth.ts'

const STOP = '/tmp/qiao1-erase.stop'
const API = 'http://127.0.0.1:5679/api/v1'
const CONCURRENCY = 2
const POLL_MS = 8000
const SUBMIT_GAP_MS = 4000
const JOB_TIMEOUT_MS = 50 * 60 * 1000

function log(line) {
  console.log(`[${new Date().toISOString()}] ${line}`)
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

const sqlite = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const admin = sqlite.prepare(`
  SELECT id, username, display_name, role, is_active
  FROM users WHERE role='admin' AND (is_active=1 OR is_active IS NULL)
  ORDER BY id LIMIT 1
`).get()
if (!admin) throw new Error('没有可用的 admin')

const pending = sqlite.prepare(`
  SELECT v.id, v.status, v.completed_at, v.created_at, e.episode_number, v.prompt
  FROM video_generations v
  LEFT JOIN storyboards s ON s.id = v.storyboard_id
  LEFT JOIN episodes e ON e.id = s.episode_id
  WHERE v.user_id=14 AND v.drama_id=32 AND v.id>=6943
    AND v.status='completed'
    AND (v.deleted_at IS NULL OR v.deleted_at='')
    AND v.id NOT IN (
      SELECT video_generation_id FROM video_upscale_jobs
      WHERE instance_type='funshion_subtitle_erase'
        AND status='completed'
        AND output_video_path IS NOT NULL AND output_video_path != ''
        AND video_generation_id IS NOT NULL
        AND (deleted_at IS NULL OR deleted_at='')
    )
  ORDER BY v.id
`).all()
sqlite.close()

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: admin.role,
})
const headers = {
  'Content-Type': 'application/json',
  Authorization: `Bearer ${token}`,
}

function shotCode(row) {
  const m = String(row.prompt || '').match(/｜(\d+-1[A-Z])｜/)
  return m?.[1] || `#${row.id}`
}

async function apiGet(path) {
  const res = await fetch(`${API}${path}`, { headers })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { ok: res.ok, status: res.status, json, text }
}

async function submitOne(row) {
  const res = await fetch(`${API}/video-upscale/subtitle-erase-from-generation`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ video_generation_id: row.id }),
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${text.slice(0, 300)}`)
  }
  const data = json?.data || {}
  const item = data.item || data
  if (!item?.id) throw new Error(`no job id ${text.slice(0, 300)}`)
  item.reused = !!data.reused
  return item
}

try { fs.unlinkSync(STOP) } catch {}

const healthRes = await fetch('http://127.0.0.1:5679/api/v1/health').catch((e) => null)
if (!healthRes?.ok) throw new Error('backend 不可用')

log(`erase-rest start admin=${admin.username}#${admin.id} pending=${pending.length} concurrency=${CONCURRENCY}`)
for (const row of pending) {
  log(`QUEUE ${shotCode(row)} vg=#${row.id} ep=${row.episode_number || '?'}`)
}

const queue = pending.slice()
const inflight = []
let ok = 0
let fail = 0

async function fillSlot(row) {
  const label = `${shotCode(row)} #${row.id}`
  log(`SUBMIT ${label}`)
  let item
  try {
    item = await submitOne(row)
  } catch (err) {
    log(`SUBMIT-FAIL ${label} ${err?.message || err}`)
    await sleep(15000)
    if (fs.existsSync(STOP)) return { kind: 'stopped' }
    try {
      item = await submitOne(row)
    } catch (err2) {
      fail++
      log(`SUBMIT-FAIL2 ${label} ${err2?.message || err2}`)
      return { kind: 'fail' }
    }
  }
  if (item.status === 'completed' && item.output_video_path) {
    ok++
    log(`ALREADY ${label} job=${item.id}`)
    return { kind: 'done' }
  }
  log(`JOB ${label} job=${item.id} status=${item.status} reused=${item.reused ? 1 : 0}`)
  inflight.push({ row, jobId: item.id, label, startedAt: Date.now() })
  return { kind: 'inflight' }
}

while (queue.length || inflight.length) {
  if (fs.existsSync(STOP)) {
    log('stopped by /tmp/qiao1-erase.stop')
    break
  }

  while (inflight.length < CONCURRENCY && queue.length) {
    if (fs.existsSync(STOP)) break
    const row = queue.shift()
    const result = await fillSlot(row)
    if (result.kind === 'inflight' && queue.length && inflight.length < CONCURRENCY) {
      await sleep(SUBMIT_GAP_MS)
    }
  }

  if (!inflight.length) continue

  await sleep(POLL_MS)
  const still = []
  for (const task of inflight) {
    if (fs.existsSync(STOP)) {
      still.push(task)
      continue
    }
    const { ok: httpOk, json, text } = await apiGet(`/video-upscale/${task.jobId}`)
    const item = json?.data
    const status = String(item?.status || '')
    if (!httpOk) {
      log(`POLL ${task.label} job=${task.jobId} HTTP fail ${String(text || '').slice(0, 200)}`)
      still.push(task)
      continue
    }
    if (status === 'completed') {
      ok++
      log(`OK ${task.label} job=${task.jobId} out=${item.output_video_path || ''}`)
      continue
    }
    if (status === 'failed') {
      fail++
      log(`FAIL ${task.label} job=${task.jobId} ${item.error_msg || ''}`)
      continue
    }
    if (Date.now() - task.startedAt > JOB_TIMEOUT_MS) {
      fail++
      log(`TIMEOUT ${task.label} job=${task.jobId} last=${status}`)
      continue
    }
    log(`POLL ${task.label} job=${task.jobId} ${status} ${item.progress ?? 0}%`)
    still.push(task)
  }
  inflight.length = 0
  inflight.push(...still)
}

log(`erase-rest done ok=${ok} fail=${fail} leftover_queue=${queue.length} leftover_inflight=${inflight.length}`)
process.exit(fail ? 1 : 0)
