import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const text = fs.readFileSync(path.join(deployDir, '.env'), 'utf8')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const OUT_DIR = 'C:\\lingjing\\崽崽带我经商虐遍京城权贵\\视频素材'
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
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000, keepaliveCountMax: 40 })
  })
}
function exec(conn, command, { timeout = 3600000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      let stdout = '', stderr = ''
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}
function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}
function download(conn, remote, local) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastGet(remote, local, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}

const remoteScript = '_remote-zaizai-ep31.mjs'
const only = process.env.EP_ONLY || ''
const conn = await connect()
try {
  await upload(conn, path.join(deployDir, remoteScript), `/tmp/${remoteScript}`)
  await exec(conn, `cp /tmp/${remoteScript} ${APP}/backend/${remoteScript} && cd ${APP}/backend && APP_DIR=${APP} EP_ONLY='${only}' npx --yes tsx ${remoteScript}`)
  const localJson = path.join(deployDir, '_tmp_zaizai_ep31.json')
  await download(conn, '/tmp/zaizai-ep31.json', localJson)
  const data = JSON.parse(fs.readFileSync(localJson, 'utf8'))
  fs.mkdirSync(OUT_DIR, { recursive: true })
  for (const row of data.results || []) {
    if (row.status !== 'completed' || !row.local_path || !row.video_id) {
      console.log('SKIP_SAVE', row.code, row.status, row.error || '')
      continue
    }
    const local = path.join(OUT_DIR, `31-${row.video_id}.mp4`)
    await download(conn, `${APP}/data/${String(row.local_path).replace(/^\/+/, '')}`, local)
    console.log('SAVED', row.code, local, fs.statSync(local).size)
  }
} finally { conn.end() }
