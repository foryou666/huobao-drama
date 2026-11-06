/**
 * 将纯光影图 #3855–3862 作为道具挂入短剧 #35 资产库。
 * 用法: node deploy/attach-light-as-props.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const text = fs.readFileSync(path.join(root, 'deploy', '.env')).toString('latin1')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const DRAMA_ID = 35
const LOCAL_OUT = path.join(root, 'backend/scripts/_animal_light_props_result.json')

const ITEMS = [
  { image_id: 3855, name: '光影参考·纯光效-01' },
  { image_id: 3856, name: '光影参考·纯光效-02' },
  { image_id: 3857, name: '光影参考·纯光效-03' },
  { image_id: 3858, name: '光影参考·纯光效-04' },
  { image_id: 3859, name: '光影参考·纯光效-05' },
  { image_id: 3860, name: '光影参考·纯光效-06' },
  { image_id: 3861, name: '光影参考·纯光效-07' },
  { image_id: 3862, name: '光影参考·纯光效-08' },
]

const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function connect() {
  if (!cfg.password) throw new Error('缺少 DEPLOY_SSH_PASSWORD')
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 30000 })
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
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

function uploadFile(conn, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const remoteDir = path.posix.dirname(remotePath)
      sftp.mkdir(remoteDir, { mode: 0o755 }, () => {
        sftp.fastPut(localPath, remotePath, (e) => {
          sftp.end()
          if (e) reject(e)
          else resolve()
        })
      })
    })
  })
}

function downloadFile(conn, remotePath, localPath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      fs.mkdirSync(path.dirname(localPath), { recursive: true })
      sftp.fastGet(remotePath, localPath, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

const remoteScript = `import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = ${JSON.stringify(APP_DIR)}
const DRAMA_ID = ${DRAMA_ID}
const ITEMS = ${JSON.stringify(ITEMS)}
const OUT = '/tmp/animal-light-props-result.json'
const OLD_ASSET_IDS = [10711,10712,10713,10714,10715,10716,10717,10718]

process.chdir(path.join(APP, 'backend'))

function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\\r?\\n/)) {
    const m = line.match(/^\\s*([A-Za-z_][A-Za-z0-9_]*)\\s*=\\s*(.*)$/)
    if (!m) continue
    const k = m[1]
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(k in process.env) || !String(process.env[k] || '').trim()) process.env[k] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))
loadEnvFile(path.join(APP, 'deploy/.env'))

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)

const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')

const drama = db.prepare('SELECT id, title FROM dramas WHERE id=?').get(DRAMA_ID)
if (!drama) throw new Error('项目不存在: ' + DRAMA_ID)
console.log('drama', drama.id, drama.title)
console.log('admin', admin.username)

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

const results = []
for (const item of ITEMS) {
  const body = {
    entity_type: 'prop',
    drama_id: DRAMA_ID,
    create_entity: {
      name: item.name,
      description: '纯光影参考道具：去场景/去宠物后仅保留霓虹光带与粒子，供视频生成光影参考',
    },
    group_id: 'hero',
    group_label: '主图',
    set_as_default: true,
  }
  const resp = await fetch('http://127.0.0.1:5679/api/v1/images/' + item.image_id + '/attach', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  })
  const json = await resp.json().catch(() => ({}))
  const data = json?.data || {}
  console.log('attach', item.name, 'image', item.image_id, '-> prop', data.entity_id, 'ok', resp.ok, json?.message || '')
  results.push({
    ...item,
    http_status: resp.status,
    ok: resp.ok && Number(json?.code) < 400,
    prop_id: data.entity_id,
    created_entity: data.created_entity,
    message: json?.message || null,
    data,
  })
}

// 软删先前登记的 reference 资产，避免资产库重复
const ts = new Date().toISOString()
const soft = db.prepare('UPDATE assets SET deleted_at=?, updated_at=? WHERE id=? AND deleted_at IS NULL')
let softDeleted = 0
for (const id of OLD_ASSET_IDS) {
  const info = soft.run(ts, ts, id)
  softDeleted += info.changes
}
console.log('soft-deleted old reference assets', softDeleted)

const props = db.prepare(\`
  SELECT id, name, image_url, local_path FROM props
  WHERE drama_id=? AND deleted_at IS NULL AND name LIKE '光影参考·纯光效-%'
  ORDER BY id
\`).all(DRAMA_ID)

const assets = db.prepare(\`
  SELECT id, name, type, source_type, source_id, url, local_path FROM assets
  WHERE drama_id=? AND deleted_at IS NULL AND name LIKE '光影参考·纯光效%'
  ORDER BY id
\`).all(DRAMA_ID)

fs.writeFileSync(OUT, JSON.stringify({ ok: true, drama, results, props, assets, softDeleted }, null, 2))
console.log('DONE props', props.length, 'assets', assets.length)
`

const conn = await connect()
try {
  const remoteJs = `${APP_DIR}/backend/scripts/_attach_light_as_props.mjs`
  const localTmp = path.join(root, 'backend/scripts/_attach_light_as_props_remote.mjs')
  fs.writeFileSync(localTmp, remoteScript)
  await exec(conn, `mkdir -p ${APP_DIR}/backend/scripts`)
  await uploadFile(conn, localTmp, remoteJs)
  await exec(conn, `cd ${APP_DIR}/backend && npx --yes tsx ${remoteJs}`, { timeout: 180000 })
  await downloadFile(conn, '/tmp/animal-light-props-result.json', LOCAL_OUT)
  await exec(conn, `rm -f ${remoteJs}`)
  console.log('\\n==== RESULT ====')
  console.log(fs.readFileSync(LOCAL_OUT, 'utf8'))
} finally {
  conn.end()
}
