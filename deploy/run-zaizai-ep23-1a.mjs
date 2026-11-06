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
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}
const OUT_DIR = 'C:\\lingjing\\崽崽带我经商虐遍京城权贵\\视频素材'

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}
function exec(conn, command, { timeout = 1500000 } = {}) {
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

const remoteScript = '_remote-zaizai-ep23-1a.mjs'
const conn = await connect()
try {
  await exec(conn, `
    if ss -lntp 2>/dev/null | grep -q ':5679'; then echo API_UP
    else systemctl restart hongguoduanju; sleep 8; ss -lntp | grep 5679 || exit 1
    fi
  `, { timeout: 60000 })
  await upload(conn, path.join(deployDir, remoteScript), `/tmp/${remoteScript}`)
  await exec(conn, `cp /tmp/${remoteScript} ${APP}/backend/${remoteScript} && cd ${APP}/backend && APP_DIR=${APP} npx --yes tsx ${remoteScript}`)
  await download(conn, '/tmp/zaizai-ep23-1a.json', path.join(deployDir, '_tmp_zaizai_ep23_1a.json'))
  const result = JSON.parse(fs.readFileSync(path.join(deployDir, '_tmp_zaizai_ep23_1a.json'), 'utf8'))
  if (result.status === 'completed' && result.local_path && result.video_id) {
    fs.mkdirSync(OUT_DIR, { recursive: true })
    const local = path.join(OUT_DIR, `23-${result.video_id}.mp4`)
    const remoteVideo = `${APP}/data/${String(result.local_path).replace(/^\/+/, '')}`
    await download(conn, remoteVideo, local)
    console.log('SAVED', local, fs.statSync(local).size)
  } else {
    console.log('NOT_SAVED', JSON.stringify(result))
  }
} finally {
  conn.end()
}
