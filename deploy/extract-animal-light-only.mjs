/**
 * 用平台图片工作台：把 8 张「动物群光影参考」去场景/去宠物头像，只保留光影。
 * 以 admin 提交，挂到 drama 35。
 *
 * 用法: node deploy/extract-animal-light-only.mjs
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
const SRC_DIR = path.join(root, 'backend/scripts/_animal_light_src')
const LOCAL_OUT = path.join(root, 'backend/scripts/_animal_light_only_result.json')

const LIGHT_PROMPT = `@图片1是唯一参考图。

任务：只提取并重建这张参考图里的「光影特效」，彻底去掉一切实体内容。

必须删除（禁止出现）：
- 任何人物、人脸、手、身体
- 任何猫狗宠物头像/动物、毛发、眼睛、耳朵
- 任何室内外场景：客厅、厨房、沙发、茶几、窗户、城市夜景、地板、家具、建筑
- 任何道具、文字、UI、字幕、水印

必须保留并强化：
- 霓虹光带 / 能量丝带（青蓝、紫金、暖橙等原色倾向）
- 体积光、轮廓光、辉光、星尘粒子、光雾、光尘
- 高对比电影级光影氛围与冷暖对比
- 半透明光轨的流动感与层次

画面结果：纯黑或极深空背景上，只有抽象美丽的光影特效（像光效贴图 / VFX 光板），可直接当视频生成的光影参考，不会污染场景与角色。
横构图 16:9，高质量，干净，无噪点边框。`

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

function exec(conn, command, { timeout = 900000 } = {}) {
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

const files = fs.readdirSync(SRC_DIR).filter(f => f.endsWith('.png')).sort()
if (!files.length) throw new Error('没有 light-src-*.png')

const remoteScript = `import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'
import { randomUUID } from 'crypto'

const APP = ${JSON.stringify(APP_DIR)}
const DRAMA_ID = ${DRAMA_ID}
const PROMPT = ${JSON.stringify(LIGHT_PROMPT)}
const SRC_FILES = ${JSON.stringify(files)}
const OUT = '/tmp/animal-light-only-result.json'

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
const { saveUploadedFile } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/storage.ts')).href)

const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')
console.log('admin', JSON.stringify(admin))

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

async function savePng(srcPath) {
  const buf = fs.readFileSync(srcPath)
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  return saveUploadedFile(ab, 'uploads', 'animal-light-src-' + randomUUID().slice(0, 8) + '.png')
}

const submitted = []
for (let i = 0; i < SRC_FILES.length; i++) {
  const name = SRC_FILES[i]
  const src = path.join('/tmp/animal_light_src', name)
  const localPath = await savePng(src)
  console.log('uploaded', name, '->', localPath)

  const body = {
    studio: true,
    drama_id: DRAMA_ID,
    model: 'gpt-image-2',
    prompt: PROMPT,
    aspect_ratio: '16:9',
    resolution: '2k',
    reference_images: [localPath],
    quantity: 1,
  }

  const resp = await fetch('http://127.0.0.1:5679/api/v1/images', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  })
  const text = await resp.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text } }
  const data = json?.data
  const ids = Array.isArray(data?.items) && data.items.length
    ? data.items.map(d => d.id).filter(Boolean)
    : (data?.id ? [data.id] : [])
  console.log('create', name, 'status', resp.status, 'ids', ids.join(','))
  submitted.push({
    source: name,
    source_path: localPath,
    http_status: resp.status,
    ids,
    ok: resp.ok && Number(json?.code) < 400,
    error: json?.message || json?.error || null,
  })
  if (!resp.ok || Number(json?.code) >= 400) {
    console.error(JSON.stringify(json).slice(0, 800))
  }
}

// 轮询直到全部完成或超时
const allIds = submitted.flatMap(s => s.ids).filter(Boolean)
const deadline = Date.now() + 8 * 60 * 1000
const finals = {}
while (Date.now() < deadline) {
  let pending = 0
  for (const id of allIds) {
    if (finals[id]?.status === 'completed' || finals[id]?.status === 'failed') continue
    const r = await fetch('http://127.0.0.1:5679/api/v1/images/' + id, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    })
    const j = await r.json().catch(() => ({}))
    const row = j?.data || j
    finals[id] = {
      id,
      status: row?.status,
      local_path: row?.local_path || row?.localPath,
      image_url: row?.image_url || row?.imageUrl,
      error: row?.error_msg || row?.errorMsg || null,
    }
    if (row?.status !== 'completed' && row?.status !== 'failed') pending++
    else console.log('image', id, row?.status, row?.local_path || row?.image_url || '')
  }
  if (!pending) break
  await new Promise(r => setTimeout(r, 5000))
}

// 把完成的纯光影图登记为 drama 资产（reference）
const assets = []
for (const s of submitted) {
  for (const id of s.ids) {
    const f = finals[id]
    if (!f || f.status !== 'completed') continue
    const pathVal = f.local_path || f.image_url
    if (!pathVal) continue
    const label = '光影参考·纯光效-' + String(s.source).replace(/\\.png$/i, '')
    const now = new Date().toISOString()
    const info = db.prepare(\`
      INSERT INTO assets (drama_id, type, name, url, local_path, description, category, created_at, updated_at)
      VALUES (?, 'reference', ?, ?, ?, ?, 'lighting', ?, ?)
    \`).run(
      DRAMA_ID,
      label,
      pathVal,
      pathVal,
      '由参考图去场景/去宠物头像后仅保留光影，供通道4视频光影参考',
      now,
      now,
    )
    assets.push({ asset_id: Number(info.lastInsertRowid), name: label, path: pathVal, image_id: id })
    console.log('asset', label, pathVal)
  }
}

fs.writeFileSync(OUT, JSON.stringify({ ok: true, admin: admin.username, submitted, finals, assets }, null, 2))
console.log('DONE assets', assets.length)
`

const conn = await connect()
try {
  await exec(conn, 'mkdir -p /tmp/animal_light_src')
  for (const f of files) {
    await uploadFile(conn, path.join(SRC_DIR, f), `/tmp/animal_light_src/${f}`)
  }
  const remoteJs = `${APP_DIR}/backend/scripts/_extract_animal_light_only.mjs`
  const localTmp = path.join(root, 'backend/scripts/_extract_animal_light_only_remote.mjs')
  fs.writeFileSync(localTmp, remoteScript)
  await exec(conn, `mkdir -p ${APP_DIR}/backend/scripts`)
  await uploadFile(conn, localTmp, remoteJs)
  console.log('提交 8 张纯光影提取任务…')
  await exec(conn, `cd ${APP_DIR}/backend && npx --yes tsx ${remoteJs}`, { timeout: 900000 })
  await downloadFile(conn, '/tmp/animal-light-only-result.json', LOCAL_OUT)
  await exec(conn, `rm -f ${remoteJs}`)
  console.log('\\n==== RESULT ====')
  console.log(fs.readFileSync(LOCAL_OUT, 'utf8'))
} finally {
  conn.end()
}
