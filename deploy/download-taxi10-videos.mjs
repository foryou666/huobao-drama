/**
 * 《半夜打的10块只能开10码》(drama 52) 成片同步到本地
 * 命名：{集数}-{任务id}.mp4（与 视频素材 目录一致）
 *
 * 用法：
 *   node deploy/download-taxi10-videos.mjs              # 下载 id>10615 且未落地的 completed
 *   node deploy/download-taxi10-videos.mjs --after=10615
 *   node deploy/download-taxi10-videos.mjs --all         # 全剧已完成且缺本地文件的都补
 *
 * 环境：
 *   TAXI10_DL_DEST  默认 C:/lingjing/半夜打的10块只能开10码/视频素材
 *   TAXI10_AFTER_ID 默认 10615（--all 时忽略）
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
const DEST = process.env.TAXI10_DL_DEST || 'C:/lingjing/半夜打的10块只能开10码/视频素材'
const DRAMA_ID = 52
const args = process.argv.slice(2)
const ALL = args.includes('--all')
const afterArg = args.find((a) => a.startsWith('--after='))
const AFTER_ID = ALL
  ? 0
  : Number(afterArg?.split('=')[1] || process.env.TAXI10_AFTER_ID || 10615)

const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

fs.mkdirSync(DEST, { recursive: true })

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
  })
}

function exec(conn, command, timeout = 180000) {
  return new Promise((resolve, reject) => {
    let stdout = '', stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0 || code == null) resolve(stdout)
        else reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d })
    })
  })
}

function sftpOf(conn) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => (err ? reject(err) : resolve(sftp)))
  })
}

function remoteAbs(localPath) {
  const lp = String(localPath || '').replace(/\\/g, '/').replace(/^\/+/, '')
  if (!lp) return ''
  if (lp.startsWith('/')) return lp
  if (lp.startsWith('static/')) return path.posix.join(APP, 'data', lp)
  if (lp.startsWith('data/')) return path.posix.join(APP, lp)
  return path.posix.join(APP, 'data', lp)
}

function downloadOne(sftp, remote, local) {
  return new Promise((resolve, reject) => {
    sftp.fastGet(remote, local, (err) => (err ? reject(err) : resolve()))
  })
}

const remoteList = `
import path from 'path'
import { createRequire } from 'module'
const APP = ${JSON.stringify(APP)}
const DRAMA_ID = ${DRAMA_ID}
const AFTER_ID = ${AFTER_ID}
const require = createRequire(path.join(APP, 'backend/package.json'))
const Database = require('better-sqlite3')
const db = new Database(path.join(APP, 'data/huobao_drama.db'), { readonly: true })
const rows = db.prepare(\`
  SELECT v.id, v.status, v.local_path, v.video_url, v.provider,
         e.episode_number AS episode
  FROM video_generations v
  LEFT JOIN storyboards s ON s.id = v.storyboard_id
  LEFT JOIN episodes e ON e.id = s.episode_id
  WHERE v.drama_id = ?
    AND v.id > ?
    AND v.status = 'completed'
    AND v.local_path IS NOT NULL AND TRIM(v.local_path) != ''
    AND (v.deleted_at IS NULL OR v.deleted_at = '')
  ORDER BY v.id
\`).all(DRAMA_ID, AFTER_ID)
const pending = db.prepare(\`
  SELECT COUNT(*) AS n FROM video_generations
  WHERE drama_id=? AND id>? AND status IN ('pending','processing','queued')
    AND (deleted_at IS NULL OR deleted_at='')
\`).get(DRAMA_ID, AFTER_ID)
console.log(JSON.stringify({ rows, pending: pending?.n || 0 }))
`

const conn = await connect()
let ok = 0
let skip = 0
let fail = 0
let pending = 0
try {
  const remotePath = `${APP}/backend/scripts/_list_taxi10_dl.mjs`
  await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const ws = sftp.createWriteStream(remotePath)
      ws.on('close', () => { sftp.end(); resolve() })
      ws.on('error', reject)
      ws.end(remoteList)
    })
  })
  const out = await exec(conn, `cd ${APP}/backend && npx --yes tsx ${remotePath}`)
  const start = out.indexOf('{')
  if (start < 0) throw new Error('no json: ' + out.slice(0, 200))
  const { rows, pending: pend } = JSON.parse(out.slice(start))
  pending = Number(pend) || 0
  console.log(`[taxi10-dl] after=${AFTER_ID} completed=${rows.length} pending=${pending} dest=${DEST}`)

  const sftp = await sftpOf(conn)
  for (const r of rows) {
    const ep = Number(r.episode)
    if (!Number.isFinite(ep) || ep <= 0) {
      console.log('skip(no-ep)', r.id)
      fail++
      continue
    }
    const name = `${ep}-${r.id}.mp4`
    const local = path.join(DEST, name)
    if (fs.existsSync(local) && fs.statSync(local).size > 100000) {
      skip++
      continue
    }
    const remote = remoteAbs(r.local_path)
    try {
      console.log('dl', name, '<-', remote)
      await downloadOne(sftp, remote, local)
      const size = fs.statSync(local).size
      if (size < 1000) throw new Error('empty file')
      console.log('ok', name, size)
      ok++
    } catch (err) {
      console.error('fail', name, String(err.message || err).slice(0, 200))
      try { if (fs.existsSync(local)) fs.unlinkSync(local) } catch {}
      fail++
    }
  }
  sftp.end()
} finally {
  conn.end()
}

console.log(JSON.stringify({
  tag: 'TAXI10_DL_DONE',
  after: AFTER_ID,
  ok,
  skip,
  fail,
  pending,
  dest: DEST,
}))
process.exit(fail > 0 && ok === 0 ? 1 : 0)
