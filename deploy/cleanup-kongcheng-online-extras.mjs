/**
 * 清理线上《请别叫醒我》中未在本次上传清单内的旧角色/场景，并删掉无图空资产。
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
const OUT = process.env.KONGCHENG_OUT || 'Z:\\听不懂人话的空乘'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function stem(f) { return path.basename(f, path.extname(f)) }
function parseScene(name) {
  const m = String(name).match(/^(.+)[·•](.+)$/)
  return m ? { location: m[1].trim(), time: m[2].trim() } : { location: name.trim(), time: '日' }
}

const keepChars = fs.readdirSync(path.join(OUT, '角色')).filter(f => /\.(png|jpe?g)$/i.test(f)).map(stem)
const keepScenes = fs.readdirSync(path.join(OUT, '场景')).filter(f => /\.(png|jpe?g)$/i.test(f)).map(f => parseScene(stem(f)))
const keepProps = fs.readdirSync(path.join(OUT, '道具')).filter(f => /\.(png|jpe?g)$/i.test(f)).map(stem)

const pack = { keepChars, keepScenes, keepProps }

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 30000 })
  })
}

function exec(conn, command) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = '', stderr = ''
      stream.on('close', (code) => code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr || stdout)))
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d })
    })
  })
}

function getSftp(conn) {
  return new Promise((resolve, reject) => conn.sftp((e, s) => e ? reject(e) : resolve(s)))
}

function uploadText(sftp, remotePath, text) {
  return new Promise((resolve, reject) => {
    const w = sftp.createWriteStream(remotePath)
    w.on('close', resolve)
    w.on('error', reject)
    w.end(Buffer.from(text, 'utf8'))
  })
}

const py = `
import json, sqlite3, datetime
from pathlib import Path
APP=${JSON.stringify(APP)}
pack=json.loads(Path('/tmp/kongcheng-z-assets/keep.json').read_text(encoding='utf-8'))
db=sqlite3.connect(f'{APP}/data/huobao_drama.db')
cur=db.cursor()
now=datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3]+'Z'
did=45
keep_chars=set(pack['keepChars'])
keep_scenes=set((s['location'], s['time']) for s in pack['keepScenes'])
keep_props=set(pack['keepProps'])
out={'soft_deleted_chars':[],'soft_deleted_scenes':[],'soft_deleted_props':[],'soft_deleted_assets':0}

for id,name in cur.execute('SELECT id,name FROM characters WHERE drama_id=? AND deleted_at IS NULL',(did,)):
    if name not in keep_chars:
        cur.execute('UPDATE characters SET deleted_at=?, updated_at=? WHERE id=?',(now,now,id))
        out['soft_deleted_chars'].append(name)

for id,loc,tm in cur.execute('SELECT id,location,time FROM scenes WHERE drama_id=? AND deleted_at IS NULL',(did,)):
    if (loc, tm or '') not in keep_scenes and (loc, tm) not in keep_scenes:
        cur.execute('UPDATE scenes SET deleted_at=?, updated_at=? WHERE id=?',(now,now,id))
        out['soft_deleted_scenes'].append(f'{loc}·{tm}')

for id,name in cur.execute('SELECT id,name FROM props WHERE drama_id=? AND deleted_at IS NULL',(did,)):
    if name not in keep_props:
        cur.execute('UPDATE props SET deleted_at=?, updated_at=? WHERE id=?',(now,now,id))
        out['soft_deleted_props'].append(name)

# soft-delete assets that point to deleted entities or have empty url and not in keep names
# also soft-delete assets whose name not in keep lists for character/scene/prop
keep_scene_names=set(f"{s['location']}（{s['time']}）" for s in pack['keepScenes']) | set(f"{s['location']}·{s['time']}" for s in pack['keepScenes']) | set(s['location'] for s in pack['keepScenes'])
for id,typ,name,url,lp in cur.execute('SELECT id,type,name,url,local_path FROM assets WHERE drama_id=? AND deleted_at IS NULL',(did,)):
    has=bool((url or lp or '').strip())
    drop=False
    if typ=='character' and name not in keep_chars: drop=True
    elif typ=='prop' and name not in keep_props: drop=True
    elif typ=='scene':
        ok=False
        for s in pack['keepScenes']:
            if name==s['location'] or name==f"{s['location']}（{s['time']}）" or name==f"{s['location']}·{s['time']}":
                ok=True; break
        if not ok: drop=True
    elif typ not in ('character','scene','prop','costume','voice','reference'):
        pass
    if drop:
        cur.execute('UPDATE assets SET deleted_at=?, updated_at=? WHERE id=?',(now,now,id))
        out['soft_deleted_assets']+=1

# re-count
out['after']={
  'chars': cur.execute('SELECT COUNT(*) FROM characters WHERE drama_id=? AND deleted_at IS NULL',(did,)).fetchone()[0],
  'scenes': cur.execute('SELECT COUNT(*) FROM scenes WHERE drama_id=? AND deleted_at IS NULL',(did,)).fetchone()[0],
  'props': cur.execute('SELECT COUNT(*) FROM props WHERE drama_id=? AND deleted_at IS NULL',(did,)).fetchone()[0],
  'assets': cur.execute('SELECT COUNT(*) FROM assets WHERE drama_id=? AND deleted_at IS NULL',(did,)).fetchone()[0],
}
db.commit()
print(json.dumps(out, ensure_ascii=False, indent=2))
`

const conn = await connect()
try {
  await exec(conn, 'mkdir -p /tmp/kongcheng-z-assets')
  const sftp = await getSftp(conn)
  try {
    await uploadText(sftp, '/tmp/kongcheng-z-assets/keep.json', JSON.stringify(pack, null, 2))
    await uploadText(sftp, '/tmp/kongcheng-z-assets/cleanup.py', py)
  } finally { sftp.end() }
  const { stdout } = await exec(conn, 'python3 /tmp/kongcheng-z-assets/cleanup.py')
  console.log(stdout)
} finally { conn.end() }
