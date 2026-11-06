/**
 * 下载《请别叫醒我》成片到本地：有去字幕版优先
 * 线程1：第1–30集；线程2：第31–62集（含62，覆盖全部）
 * 命名：{集数}-{任务id}.mp4
 * node deploy/download-kongcheng-videos.mjs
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
const MANIFEST = path.join(root, 'backend/scripts/_kongcheng_download_manifest.json')
const LOG = path.join(root, 'backend/scripts/_kongcheng_download_log.jsonl')

const sshCfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
  readyTimeout: 120000,
  keepaliveInterval: 15000,
}

fs.mkdirSync(DEST, { recursive: true })

const all = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))
const rangeA = all.filter((x) => Number(x.episode) >= 1 && Number(x.episode) <= 30)
// 用户写 31-61；第62集一并放入线程2以覆盖「全部」
const rangeB = all.filter((x) => Number(x.episode) >= 31 && Number(x.episode) <= 62)

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect(sshCfg)
  })
}

function sftpOf(conn) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => (err ? reject(err) : resolve(sftp)))
  })
}

function remoteAbs(src) {
  const rel = String(src || '').replace(/^\/+/, '').replace(/^static\//, 'static/')
  if (rel.startsWith('static/')) return path.posix.join(APP, 'data', rel)
  if (rel.startsWith('data/')) return path.posix.join(APP, rel)
  return path.posix.join(APP, 'data', rel)
}

function downloadOne(sftp, item) {
  return new Promise((resolve) => {
    const ep = Number(item.episode)
    const name = `${ep}-${item.id}.mp4`
    const local = path.join(DEST, name)
    const remote = remoteAbs(item.source)
    const meta = {
      name,
      id: item.id,
      episode: ep,
      kind: item.kind,
      remote,
      local,
      at: new Date().toISOString(),
    }
    try {
      if (fs.existsSync(local) && fs.statSync(local).size > 1024) {
        meta.skipped = true
        meta.reason = 'exists'
        fs.appendFileSync(LOG, JSON.stringify(meta) + '\n')
        return resolve({ ...meta, ok: true })
      }
    } catch {}

    sftp.fastGet(remote, local, (err) => {
      if (err) {
        meta.ok = false
        meta.error = String(err.message || err)
        fs.appendFileSync(LOG, JSON.stringify(meta) + '\n')
        return resolve(meta)
      }
      let size = 0
      try {
        size = fs.statSync(local).size
      } catch {}
      meta.ok = size > 0
      meta.size = size
      if (!meta.ok) meta.error = 'empty file'
      fs.appendFileSync(LOG, JSON.stringify(meta) + '\n')
      resolve(meta)
    })
  })
}

async function worker(label, items) {
  console.log(`[${label}] start n=${items.length}`)
  const conn = await connect()
  const sftp = await sftpOf(conn)
  let ok = 0
  let fail = 0
  let skip = 0
  let erased = 0
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    const r = await downloadOne(sftp, item)
    if (r.skipped) skip++
    else if (r.ok) {
      ok++
      if (item.kind === 'erased') erased++
    } else fail++
    if ((i + 1) % 10 === 0 || i === items.length - 1) {
      console.log(
        `[${label}] ${i + 1}/${items.length} ok=${ok} skip=${skip} fail=${fail} erased=${erased} last=${r.name}${r.error ? ' ERR:' + r.error : ''}`,
      )
    }
  }
  try {
    sftp.end()
  } catch {}
  conn.end()
  console.log(`[${label}] done ok=${ok} skip=${skip} fail=${fail} erased_dl=${erased}`)
  return { label, ok, skip, fail, erased, total: items.length }
}

console.log('DEST', DEST)
console.log('thread1', rangeA.length, 'eps 1-30')
console.log('thread2', rangeB.length, 'eps 31-62')
fs.writeFileSync(LOG, '') // reset log

const [a, b] = await Promise.all([worker('T1-ep1-30', rangeA), worker('T2-ep31-62', rangeB)])
console.log('SUMMARY', JSON.stringify({ a, b, dest: DEST }, null, 2))
