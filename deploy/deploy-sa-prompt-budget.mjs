/** 剧本助手：对齐上游 10000 字限制 + 智能裁剪上下文（仅后端） */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const files = [
  'backend/src/constants/blobdraw-language.ts',
  'backend/src/services/blobdraw-language.ts',
  'backend/src/services/script-assistant.ts',
]
for (const rel of files) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  if (rel.includes('blobdraw-language.ts') && rel.includes('constants') && !src.includes('10000')) {
    console.error('constants 未改为 10000')
    process.exit(1)
  }
  if (rel.includes('script-assistant.ts') && !src.includes('BLOBDRAW_LANGUAGE_PROMPT_MAX')) {
    console.error('script-assistant 未按预算裁剪')
    process.exit(1)
  }
}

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

function exec(conn, command, { timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout ${timeout}`))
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

function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

const conn = await connect()
try {
  for (const rel of files) {
    const base = path.basename(rel)
    const tmp = `/tmp/sa-${base}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mkdir -p ${APP}/${path.dirname(rel).replace(/\\/g, '/')} && mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }
  await exec(conn, `
set -e
systemctl restart hongguoduanju
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  sleep 2
  curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
done
systemctl is-active hongguoduanju
grep -q 'BLOBDRAW_LANGUAGE_PROMPT_MAX = 10000' ${APP}/backend/src/constants/blobdraw-language.ts && echo MAX_OK
grep -q '上下文过长' ${APP}/backend/src/services/blobdraw-language.ts && echo MSG_OK
grep -q '从最近往前塞历史' ${APP}/backend/src/services/script-assistant.ts && echo PACK_OK
curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
`)
  console.log('\n==> 剧本助手 prompt 预算修复已部署')
} finally {
  conn.end()
}
