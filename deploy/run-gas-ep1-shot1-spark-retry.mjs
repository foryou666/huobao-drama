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
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}
function exec(conn, command, { timeout = 900000 } = {}) {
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

const remoteScript = '_remote-gas-ep1-shot1-spark-retry.mjs'
const conn = await connect()
try {
  await upload(conn, path.join(deployDir, remoteScript), `/tmp/${remoteScript}`)
  await exec(
    conn,
    `cp /tmp/${remoteScript} ${APP}/backend/${remoteScript} && cd ${APP}/backend && APP_DIR=${APP} npx --yes tsx ${remoteScript}`,
  )
  await download(
    conn,
    '/tmp/gas-ep1-shot1-spark-retry-result.json',
    path.join(deployDir, '_tmp_gas_ep1_shot1_spark_retry_result.json'),
  )
  const summary = JSON.parse(fs.readFileSync(path.join(deployDir, '_tmp_gas_ep1_shot1_spark_retry_result.json'), 'utf8'))
  const pathOrUrl = String(summary.poll?.local_path || summary.poll?.video_url || '')
  if (summary.poll?.status === 'completed' && pathOrUrl) {
    if (/^https?:/i.test(pathOrUrl)) {
      console.log('remote url', pathOrUrl)
    } else {
      const base = path.basename(pathOrUrl)
      const found = await exec(conn, `find ${APP}/data/static -name '${base}' 2>/dev/null | head -3`)
      const remote = found.stdout.trim().split(/\r?\n/).filter(Boolean)[0]
      if (remote) {
        await download(conn, remote, path.join(deployDir, '_qa_gas_ep1_1-1A.mp4'))
        console.log('downloaded', remote)
      }
    }
  }
} finally {
  conn.end()
}
