/**
 * 按任务 ID 下载成片到 Z:\听不懂人话的空乘\素材\{集数}-{id}.mp4
 * 用法: node deploy/download-kongcheng-ids.mjs 10007 10008 10009 [--episode=26]
 * 若未传 --episode，从 prompt 分镜编号推断；也可强制 episode。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy/.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const DEST = process.env.KONGCHENG_DL_DEST || 'Z:\\听不懂人话的空乘\\素材'
const forceEp = (() => {
  const a = process.argv.find((x) => x.startsWith('--episode='))
  return a ? Number(a.split('=')[1]) : null
})()
const ids = process.argv.slice(2).map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0)
if (!ids.length) {
  console.error('usage: node deploy/download-kongcheng-ids.mjs <id...> [--episode=N]')
  process.exit(1)
}

fs.mkdirSync(DEST, { recursive: true })

const sshCfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
  readyTimeout: 120000,
  keepaliveInterval: 15000,
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect(sshCfg)
  })
}
function exec(conn, command) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = '', stderr = ''
      stream.on('data', (d) => (stdout += d))
      stream.stderr.on('data', (d) => (stderr += d))
      stream.on('close', (code) => {
        if (code === 0) resolve(stdout)
        else reject(new Error(stderr || stdout || `exit ${code}`))
      })
    })
  })
}
function sftpOf(conn) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => (err ? reject(err) : resolve(sftp)))
  })
}

const conn = await connect()
try {
  const idList = ids.join(',')
  const forceEpPy = forceEp == null ? 'None' : String(forceEp)
  const raw = await exec(
    conn,
    `python3 - <<'PY'
import sqlite3, json, re
db=sqlite3.connect('${APP}/data/huobao_drama.db')
db.row_factory=sqlite3.Row
out=[]
force_ep=${forceEpPy}
# discover erase table columns if any
erase_cols=set()
try:
  erase_cols={r[1] for r in db.execute("PRAGMA table_info(video_upscale_jobs)").fetchall()}
except Exception:
  pass
for id in [${idList}]:
  r=db.execute('SELECT id,status,video_url,local_path,prompt FROM video_generations WHERE id=?', (id,)).fetchone()
  if not r:
    out.append({'id':id,'error':'missing'})
    continue
  src=''
  kind='raw'
  if erase_cols:
    path_col='result_path' if 'result_path' in erase_cols else ('output_path' if 'output_path' in erase_cols else None)
    url_col='result_url' if 'result_url' in erase_cols else ('output_url' if 'output_url' in erase_cols else None)
    cols=','.join([c for c in [path_col,url_col,'status'] if c])
    if cols:
      u=db.execute(f"""
        SELECT {cols} FROM video_upscale_jobs
        WHERE video_generation_id=? AND status='completed'
        ORDER BY id DESC LIMIT 1
      """, (id,)).fetchone()
      if u:
        p=(u[path_col] if path_col else '') or ''
        uu=(u[url_col] if url_col else '') or ''
        if p or uu:
          src=p or uu
          kind='erased'
  if not src:
    src=r['local_path'] or r['video_url'] or ''
  ep=force_ep
  if ep is None:
    m=re.search(r'\\[分镜编号\\]：(\\d+)-', r['prompt'] or '')
    ep=int(m.group(1)) if m else 0
  out.append({'id':r['id'],'status':r['status'],'episode':ep,'source':src,'kind':kind})
print(json.dumps(out, ensure_ascii=False))
PY`,
  )
  const items = JSON.parse(raw.trim().split('\n').pop())
  console.log('items', items)
  const sftp = await sftpOf(conn)
  for (const item of items) {
    if (item.error) {
      console.log('skip', item)
      continue
    }
    if (item.status !== 'completed') {
      console.log('not ready', item.id, item.status)
      continue
    }
    let src = String(item.source || '')
    if (!src) {
      console.log('no source', item.id)
      continue
    }
    // normalize remote path
    let remote = src
    if (/^https?:\/\//i.test(src)) {
      // download via curl on server to tmp then sftp
      const tmp = `${APP}/data/tmp/dl-${item.id}.mp4`
      await exec(conn, `curl -fsSL -o ${tmp} '${src.replace(/'/g, `'\\''`)}' && ls -la ${tmp}`)
      remote = tmp
    } else {
      remote = src.replace(/^\/+/, '')
      if (remote.startsWith('static/')) remote = path.posix.join(APP, 'data', remote)
      else if (remote.startsWith('data/')) remote = path.posix.join(APP, remote)
      else if (!remote.startsWith('/')) remote = path.posix.join(APP, 'data', remote)
    }
    const name = `${item.episode}-${item.id}.mp4`
    const local = path.join(DEST, name)
    await new Promise((resolve, reject) => {
      sftp.fastGet(remote, local, (err) => {
        if (err) return reject(err)
        const size = fs.statSync(local).size
        console.log('ok', name, size, item.kind)
        resolve()
      })
    })
  }
  try {
    sftp.end()
  } catch {}
} finally {
  conn.end()
}
console.log('DEST', DEST)
