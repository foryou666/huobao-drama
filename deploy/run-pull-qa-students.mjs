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
function exec(conn, command, { timeout = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      let stdout = '', stderr = ''
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d })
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

const files = [
  '4ca2a7f1-385b-4378-adeb-7bd3ccb4005a.png',
  '3843aff5-a690-4eac-81fb-f0acd977659f.png',
]
const conn = await connect()
try {
  const find = await exec(conn, `find ${APP} -name '4ca2a7f1*' -o -name '3843aff5*' 2>/dev/null | head -20`)
  console.log('find:\n' + find.stdout)
  const paths = find.stdout.trim().split(/\r?\n/).filter(Boolean)
  for (const remote of paths) {
    const base = path.basename(remote)
    const local = path.join(deployDir, '_qa_' + base)
    await download(conn, remote, local)
    console.log('got', local)
  }
  // also map by character
  if (paths.some(p => p.includes('4ca2a7f1'))) {
    const r = paths.find(p => p.includes('4ca2a7f1'))
    await download(conn, r, path.join(deployDir, '_qa_qiyue.png'))
  }
  if (paths.some(p => p.includes('3843aff5'))) {
    const r = paths.find(p => p.includes('3843aff5'))
    await download(conn, r, path.join(deployDir, '_qa_cenyu.png'))
  }
} finally {
  conn.end()
}
