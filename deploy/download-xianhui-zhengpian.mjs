/**
 * 下载《贤惠女人》1-60 集正片到本地 全集正片/{集数}-{任务id}.mp4
 * 每个镜头取最新成功条；C08 镜头优先纠错后的新任务。
 * 用法: node deploy/download-xianhui-zhengpian.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envPath = path.join(root, 'deploy', '.env')
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/)
    if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
  }
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const OUT_DIR = path.join(root, '全集正片')
const MANIFEST_REMOTE = `${APP_DIR}/data/tmp/xianhui-zhengpian-manifest.json`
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
    conn.connect({ ...cfg, readyTimeout: 30000, keepaliveInterval: 15000 })
  })
}

function exec(conn, command, { timeout = 120000 } = {}) {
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
      stream.on('data', (d) => { stdout += d.toString() })
      stream.stderr.on('data', (d) => { stderr += d.toString() })
    })
  })
}

function openSftp(conn) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => (err ? reject(err) : resolve(sftp)))
  })
}

function sftpStat(sftp, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.stat(remotePath.replace(/\\/g, '/'), (err, stats) => {
      if (err) reject(err)
      else resolve(stats)
    })
  })
}

function sftpGet(sftp, remotePath, localPath) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(localPath), { recursive: true })
    const tmp = `${localPath}.part`
    sftp.fastGet(remotePath.replace(/\\/g, '/'), tmp, (err) => {
      if (err) {
        try { fs.unlinkSync(tmp) } catch {}
        reject(err)
      } else {
        fs.renameSync(tmp, localPath)
        resolve(localPath)
      }
    })
  })
}

const conn = await connect()
const sftp = await openSftp(conn)
try {
  const { stdout } = await exec(conn, `
python3 - <<'PY'
import json, os, re, sqlite3
from collections import defaultdict
APP='/opt/hongguoduanju'
shots=json.load(open(APP+'/data/tmp/xianhui-full-shots.json',encoding='utf-8'))
c08_ids=set()
c08p=APP+'/data/tmp/xianhui-c08-fix-spark-jobs.json'
if os.path.exists(c08p):
    d=json.load(open(c08p,encoding='utf-8'))
    for x in d.get('submitted') or []:
        if x.get('id'): c08_ids.add(int(x['id']))
c=sqlite3.connect(APP+'/data/huobao_drama.db')
c.row_factory=sqlite3.Row
rows=c.execute('''
  SELECT v.id, v.status, v.local_path, v.video_url, v.prompt
  FROM video_generations v
  WHERE v.drama_id=46 AND v.status='completed'
    AND (v.deleted_at IS NULL OR v.deleted_at='')
    AND v.local_path IS NOT NULL AND v.local_path!=''
''').fetchall()
by_code=defaultdict(list)
for r in rows:
    m=re.search(r'：([A-Z0-9-]+)｜', r['prompt'] or '')
    if not m: continue
    by_code[m.group(1)].append(r)
BLOCKED={'C01','C34','C40'}
need=[]
for ep in shots.get('episodes') or []:
    for sh in ep.get('shots') or []:
        beats=sh.get('beats') or []
        has_line=any(str((b or [None]*8)[7] or '').strip() for b in beats)
        if not has_line: continue
        assets=sh.get('assets') or []
        if any(a in BLOCKED for a in assets): continue
        need.append((sh['code'], int(ep['number']), 'C08' in assets, sh.get('title') or ''))
files=[]; missing=[]
for code, ep, is_c08, title in need:
    vids=by_code.get(code) or []
    pick=None
    if is_c08:
        hit=[v for v in vids if int(v['id']) in c08_ids]
        if hit: pick=max(hit, key=lambda v: int(v['id']))
    if pick is None and vids:
        pick=max(vids, key=lambda v: int(v['id']))
    if not pick:
        missing.append({'code': code, 'episode': ep, 'title': title, 'reason': 'no_completed'})
        continue
    rel=str(pick['local_path']).lstrip('/')
    if not rel.startswith('static/'):
        rel='static/'+rel.replace('static/','')
    remote=os.path.join(APP, 'data', rel).replace('\\\\','/')
    if not os.path.isfile(remote):
        missing.append({'code': code, 'episode': ep, 'title': title, 'id': pick['id'], 'reason': 'file_missing', 'remote': remote})
        continue
    name=f"{ep}-{pick['id']}.mp4"
    files.append({
        'code': code, 'episode': ep, 'id': pick['id'], 'title': title,
        'name': name, 'remote': remote, 'size': os.path.getsize(remote),
    })
out={
    'need': len(need),
    'files': files,
    'missing': missing,
    'total_bytes': sum(f['size'] for f in files),
}
open('${MANIFEST_REMOTE}','w',encoding='utf-8').write(json.dumps(out, ensure_ascii=False, indent=2))
print(json.dumps({
    'need': out['need'], 'ok': len(files), 'missing': len(missing),
    'total_bytes': out['total_bytes'],
    'missing_items': missing,
}, ensure_ascii=False))
PY
  `)
  const summary = JSON.parse(stdout.trim().split('\n').filter(Boolean).pop())
  console.log('manifest', summary)
  const localManifest = path.join(OUT_DIR, '_manifest.json')
  fs.mkdirSync(OUT_DIR, { recursive: true })
  await sftpGet(sftp, MANIFEST_REMOTE, localManifest)
  const manifest = JSON.parse(fs.readFileSync(localManifest, 'utf8'))
  const files = manifest.files || []
  let skipped = 0
  let downloaded = 0
  let failed = []
  const concurrency = 4
  let i = 0
  async function worker() {
    while (i < files.length) {
      const item = files[i++]
      const dest = path.join(OUT_DIR, item.name)
      try {
        if (fs.existsSync(dest) && fs.statSync(dest).size > 1024 * 1024) {
          skipped += 1
          if (skipped % 40 === 0) {
            console.log(`skip ${item.name} (${skipped} skipped, ${downloaded} new, ${i}/${files.length})`)
          }
          continue
        }
        console.log(`get ${item.name}  ${item.code}  ${(item.size / 1048576).toFixed(1)}MB  ${i}/${files.length}`)
        await sftpGet(sftp, item.remote, dest)
        const got = fs.statSync(dest).size
        if (got !== item.size) {
          throw new Error(`size mismatch ${got} != ${item.size}`)
        }
        downloaded += 1
      } catch (err) {
        failed.push({ ...item, error: String(err.message || err) })
        console.log('fail', item.name, err.message || err)
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  const missingPath = path.join(OUT_DIR, '_missing.txt')
  const missingLines = [
    ...(manifest.missing || []).map((m) => `${m.episode}-${m.code} ${m.title} ${m.reason}`),
    ...failed.map((f) => `${f.name} ${f.code} download_fail ${f.error}`),
  ]
  fs.writeFileSync(missingPath, missingLines.join('\n') + (missingLines.length ? '\n' : ''), 'utf8')
  console.log(JSON.stringify({
    dest: OUT_DIR,
    ok: files.length - failed.length,
    downloaded,
    skipped,
    failed: failed.length,
    missing_shots: (manifest.missing || []).length,
  }, null, 2))
} finally {
  try { sftp.end() } catch {}
  conn.end()
}
