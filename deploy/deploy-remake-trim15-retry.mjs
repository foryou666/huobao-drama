/**
 * 复刻：挂参考视频自动截前15秒；部署后重跑失败的 11443
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const raw = fs.readFileSync(path.join(deployDir, '.env'))
for (const line of raw.toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const svc = fs.readFileSync(path.join(root, 'backend/src/services/viral-remake.ts'), 'utf8')
const route = fs.readFileSync(path.join(root, 'backend/src/routes/viral-remake.ts'), 'utf8')
if (!svc.includes('SHORT_REMAKE_MAX_SEC = 15') || !svc.includes('ensureRemakeClipWithinLimit')) {
  console.error('服务层未改为 15 秒截取')
  process.exit(1)
}
if (!route.includes('ensureRemakeClipWithinLimit')) {
  console.error('路由未接入 ensureRemakeClipWithinLimit')
  process.exit(1)
}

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
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}

function exec(conn, command, { timeout = 900000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout ${timeout}`))
      }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({ stdout, stderr })
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

const RETRY_SCRIPT = `/**
 * 线上：截前15秒后重跑原 11443 素材
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.APP_DIR || '/opt/hongguoduanju'
process.chdir(path.join(APP, 'backend'))
function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\\r?\\n/)) {
    const m = line.match(/^\\s*([A-Za-z_][A-Za-z0-9_]*)\\s*=\\s*(.*)$/)
    if (!m) continue
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(m[1] in process.env) || !String(process.env[m[1]] || '').trim()) process.env[m[1]] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))
loadEnvFile(path.join(APP, 'deploy/.env'))

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role FROM users WHERE id=1").get()
  || db.prepare("SELECT id, username, display_name, role FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')
const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: admin.role || 'admin',
})
const API = 'http://127.0.0.1:5679/api/v1'
// 避开 60s 提交节流
const last = db.prepare('SELECT id, created_at FROM video_generations WHERE user_id=? ORDER BY id DESC LIMIT 1').get(admin.id)
if (last?.created_at) {
  const raw = String(last.created_at)
  const t = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T') + 'Z')
  const wait = Number.isFinite(t) ? t + 62000 - Date.now() : 0
  if (wait > 0) {
    console.log('wait_throttle_sec', Math.ceil(wait / 1000))
    await new Promise((r) => setTimeout(r, wait + 1000))
  }
}

const old = db.prepare('SELECT * FROM video_generations WHERE id=11443').get()
if (!old) throw new Error('11443 不存在')
const refs = JSON.parse(old.reference_image_urls || '[]')
const videoFromPayload = (() => {
  try {
    const payload = JSON.parse(old.reference_payload || '[]')
    const v = payload.find((x) => x?.type === 'video' && x?.url)
    return String(v?.url || '').replace(/^\\/+/, '')
  } catch { return '' }
})()
const source = String(old.image_url || videoFromPayload || '').replace(/^\\/+/, '')
if (!source) throw new Error('找不到原片路径')
const noteMatch = String(old.prompt || '').match(/用户补充说明（务必遵守）：([\\s\\S]*)$/)
const userNote = (noteMatch?.[1] || '@图片1 替换视频中女生，@图片2 替换视频中的背景。 去除视频中文字。').trim()

async function api(method, url, body) {
  const res = await fetch(API + url, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text } }
  if (!res.ok || json?.success === false) {
    throw new Error((json?.message || json?.error || text || res.status).toString())
  }
  return json.data || json
}

console.log('SOURCE', source)
console.log('IMGS', refs)
const prep = await api('POST', '/viral-remake/prepare', {
  video_path: source.startsWith('static/') ? source : 'static/' + source,
  title: '复刻重试·换人换背景',
})
console.log('PREP', {
  duration_sec: prep.duration_sec,
  mode_hint: prep.mode_hint,
  seg: prep.segments?.[0],
})
const seg = prep.segments?.[0]
if (!seg?.path) throw new Error('prepare 无片段')
const gen = await api('POST', '/viral-remake/generate', {
  video_path: seg.path,
  image_paths: refs.map((p) => String(p).replace(/^\\/+/, '')),
  image_labels: ['替换女生', '替换背景'],
  user_note: userNote,
  duration_sec: Math.min(15, Math.round(Number(seg.duration_sec) || 15)),
})
console.log('GEN', gen)
db.close()
`

const conn = await connect()
try {
  console.log('==> 上传后端')
  for (const rel of [
    'backend/src/services/viral-remake.ts',
    'backend/src/routes/viral-remake.ts',
    'backend/src/data/viral-remake-course-packs.ts',
    'backend/src/data/comic-course-curriculum.ts',
  ]) {
    const base = path.basename(rel)
    const tmp = `/tmp/${base}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }

  console.log('==> 写重试脚本并重启')
  await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const ws = sftp.createWriteStream('/tmp/_retry_remake_11443.mjs')
      ws.on('close', () => { sftp.end(); resolve() })
      ws.on('error', reject)
      ws.end(RETRY_SCRIPT)
    })
  })

  await exec(conn, `
    set +e
    systemctl restart hongguoduanju
    for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
      sleep 2
      curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
    done
    set -e
    systemctl is-active hongguoduanju
    grep -q 'SHORT_REMAKE_MAX_SEC = 15' ${APP}/backend/src/services/viral-remake.ts && echo TRIM15_OK
    META=$(curl -sS -m 8 http://127.0.0.1:5679/api/v1/viral-remake/meta)
    echo "$META" | grep -q '"short_max_sec":15' && echo META15_OK || echo "META=$META"
    curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
  `)

  console.log('==> 重跑 11443')
  await exec(conn, `cd ${APP}/backend && npx tsx /tmp/_retry_remake_11443.mjs`, { timeout: 180000 })
  console.log('\\n==> 已按 15 秒上限截取并重新提交生成')
} finally {
  conn.end()
}
