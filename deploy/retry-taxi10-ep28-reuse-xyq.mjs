/**
 * 通道5 换号后：对未成功任务按原 video_generations.id 重提
 * 目标：10610(EP27) + 10611/10612/10613/10615(EP28)
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const IDS = [10610, 10611, 10612, 10613, 10615]
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 30000 })
  })
}
function exec(conn, command, timeout = 700000) {
  return new Promise((resolve, reject) => {
    let stdout = '', stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve(stdout) : reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d })
    })
  })
}
function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}

const remoteScript = `
import path from 'path'
import { createRequire } from 'module'
import { pathToFileURL } from 'url'
import fs from 'fs'

const APP = ${JSON.stringify(APP)}
const IDS = ${JSON.stringify(IDS)}
const require = createRequire(path.join(APP, 'backend/package.json'))
const Database = require('better-sqlite3')
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)

const qiao = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='qiao1'").get()
if (!qiao) throw new Error('qiao1 not found')
console.log('user', qiao.username, 'credits', qiao.credits_balance)

const token = await signUserToken({
  id: qiao.id,
  username: qiao.username,
  displayName: qiao.display_name || qiao.username,
  role: qiao.role || 'user',
})

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

async function waitRateLimit() {
  const last = db.prepare(\`
    SELECT id, created_at, updated_at FROM video_generations
    WHERE user_id=? AND deleted_at IS NULL
    ORDER BY datetime(COALESCE(updated_at, created_at)) DESC LIMIT 1
  \`).get(qiao.id)
  const t = last?.updated_at || last?.created_at
  if (!t) return
  const wait = 65000 - (Date.now() - Date.parse(t))
  if (wait > 0) {
    console.log('rate-limit wait', Math.ceil(wait/1000), 's')
    await sleep(wait)
  }
}

const results = []
for (const id of IDS) {
  const row = db.prepare(\`
    SELECT v.*, e.episode_number, e.id AS episode_id
    FROM video_generations v
    LEFT JOIN storyboards s ON s.id=v.storyboard_id
    LEFT JOIN episodes e ON e.id=s.episode_id
    WHERE v.id=?
  \`).get(id)

  if (!row) {
    results.push({ id, ok: false, reason: 'missing' })
    continue
  }
  if (row.status === 'completed') {
    console.log('SKIP completed', id)
    results.push({ id, ok: true, skipped: true, status: 'completed' })
    continue
  }

  // 卡住的 processing/pending 先标失败，才能 reuse 原 ID
  if (row.status === 'processing' || row.status === 'pending' || row.status === 'queued') {
    db.prepare(\`
      UPDATE video_generations
      SET status='failed',
          error_msg=COALESCE(error_msg,'') || ' | 人工标记失败以便换号后原ID重提',
          task_id=NULL,
          updated_at=?
      WHERE id=?
    \`).run(new Date().toISOString(), id)
    console.log('FORCE_FAIL', id, 'was', row.status)
  }

  let payload = []
  try { payload = JSON.parse(row.reference_payload || '[]') } catch {}
  let imageUrls = []
  try { imageUrls = JSON.parse(row.reference_image_urls || '[]') } catch {}
  if (!imageUrls.length) {
    imageUrls = payload.filter(p => p.type === 'image' || p.role === 'reference_image').map(p => p.url)
  }

  await waitRateLimit()

  const body = {
    xyq: true,
    provider: 'xyq_web',
    xyq_auto_session: true,
    model: row.model || 'xyq-video-seedance-2.0-fast',
    prompt: row.prompt,
    duration: Number(row.duration) || 15,
    aspect_ratio: row.aspect_ratio || '16:9',
    resolution: row.resolution || '480p',
    drama_id: row.drama_id,
    episode_id: row.episode_id,
    episode_number: row.episode_number,
    storyboard_id: row.storyboard_id,
    reference_mode: row.reference_mode || 'multiple',
    reference_image_urls: imageUrls,
    content_refs: payload.length ? payload : imageUrls.map((url, i) => ({ type: 'image', role: 'reference_image', url, index: i + 1 })),
    generate_audio: true,
    studio_submit_grace: true,
    reuse_generation_id: id,
  }

  console.log('reuse submit', id, 'ep', row.episode_number, 'imgs', imageUrls.length, 'prompt_len', (row.prompt || '').length)
  const resp = await fetch('http://127.0.0.1:5679/api/v1/videos', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  })
  const text = await resp.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text } }
  const newId = json?.data?.id
  const same = Number(newId) === Number(id)
  console.log('status', resp.status, 'returned_id', newId, 'same_id', same, 'msg', json?.message || json?.error || '')
  if (!resp.ok || json?.success === false) {
    console.error('FAILED body', text.slice(0, 2000))
    results.push({ id, ok: false, http: resp.status, json })
    break
  }
  results.push({
    id,
    ok: true,
    same_id: same,
    returned_id: newId,
    status: json?.data?.status,
    provider: json?.data?.provider,
    model: json?.data?.model,
  })
}

fs.writeFileSync('/tmp/taxi10-ep28-reuse-result.json', JSON.stringify({ user: qiao, results }, null, 2))
console.log('DONE', JSON.stringify(results))
`

const local = path.join(deployDir, '_tmp_taxi10_ep28_reuse_remote.mjs')
fs.writeFileSync(local, remoteScript)
const conn = await connect()
try {
  const remote = `${APP}/backend/scripts/_retry_taxi10_ep28_reuse_xyq.mjs`
  await upload(conn, local, remote)
  const out = await exec(conn, `cd ${APP}/backend && npx --yes tsx ${remote}`)
  console.log(out)
  const resultPath = path.join(deployDir, '_tmp_taxi10_ep28_reuse_result.json')
  await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastGet('/tmp/taxi10-ep28-reuse-result.json', resultPath, (e) => {
        sftp.end()
        e ? reject(e) : resolve()
      })
    })
  }).catch((e) => console.warn('get result', e.message))
  if (fs.existsSync(resultPath)) console.log(fs.readFileSync(resultPath, 'utf8'))
} finally {
  conn.end()
}
