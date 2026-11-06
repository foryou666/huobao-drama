/**
 * 无限画布按集导入：资产 → 分镜图 → 成片连线
 */
import fs from 'fs'
import path from 'path'
import os from 'os'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

const src = fs.readFileSync(path.join(root, 'backend/src/services/infinite-canvas-import.ts'), 'utf8')
if (!src.includes('buildReferenceCandidates') || !src.includes('REF_TILE_W') || !src.includes('compact: true')) {
  console.error('infinite-canvas-import 未包含本镜参考缩略图布局')
  process.exit(1)
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const conn = await new Promise((resolve, reject) => {
  const c = new Client()
  c.on('ready', () => resolve(c))
  c.on('error', reject)
  c.connect({
    host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD || '',
    readyTimeout: 60000,
  })
})

function exec(command, timeout = 120000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

const beTar = path.join(os.tmpdir(), `ic-import-${Date.now()}.tgz`)
await new Promise((resolve, reject) => {
  const tar = spawn('tar', [
    '-czf', beTar,
    '-C', path.join(root, 'backend'),
    'src/services/infinite-canvas-import.ts',
  ], { stdio: 'inherit' })
  tar.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`tar ${code}`))))
})

await new Promise((resolve, reject) => {
  conn.sftp((err, sftp) => {
    if (err) return reject(err)
    sftp.fastPut(beTar, '/tmp/ic-import.tgz', (e) => {
      sftp.end()
      e ? reject(e) : resolve()
    })
  })
})
fs.unlinkSync(beTar)

await exec(`cd ${APP}/backend && tar -xzf /tmp/ic-import.tgz && rm -f /tmp/ic-import.tgz && systemctl restart hongguoduanju`)
await exec(`
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  curl -sf http://127.0.0.1:5679/api/v1/health >/dev/null && break
  sleep 1
done
systemctl is-active hongguoduanju
grep -q buildReferenceCandidates ${APP}/backend/src/services/infinite-canvas-import.ts && echo IMPORT_OK
`)
conn.end()
console.log('ic import links deployed')
