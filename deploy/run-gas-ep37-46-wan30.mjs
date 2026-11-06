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

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
  })
}
function exec(conn, command, { timeout = 14400000 } = {}) {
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

const remoteScript = '_remote-gas-ep37-46-wan30.mjs'
const conn = await connect()
try {
  await exec(conn, `
    if ss -lntp 2>/dev/null | grep -q ':5679'; then echo API_UP
    else systemctl restart hongguoduanju; sleep 8; ss -lntp | grep 5679 || exit 1
    fi
  `, { timeout: 60000 })
  await upload(conn, path.join(deployDir, remoteScript), `/tmp/${remoteScript}`)
  // 强制默认 37–46，避免本机残留 GAS_FROM/TO/ONLY（如刚跑过 36-1）污染
  const from = process.env.GAS_FORCE_FROM || process.env.GAS_FROM || '37'
  const to = process.env.GAS_FORCE_TO || process.env.GAS_TO || '46'
  const only = process.env.GAS_FORCE_ONLY !== undefined
    ? process.env.GAS_FORCE_ONLY
    : (process.env.ONLY || '')
  const envBits = [
    `ONLY=${only}`,
    `GAS_FROM=${from}`,
    `GAS_TO=${to}`,
  ].join(' ')
  console.log('remote env', envBits)
  await exec(
    conn,
    `cp /tmp/${remoteScript} ${APP}/backend/${remoteScript} && cd ${APP}/backend && APP_DIR=${APP} ${envBits} npx --yes tsx ${remoteScript}`,
  )
  await download(
    conn,
    '/tmp/gas-ep37-46-wan30-result.json',
    path.join(deployDir, '_tmp_gas_ep37_46_wan30_result.json'),
  )
} finally {
  conn.end()
}
