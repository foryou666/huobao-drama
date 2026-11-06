/**
 * 将《错嫁有喜》前6集已完成成片按「集数-任务id.mp4」下载到 Z:\错嫁有喜\视频素材
 * 用法：node deploy/pull-cuojia-ep1-6.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy', '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const OUT_DIR = 'Z:\\错嫁有喜\\视频素材'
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
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
  })
}

function exec(conn, command, { timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout after ${timeout}ms`))
      }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({ stdout, stderr })
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d })
    })
  })
}

function sftpDownload(sftp, remotePath, localPath) {
  return new Promise((resolve, reject) => {
    sftp.fastGet(remotePath, localPath, (e) => (e ? reject(e) : resolve()))
  })
}

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true })

const conn = await connect()
try {
  await exec(conn, 'rm -rf /tmp/cuojia-ep1-6-named /tmp/cuojia-ep1-6-named.tgz')
  const { stdout } = await exec(conn, `python3 - <<'PY'
import sqlite3, os, json
APP="${APP}"
ROOT=os.path.join(APP, "data")
db=sqlite3.connect(os.path.join(ROOT, "huobao_drama.db"))
rows=db.execute("""
SELECT v.id, e.episode_number, v.local_path
FROM video_generations v
JOIN storyboards s ON s.id=v.storyboard_id
JOIN episodes e ON e.id=s.episode_id
WHERE v.drama_id=44 AND (v.deleted_at IS NULL OR v.deleted_at='')
  AND v.status='completed' AND e.episode_number BETWEEN 1 AND 6
  AND v.local_path IS NOT NULL AND v.local_path != ''
ORDER BY e.episode_number, v.id
""").fetchall()
out=[]
for vid, ep, lp in rows:
    rel=str(lp or "").lstrip("/")
    src=os.path.join(ROOT, rel)
    if not os.path.isfile(src):
        print("MISS", ep, vid, lp, file=__import__("sys").stderr)
        continue
    out.append({"id": vid, "ep": ep, "name": f"{ep}-{vid}.mp4", "remote": src, "size": os.path.getsize(src)})
print(json.dumps(out, ensure_ascii=False))
PY`)

  const files = JSON.parse(stdout.trim().split('\n').filter(Boolean).pop())
  console.log('待下载', files.length, '个，约', (files.reduce((s, f) => s + f.size, 0) / 1024 / 1024).toFixed(1), 'MB')
  console.log('目标', OUT_DIR)

  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, s) => (err ? reject(err) : resolve(s)))
  })

  const saved = []
  try {
    for (const f of files) {
      const dest = path.join(OUT_DIR, f.name)
      if (fs.existsSync(dest) && fs.statSync(dest).size === f.size) {
        console.log('SKIP', f.name, f.size)
        saved.push(f)
        continue
      }
      console.log('GET', f.name, (f.size / 1024 / 1024).toFixed(1) + 'MB')
      await sftpDownload(sftp, f.remote, dest)
      const got = fs.statSync(dest).size
      if (got !== f.size) throw new Error(`${f.name} size mismatch remote=${f.size} local=${got}`)
      saved.push({ ...f, local: dest })
    }
  } finally {
    sftp.end()
  }

  fs.writeFileSync(
    path.join(OUT_DIR, 'manifest.json'),
    JSON.stringify({ pulled_at: new Date().toISOString(), count: saved.length, files: saved }, null, 2),
  )
  console.log('DONE', saved.length, 'files ->', OUT_DIR)
} finally {
  conn.end()
}
