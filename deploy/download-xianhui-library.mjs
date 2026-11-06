/**
 * 把线上《我发誓做一个贤惠女人》资产库图片拉到
 * Z:\\我发誓做一个贤惠女人\\{角色,场景,道具}
 * node deploy/download-xianhui-library.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envPath = path.join(root, 'deploy', '.env')
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/)
    if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
  }
}

const DEST = process.env.XIANHUI_LIB_DEST || 'Z:\\我发誓做一个贤惠女人'
const STAGE = '/tmp/xianhui-library-pack'
const ZIP_REMOTE = '/tmp/xianhui-library.zip'
const ZIP_LOCAL = path.join(root, 'data', 'tmp', 'xianhui-library.zip')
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

function exec(conn, command, { timeout = 180000 } = {}) {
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

function downloadFile(conn, remotePath, localPath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      fs.mkdirSync(path.dirname(localPath), { recursive: true })
      sftp.fastGet(remotePath.replace(/\\/g, '/'), localPath, (getErr) => {
        sftp.end()
        if (getErr) reject(getErr)
        else resolve(localPath)
      })
    })
  })
}

function countTree(dir) {
  let n = 0
  if (!fs.existsSync(dir)) return 0
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name)
    const st = fs.statSync(p)
    if (st.isDirectory()) n += countTree(p)
    else if (/\.(png|jpe?g|webp|gif)$/i.test(name)) n += 1
  }
  return n
}

const remotePy = String.raw`
import json, os, re, shutil, sqlite3, urllib.request
APP='/opt/hongguoduanju'
STAGE='/tmp/xianhui-library-pack'
shutil.rmtree(STAGE, ignore_errors=True)
for sub in ('角色','场景','道具'):
    os.makedirs(os.path.join(STAGE, sub), exist_ok=True)

def safe(s, fallback='未命名'):
    s=str(s or '').strip() or fallback
    s=re.sub(r'[<>:"/\\|?*]', '_', s)
    s=re.sub(r'\s+', ' ', s).strip(' .')
    return s[:80] or fallback

def ext_of(p):
    e=os.path.splitext(str(p).split('?')[0])[1].lower()
    return e if e in ('.png','.jpg','.jpeg','.webp','.gif') else '.png'

def parse_ref(raw):
    if not raw: return []
    try:
        v=json.loads(raw)
    except Exception:
        return []
    if isinstance(v, list): return v
    if isinstance(v, dict): return [v]
    return []

def local_candidates(u):
    u=str(u or '').strip()
    if not u: return []
    if u.startswith('http://') or u.startswith('https://'):
        m=re.search(r'/(static/[^?#]+)', u)
        if m:
            return [os.path.join(APP, 'data', m.group(1))]
        return []
    u=u.replace('\\','/').lstrip('/')
    out=[]
    if u.startswith('static/'):
        out.append(os.path.join(APP, 'data', u))
    elif u.startswith('data/'):
        out.append(os.path.join(APP, u))
    else:
        out.append(os.path.join(APP, 'data', 'static', u.replace('static/','')))
        out.append(os.path.join(APP, 'data', u))
    return out

def abs_path(u):
    for p in local_candidates(u):
        if p and os.path.isfile(p):
            return p
    return ''

def download_url(u, dest):
    u=str(u or '').strip()
    if not (u.startswith('http://') or u.startswith('https://')):
        return False
    try:
        urllib.request.urlretrieve(u, dest)
        return os.path.isfile(dest) and os.path.getsize(dest) > 200
    except Exception:
        return False

def collect_items(raw, extras=None):
    items=[]
    seen=set()
    def add(url, label):
        u=str(url or '').strip()
        if not u: return
        key=u.split('?')[0]
        if key in seen: return
        seen.add(key)
        items.append({'url': u, 'label': label or '图'})
    for x in extras or []:
        add(x[0], x[1])
    for o in parse_ref(raw):
        if isinstance(o, str):
            add(o, '')
            continue
        if not isinstance(o, dict):
            continue
        oid=str(o.get('outfit_id') or o.get('group_id') or o.get('id') or '').strip()
        lab=str(o.get('label') or o.get('group_label') or oid or '造型')
        prefix=((oid+'-') if oid else '')+lab
        add(o.get('url') or o.get('image_url') or o.get('local_path'), prefix)
        for i, cand in enumerate(o.get('candidates') or [], 1):
            if isinstance(cand, dict):
                cl=str(cand.get('label') or cand.get('id') or f'候选{i}')
                add(cand.get('url') or cand.get('image_url') or cand.get('local_path'), prefix+'-'+cl)
            elif isinstance(cand, str):
                add(cand, prefix+f'-候选{i}')
        for i, var in enumerate(o.get('variants') or [], 1):
            if isinstance(var, dict):
                vl=str(var.get('label') or var.get('id') or f'变体{i}')
                add(var.get('url') or var.get('image_url') or var.get('local_path'), prefix+'-'+vl)
            elif isinstance(var, str):
                add(var, prefix+f'-变体{i}')
    return items

copied=[]; missing=[]
used_src=set()

def add_file(kind, folder, filename, url):
    src=abs_path(url)
    dest_dir=os.path.join(STAGE, kind, folder) if folder else os.path.join(STAGE, kind)
    os.makedirs(dest_dir, exist_ok=True)
    dest=os.path.join(dest_dir, filename)
    base, ext=os.path.splitext(dest)
    n=2
    while os.path.exists(dest):
        dest=f'{base}-{n}{ext}'
        n+=1
    if src:
        key=os.path.realpath(src)
        if key in used_src:
            return
        used_src.add(key)
        shutil.copy2(src, dest)
    else:
        tmp=dest+'.part'
        if download_url(url, tmp):
            os.replace(tmp, dest)
        else:
            if os.path.exists(tmp):
                os.remove(tmp)
            missing.append({'kind': kind, 'name': filename, 'url': url})
            return
    copied.append({'kind': kind, 'rel': os.path.relpath(dest, STAGE).replace('\\','/'), 'src': src or url, 'size': os.path.getsize(dest)})

c=sqlite3.connect(APP+'/data/huobao_drama.db')
c.row_factory=sqlite3.Row
did=c.execute("SELECT id FROM dramas WHERE title LIKE '%贤惠女人%' AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1").fetchone()[0]

for r in c.execute("SELECT id,name,image_url,local_path,reference_images FROM characters WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id", (did,)):
    name=safe(r['name'])
    items=collect_items(r['reference_images'], [(r['local_path'], '主图'), (r['image_url'], '主图')])
    if not items:
        missing.append({'kind':'角色','name':name,'url':''})
        continue
    for it in items:
        add_file('角色', name, safe(it['label'] or name)+ext_of(it['url']), it['url'])

for r in c.execute("SELECT id,location,image_url,local_path,reference_images FROM scenes WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id", (did,)):
    loc=safe(r['location'] or f"场景{r['id']}")
    items=collect_items(r['reference_images'], [(r['local_path'], loc), (r['image_url'], loc)])
    if not items:
        missing.append({'kind':'场景','name':loc,'url':''})
        continue
    for it in items:
        add_file('场景', '', safe(it['label'] or loc)+ext_of(it['url']), it['url'])

for r in c.execute("SELECT id,name,image_url,local_path,reference_images FROM props WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id", (did,)):
    nm=safe(r['name'] or f"道具{r['id']}")
    items=collect_items(r['reference_images'], [(r['local_path'], nm), (r['image_url'], nm)])
    if not items:
        missing.append({'kind':'道具','name':nm,'url':''})
        continue
    for it in items:
        add_file('道具', '', safe(it['label'] or nm)+ext_of(it['url']), it['url'])

open(os.path.join(STAGE,'_manifest.json'),'w',encoding='utf-8').write(json.dumps({
    'drama_id': did,
    'copied': len(copied),
    'missing': missing,
    'files': copied,
}, ensure_ascii=False, indent=2))
print('PACK_JSON '+json.dumps({
    'copied': len(copied),
    'missing': len(missing),
    'bytes': sum(x['size'] for x in copied),
    'roles': len({x['rel'].split('/')[1] for x in copied if x['rel'].startswith('角色/')}),
    'missing_items': missing[:30],
}, ensure_ascii=False))
`

const conn = await connect()
try {
  console.log('pack on', cfg.host)
  const { stdout } = await exec(conn, `python3 - <<'PY'\n${remotePy}\nPY\npython3 - <<'PY'
import os, zipfile
stage='/tmp/xianhui-library-pack'
out='/tmp/xianhui-library.zip'
if os.path.exists(out):
    os.remove(out)
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_STORED, allowZip64=True) as zf:
    for root, dirs, files in os.walk(stage):
        dirs.sort()
        files.sort()
        for f in files:
            full=os.path.join(root, f)
            rel=os.path.relpath(full, stage).replace('\\\\','/')
            zf.write(full, rel)
print('ZIP_BYTES', os.path.getsize(out))
PY
ls -lh ${ZIP_REMOTE}`, { timeout: 300000 })
  const summaryLine = stdout.split(/\r?\n/).find((l) => l.includes('PACK_JSON '))
  if (summaryLine) console.log('pack', summaryLine.replace('PACK_JSON ', ''))
  else console.log(stdout.slice(-800))
  fs.mkdirSync(path.dirname(ZIP_LOCAL), { recursive: true })
  console.log('download zip...')
  await downloadFile(conn, ZIP_REMOTE, ZIP_LOCAL)
  console.log('zip local', fs.statSync(ZIP_LOCAL).size)
} finally {
  conn.end()
}

if (!fs.existsSync(DEST)) {
  throw new Error('目标盘不存在: ' + DEST)
}
for (const sub of ['角色', '场景', '道具']) {
  fs.mkdirSync(path.join(DEST, sub), { recursive: true })
}
console.log('extract to', DEST)
const pyExtract = `
import zipfile, os
src = r${JSON.stringify(ZIP_LOCAL)}
dest = r${JSON.stringify(DEST)}
os.makedirs(dest, exist_ok=True)
with zipfile.ZipFile(src) as zf:
    names = zf.namelist()
    zf.extractall(dest)
print('extracted', len(names))
`
const r = spawnSync('python', ['-c', pyExtract], { stdio: 'inherit', windowsHide: true })
if (r.status !== 0) throw new Error('zip extract exit ' + r.status)

const result = {
  dest: DEST,
  角色: countTree(path.join(DEST, '角色')),
  场景: countTree(path.join(DEST, '场景')),
  道具: countTree(path.join(DEST, '道具')),
}
console.log(JSON.stringify(result, null, 2))
try { fs.unlinkSync(ZIP_LOCAL) } catch {}
try { fs.unlinkSync(path.join(root, 'data', 'tmp', 'xianhui-library.tar')) } catch {}
