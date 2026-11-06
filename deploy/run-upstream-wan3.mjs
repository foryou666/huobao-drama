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
const cancel = process.env.CANCEL_OLD === '1' ? ' CANCEL_OLD=1' : ''
const tasks = process.env.TASKS ? ` TASKS=${process.env.TASKS}` : ''
const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve).on('error', reject).connect({ ...cfg, readyTimeout: 60000 })
})
function exec(command, timeout = 120000) {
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
    sftp.fastPut(path.join(deployDir, '_remote-upstream-wan3.mjs'), '/tmp/_remote-upstream-wan3.mjs', (e) => {
      sftp.end(); e ? reject(e) : resolve()
    })
  })
})
await exec(`cp /tmp/_remote-upstream-wan3.mjs ${APP}/backend/ && cd ${APP}/backend && APP_DIR=${APP}${cancel}${tasks} npx --yes tsx _remote-upstream-wan3.mjs`)
conn.end()
