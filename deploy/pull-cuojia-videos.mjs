/**
 * 《错嫁有喜》成片逐条下载到 Z:\错嫁有喜\视频素材
 * 命名：集数-任务id.mp4（与已有规则一致）
 * 用法：
 *   node deploy/pull-cuojia-videos.mjs
 *   CUOJIA_EP_START=1 CUOJIA_EP_END=40 node deploy/pull-cuojia-videos.mjs
 *   CUOJIA_EP_START=41 CUOJIA_EP_END=80 node deploy/pull-cuojia-videos.mjs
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
const OUT_DIR = process.env.CUOJIA_OUT || 'Z:\\错嫁有喜\\视频素材'
const EP_START = Number(process.env.CUOJIA_EP_START || 1)
const EP_END = Number(process.env.CUOJIA_EP_END || 80)
const POLL_MS = Number(process.env.CUOJIA_PULL_POLL_MS || 45000)
const TAG = `[ep${EP_START}-${EP_END}]`

const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
  })
}

function exec(conn, command, { timeout = 180000 } = {}) {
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

function listRemoteQueue(conn) {
  return exec(conn, `python3 - <<'PY'
import sqlite3, os, json, re
APP="${APP.replace(/\\/g, '/')}"
ROOT=os.path.join(APP, "data")
EP_START=${EP_START}
EP_END=${EP_END}
db=sqlite3.connect(os.path.join(ROOT, "huobao_drama.db"))

def ep_of(prompt, joined_ep):
    if joined_ep:
        return int(joined_ep)
    p = prompt or ""
    for pat in (r"\\[分镜编号\\]：(\\d+)-", r"第(\\d+)集", r"（第(\\d+)集"):
        m = re.search(pat, p)
        if m:
            return int(m.group(1))
    return None

rows=db.execute("""
SELECT v.id, v.local_path, v.prompt, e.episode_number
FROM video_generations v
LEFT JOIN storyboards s ON s.id=v.storyboard_id
LEFT JOIN episodes e ON e.id=s.episode_id
WHERE v.drama_id=44
  AND (v.deleted_at IS NULL OR v.deleted_at='')
  AND v.status='completed'
ORDER BY v.id
""").fetchall()
out=[]
for vid, lp, prompt, joined_ep in rows:
    ep = ep_of(prompt, joined_ep)
    if ep is None or ep < EP_START or ep > EP_END:
        continue
    rel=str(lp or "").lstrip("/")
    if not rel:
        continue
    src=os.path.join(ROOT, rel)
    if not os.path.isfile(src):
        continue
    out.append({
        "id": vid,
        "ep": ep,
        "name": f"{ep}-{vid}.mp4",
        "remote": src,
        "size": os.path.getsize(src),
    })
print(json.dumps(out, ensure_ascii=False))
PY`)
}

function localHas(name, size) {
  const dest = path.join(OUT_DIR, name)
  if (!fs.existsSync(dest)) return false
  try {
    return fs.statSync(dest).size === size
  } catch {
    return false
  }
}

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true })

const statePath = path.join(OUT_DIR, `pull-state-${EP_START}-${EP_END}.json`)
let state = { downloaded: [], last_poll: null }
if (fs.existsSync(statePath)) {
  try { state = JSON.parse(fs.readFileSync(statePath, 'utf8')) } catch { /* ignore */ }
}
const doneIds = new Set(state.downloaded.map((x) => x.id))

console.log(TAG, 'start', OUT_DIR, `ep ${EP_START}-${EP_END}`, 'poll', POLL_MS + 'ms')

while (true) {
  let conn
  try {
    conn = await connect()
    const { stdout } = await listRemoteQueue(conn)
    const line = stdout.trim().split('\n').filter(Boolean).pop() || '[]'
    const queue = JSON.parse(line)
    const pending = queue.filter((f) => !doneIds.has(f.id) && !localHas(f.name, f.size))
    console.log(TAG, 'poll', new Date().toISOString(), 'remote', queue.length, 'pending', pending.length)

    if (!pending.length) {
      conn.end()
      await sleep(POLL_MS)
      continue
    }

    const sftp = await new Promise((resolve, reject) => {
      conn.sftp((err, s) => (err ? reject(err) : resolve(s)))
    })

    try {
      for (const f of pending) {
        const dest = path.join(OUT_DIR, f.name)
        try {
          if (localHas(f.name, f.size)) {
            console.log(TAG, 'SKIP', f.name)
            doneIds.add(f.id)
            state.downloaded.push({ ...f, skipped: true, at: new Date().toISOString() })
            fs.writeFileSync(statePath, JSON.stringify(state, null, 2))
            continue
          }
          // 半截文件先删掉再下
          if (fs.existsSync(dest)) {
            try { fs.unlinkSync(dest) } catch { /* ignore */ }
          }
          console.log(TAG, 'GET', f.name, (f.size / 1024 / 1024).toFixed(1) + 'MB')
          await sftpDownload(sftp, f.remote, dest)
          const got = fs.statSync(dest).size
          if (got !== f.size) {
            try { fs.unlinkSync(dest) } catch { /* ignore */ }
            throw new Error(`${f.name} size mismatch remote=${f.size} local=${got}`)
          }
          doneIds.add(f.id)
          state.downloaded.push({ ...f, local: dest, at: new Date().toISOString() })
          state.last_poll = new Date().toISOString()
          fs.writeFileSync(statePath, JSON.stringify(state, null, 2))
          console.log(TAG, 'OK', f.name)
        } catch (fileErr) {
          console.error(TAG, 'FILE_ERR', f.name, fileErr?.message || fileErr)
          // 单文件失败不退出整进程，稍后再试
          await sleep(3000)
        }
      }
    } finally {
      try { sftp.end() } catch { /* ignore */ }
    }
    try { conn.end() } catch { /* ignore */ }
  } catch (err) {
    console.error(TAG, 'ERR', err?.message || err)
    try { conn?.end() } catch { /* ignore */ }
    await sleep(Math.max(POLL_MS, 15000))
  }
}
