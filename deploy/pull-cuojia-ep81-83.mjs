/**
 * 下载《错嫁有喜》第81–83集新片到 Z:\错嫁有喜\视频素材
 * 命名：{集数}-{任务id}.mp4；有去字幕成片则优先下该版。
 * 用法：node deploy/pull-cuojia-ep81-83.mjs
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
const IDS = (process.env.CUOJIA_PULL_IDS || '9965-9977')
  .split(',')
  .flatMap((part) => {
    const m = part.trim().match(/^(\d+)-(\d+)$/)
    if (m) {
      const a = Number(m[1])
      const b = Number(m[2])
      return Array.from({ length: b - a + 1 }, (_, i) => a + i)
    }
    const n = Number(part.trim())
    return Number.isFinite(n) ? [n] : []
  })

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

function exec(conn, command, { timeout = 180000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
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

function remoteAbs(rel) {
  const raw = String(rel || '').replace(/^\/+/, '')
  if (!raw) return ''
  if (raw.startsWith('static/')) return path.posix.join(APP, 'data', raw)
  if (raw.startsWith('data/')) return path.posix.join(APP, raw)
  return path.posix.join(APP, 'data', raw)
}

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true })

const conn = await connect()
try {
  const idList = IDS.join(',')
  const { stdout } = await exec(conn, `python3 - <<'PY'
import sqlite3, os, json, re
APP="${APP.replace(/\\\\/g, '/')}"
ROOT=os.path.join(APP, "data")
ids=[${idList}]
erase_types=('runninghub_subtitle_erase','runninghub_volc_subtitle_erase_pro','funshion_subtitle_erase')
db=sqlite3.connect(os.path.join(ROOT, "huobao_drama.db"))

erase={}
for r in db.execute(f"""
  SELECT id, video_generation_id, output_video_path, instance_type
  FROM video_upscale_jobs
  WHERE status='completed'
    AND (deleted_at IS NULL OR deleted_at='')
    AND video_generation_id IN ({','.join('?'*len(ids))})
    AND instance_type IN ({','.join('?'*len(erase_types))})
    AND output_video_path IS NOT NULL AND output_video_path!=''
  ORDER BY id DESC
""", (*ids, *erase_types)):
  vg=int(r[1])
  if vg not in erase:
    erase[vg]={"job_id": r[0], "path": r[2], "type": r[3]}

def ep_of(prompt):
  p=prompt or ""
  m=re.search(r"\\[分镜编号\\]：(\\d+)-", p)
  if m: return int(m.group(1))
  m=re.search(r"第(\\d+)集", p)
  if m: return int(m.group(1))
  return None

def abs_of(rel):
  rel=(rel or "").lstrip("/")
  if not rel: return None
  if rel.startswith("static/"):
    p=os.path.join(ROOT, rel)
  elif rel.startswith("data/"):
    p=os.path.join(APP, rel)
  else:
    p=os.path.join(ROOT, rel)
  return p if os.path.isfile(p) else None

out=[]
for vid in ids:
  r=db.execute("SELECT id,status,local_path,prompt FROM video_generations WHERE id=?",(vid,)).fetchone()
  if not r or r[1]!='completed':
    out.append({"id": vid, "ok": False, "error": "not completed"})
    continue
  ep=ep_of(r[3])
  e=erase.get(vid)
  kind="original"
  src_rel=r[2]
  if e and e.get("path"):
    src_rel=e["path"]
    kind="erased"
  src=abs_of(src_rel)
  if not src:
    # fallback original
    src=abs_of(r[2])
    kind="original"
    src_rel=r[2]
  if not src:
    out.append({"id": vid, "ok": False, "error": "file missing", "rel": src_rel})
    continue
  out.append({
    "id": vid,
    "ok": True,
    "ep": ep,
    "name": f"{ep}-{vid}.mp4",
    "kind": kind,
    "remote": src,
    "rel": src_rel,
    "size": os.path.getsize(src),
    "erase_job_id": e["job_id"] if e and kind=="erased" else None,
  })
print(json.dumps(out, ensure_ascii=False))
PY`)

  const items = JSON.parse(stdout.trim().split('\n').filter(Boolean).pop() || '[]')
  console.log('queue', items.length, 'erased', items.filter((x) => x.kind === 'erased').length)

  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, s) => (err ? reject(err) : resolve(s)))
  })

  const summary = { ok: [], skip: [], fail: [] }
  try {
    for (const f of items) {
      if (!f.ok) {
        console.log('FAIL', f.id, f.error)
        summary.fail.push(f)
        continue
      }
      const dest = path.join(OUT_DIR, f.name)
      if (fs.existsSync(dest) && fs.statSync(dest).size === f.size) {
        console.log('SKIP', f.name, f.kind)
        summary.skip.push(f)
        continue
      }
      if (fs.existsSync(dest)) {
        try { fs.unlinkSync(dest) } catch { /* ignore */ }
      }
      console.log('GET', f.name, f.kind, (f.size / 1024 / 1024).toFixed(1) + 'MB')
      try {
        await sftpDownload(sftp, f.remote, dest)
        const got = fs.statSync(dest).size
        if (got !== f.size) {
          try { fs.unlinkSync(dest) } catch { /* ignore */ }
          throw new Error(`size mismatch remote=${f.size} local=${got}`)
        }
        console.log('OK', f.name, f.kind)
        summary.ok.push(f)
      } catch (err) {
        console.error('FILE_ERR', f.name, err?.message || err)
        summary.fail.push({ ...f, error: String(err?.message || err) })
      }
    }
  } finally {
    try { sftp.end() } catch { /* ignore */ }
  }

  const report = path.join(OUT_DIR, 'pull-ep81-83-report.json')
  fs.writeFileSync(report, JSON.stringify({
    at: new Date().toISOString(),
    out: OUT_DIR,
    ok: summary.ok.length,
    skip: summary.skip.length,
    fail: summary.fail.length,
    erased: [...summary.ok, ...summary.skip].filter((x) => x.kind === 'erased').map((x) => x.name),
    files: [...summary.ok, ...summary.skip].map((x) => ({ name: x.name, kind: x.kind, id: x.id })),
    fail_detail: summary.fail,
  }, null, 2))
  console.log('DONE', 'ok', summary.ok.length, 'skip', summary.skip.length, 'fail', summary.fail.length, 'report', report)
} finally {
  conn.end()
}
