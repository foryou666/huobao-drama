/**
 * 把本地已生成的第1集 4 条成片推到线上「请别叫醒我」，不重新生成。
 * 用法: node deploy/push-kongcheng-ep1-videos.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envPath = path.join(root, 'deploy', '.env')
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST,
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

const jsonPath = path.join(root, 'deploy', '_kongcheng_ep1_push.json')
const items = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 10000 })
  })
}

function exec(conn, command, { timeout = 600000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout after ${timeout}ms`))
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

function upload(conn, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const dir = path.posix.dirname(remotePath)
      sftp.mkdir(dir, { mode: 0o755 }, () => {
        sftp.fastPut(localPath, remotePath, (e) => {
          sftp.end()
          if (e) reject(e)
          else resolve()
        })
      })
    })
  })
}

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/static/videos ${APP_DIR}/data/static/thumbs/videos /tmp/kongcheng-ep1`)
  await upload(conn, jsonPath, '/tmp/kongcheng-ep1/items.json')
  for (const item of items) {
    const file = path.basename(item.local_path)
    const local = path.join(root, 'data', 'static', 'videos', file)
    const remote = `${APP_DIR}/data/static/videos/${file}`
    console.log('upload', file)
    await upload(conn, local, remote)
  }

  const insertPy = `/tmp/kongcheng-ep1/insert.py`
  const py = String.raw`import json, sqlite3, datetime
from pathlib import Path
APP = "/opt/hongguoduanju"
items = json.loads(Path("/tmp/kongcheng-ep1/items.json").read_text(encoding="utf-8"))
db = sqlite3.connect(f"{APP}/data/huobao_drama.db")
db.execute("PRAGMA busy_timeout=30000")
cur = db.cursor()
drama_id = 45
episode_id = 777
config_id = 19
user_id = 1
now = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
max_n = cur.execute("SELECT COALESCE(MAX(storyboard_number),0) FROM storyboards WHERE episode_id=? AND deleted_at IS NULL", (episode_id,)).fetchone()[0]
out = []
for i, item in enumerate(items):
    existing = cur.execute(
        "SELECT id FROM video_generations WHERE drama_id=? AND local_path=? AND deleted_at IS NULL",
        (drama_id, item["local_path"]),
    ).fetchone()
    if existing:
        out.append({"code": item["code"], "video_id": existing[0], "skipped": True})
        continue
    n = int(max_n) + i + 1
    cur.execute(
        """INSERT INTO storyboards (episode_id, storyboard_number, title, video_prompt, duration, video_url, status, clip_source, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'completed', 'video_studio', ?, ?)""",
        (episode_id, n, item["code"] + "｜通道片段", item["prompt"], item["duration"], item["local_path"], now, now),
    )
    sb_id = cur.lastrowid
    cur.execute(
        """INSERT INTO video_generations (
             storyboard_id, drama_id, provider, prompt, model, reference_mode, reference_image_urls, reference_payload,
             duration, resolution, aspect_ratio, video_url, local_path, status, task_id, config_id, user_id,
             width, height, created_at, updated_at, completed_at
           ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            sb_id, drama_id, item["provider"], item["prompt"], item["model"], item.get("reference_mode"),
            item.get("reference_image_urls"), item.get("reference_payload"), item["duration"], item["resolution"],
            item["aspect_ratio"], item["video_url"], item["local_path"], "completed", item.get("task_id"),
            config_id, user_id, item.get("width"), item.get("height"), now, now, now,
        ),
    )
    out.append({"code": item["code"], "video_id": cur.lastrowid, "storyboard_id": sb_id, "skipped": False})
db.commit()
print(json.dumps(out, ensure_ascii=False))
`
  await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const w = sftp.createWriteStream(insertPy)
      w.on('close', resolve)
      w.on('error', reject)
      w.end(py)
    })
  })
  console.log('\ninsert db')
  await exec(conn, `python3 ${insertPy}`)

  console.log('\nposters')
  await exec(conn, `cd ${APP_DIR}/data/static && for f in videos/4b5b99fa-0151-4891-b30b-8ca4ceb876ed.mp4 videos/91bf6cd2-64b5-481e-b0b7-f2c6acb27722.mp4 videos/e49653c2-8503-409b-84fb-d9ff0aa41239.mp4 videos/6f8a32f8-1f88-483e-a176-4135515637dc.mp4; do
    base=\$(basename "\$f" .mp4)
    mkdir -p thumbs/videos
    ffmpeg -y -ss 2 -i "\$f" -frames:v 1 -vf scale=640:-2 thumbs/videos/\${base}.webp >/tmp/kongcheng-ff.log 2>&1 || true
    ls -lh "\$f" thumbs/videos/\${base}.webp 2>/dev/null || true
  done`)

  const ossJs = `import 'dotenv/config'
import { trySyncStaticToOss } from './src/utils/oss-entity-sync.ts'
const files = [
  'static/videos/4b5b99fa-0151-4891-b30b-8ca4ceb876ed.mp4',
  'static/videos/91bf6cd2-64b5-481e-b0b7-f2c6acb27722.mp4',
  'static/videos/e49653c2-8503-409b-84fb-d9ff0aa41239.mp4',
  'static/videos/6f8a32f8-1f88-483e-a176-4135515637dc.mp4',
]
for (const p of files) {
  const key = await trySyncStaticToOss(p, 45)
  console.log('oss', p, key)
}
`
  await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const w = sftp.createWriteStream(`${APP_DIR}/backend/scripts/_tmp_oss_kongcheng.ts`)
      w.on('close', resolve)
      w.on('error', reject)
      w.end(ossJs)
    })
  })
  console.log('\noss sync')
  await exec(conn, `cd ${APP_DIR}/backend && npx tsx scripts/_tmp_oss_kongcheng.ts`, { timeout: 300000 })
  await exec(conn, `rm -f ${APP_DIR}/backend/scripts/_tmp_oss_kongcheng.ts`)
  console.log('\ndone')
} finally {
  conn.end()
}
