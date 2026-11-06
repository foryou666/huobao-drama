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
const probe = process.env.PROBE || 'text'
const duration = process.env.DURATION || '5'
const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve).on('error', reject).connect({ ...cfg, readyTimeout: 60000 })
})
function exec(command, timeout = 900000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      let stdout = '', stderr = ''
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve(stdout) : reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}
await new Promise((resolve, reject) => {
  conn.sftp((err, sftp) => {
    if (err) return reject(err)
    sftp.fastPut(path.join(deployDir, '_remote-wan3-probe.mjs'), '/tmp/_remote-wan3-probe.mjs', (e) => {
      sftp.end(); e ? reject(e) : resolve()
    })
  })
})
await exec(`cp /tmp/_remote-wan3-probe.mjs ${APP}/backend/ && cd ${APP}/backend && APP_DIR=${APP} PROBE=${probe} DURATION=${duration} npx --yes tsx _remote-wan3-probe.mjs`)
try {
  await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastGet('/tmp/gas-wan3-probe-result.json', path.join(deployDir, '_tmp_wan3_probe_result.json'), (e) => {
        sftp.end(); e ? reject(e) : resolve()
      })
    })
  })
} catch {}
conn.end()
