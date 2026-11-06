/**
 * 补提 10613 / 10615（及任何仍未成功的目标 ID）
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
const IDS = [10613, 10615]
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
function exec(conn, command, timeout = 400000) {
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
const token = await signUserToken({
  id: qiao.id, username: qiao.username,
  displayName: qiao.display_name || qiao.username, role: qiao.role || 'user',
})
console.log('user', qiao.username, 'credits', qiao.credits_balance)

// peek xyq session briefly
try {
  const meta = db.prepare("SELECT value FROM app_meta WHERE key LIKE '%xyq%' LIMIT 5").all()
  console.log('xyq meta keys sample', meta.length)
} catch {}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }
async function waitRateLimit() {
  const last = db.prepare(\`
    SELECT id, created_at, updated_at FROM video_generations
    WHERE user_id=? AND deleted_at IS NULL
    ORDER BY datetime(COALESCE(updated_at, created_at)) DESC LIMIT 1
  \`).get(qiao.id)
  const t = last?.updated_at || last?.created_at
  if (!t) return
  const wait = 70000 - (Date.now() - Date.parse(t))
  if (wait > 0) { console.log('wait', Math.ceil(wait/1000), 's'); await sleep(wait) }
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
  console.log('before', id, row?.status, (row?.error_msg||'').slice(0,120))
  if (!row) { results.push({id, ok:false, reason:'missing'}); continue }
  if (row.status === 'completed') { results.push({id, ok:true, skipped:true}); continue }

  if (['processing','pending','queued'].includes(row.status)) {
    db.prepare(\`UPDATE video_generations SET status='failed', error_msg=?, task_id=NULL, updated_at=? WHERE id=?\`)
      .run((row.error_msg||'') + ' | 换号重提前标记失败', new Date().toISOString(), id)
  }

  let payload = []
  try { payload = JSON.parse(row.reference_payload || '[]') } catch {}
  let imageUrls = []
  try { imageUrls = JSON.parse(row.reference_image_urls || '[]') } catch {}
  if (!imageUrls.length) imageUrls = payload.filter(p => p.type==='image' || p.role==='reference_image').map(p => p.url)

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
    reference_mode: 'multiple',
    reference_image_urls: imageUrls,
    content_refs: payload.length ? payload : imageUrls.map((url,i)=>({type:'image',role:'reference_image',url,index:i+1})),
    generate_audio: true,
    studio_submit_grace: true,
    reuse_generation_id: id,
  }
  console.log('reuse', id)
  const resp = await fetch('http://127.0.0.1:5679/api/v1/videos', {
    method: 'POST',
    headers: { Authorization: 'Bearer '+token, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  })
  const text = await resp.text()
  let json; try { json = JSON.parse(text) } catch { json = { raw: text } }
  console.log('http', resp.status, 'id', json?.data?.id, 'msg', json?.message || '', 'errdetail', JSON.stringify(json).slice(0,500))
  results.push({ id, http: resp.status, returned_id: json?.data?.id, same: Number(json?.data?.id)===id, message: json?.message, data_status: json?.data?.status })
  if (!resp.ok) {
    // one more wait+retry
    console.log('retry once after 90s')
    await sleep(90000)
    const resp2 = await fetch('http://127.0.0.1:5679/api/v1/videos', {
      method: 'POST',
      headers: { Authorization: 'Bearer '+token, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    })
    const text2 = await resp2.text()
    let json2; try { json2 = JSON.parse(text2) } catch { json2 = { raw: text2 } }
    console.log('retry http', resp2.status, 'id', json2?.data?.id, 'msg', json2?.message)
    results.push({ id, attempt:2, http: resp2.status, returned_id: json2?.data?.id, same: Number(json2?.data?.id)===id, message: json2?.message })
  }
}

// final status snapshot
const snap = db.prepare("SELECT id,status,substr(COALESCE(error_msg,''),1,160) err FROM video_generations WHERE id IN (10610,10611,10612,10613,10615) ORDER BY id").all()
fs.writeFileSync('/tmp/taxi10-ep28-reuse-rest.json', JSON.stringify({ results, snap }, null, 2))
console.log('SNAP', JSON.stringify(snap))
console.log('DONE', JSON.stringify(results))
`

fs.writeFileSync(path.join(deployDir, '_tmp_ep28_rest_remote.mjs'), remoteScript)
const conn = await connect()
try {
  await upload(conn, path.join(deployDir, '_tmp_ep28_rest_remote.mjs'), '/tmp/_ep28rest.mjs')
  console.log(await exec(conn, `cd ${APP}/backend && npx --yes tsx /tmp/_ep28rest.mjs`))
} finally {
  conn.end()
}
