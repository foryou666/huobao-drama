/** 剧本助手：不挂项目参考图 + 缩短历史 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const files = [
  'backend/src/services/script-assistant.ts',
  'frontend/app/pages/script-assistant/index.vue',
]
const sa = fs.readFileSync(path.join(root, files[0]), 'utf8')
if (!sa.includes('SCRIPT_ASSISTANT_HISTORY_MSG_LIMIT_WITH_PROJECT') || sa.includes('PROJECT_VISION_IMAGE_MAX')) {
  console.error('控费改动未就绪')
  process.exit(1)
}
if (sa.includes('关联项目参考图：挂在用户消息')) {
  console.error('仍在挂项目参考图')
  process.exit(1)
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
    let stdout = '', stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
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
      sftp.fastPut(local, remote, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}

const conn = await connect()
try {
  for (const rel of files) {
    const tmp = `/tmp/sa-${path.basename(rel)}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mkdir -p ${APP}/${path.dirname(rel).replace(/\\/g, '/')} && mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${path.basename(rel)}`)
  }
  // 前端源文件更新后需重建才生效；先重启后端，前端 tip 下次整包再刷
  await exec(conn, `
set -e
systemctl restart hongguoduanju
for i in $(seq 1 20); do sleep 2; curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break; done
grep -q 'SCRIPT_ASSISTANT_HISTORY_MSG_LIMIT_WITH_PROJECT' ${APP}/backend/src/services/script-assistant.ts && echo HIST_OK
grep -q '仅用户主动上传的图片才看图' ${APP}/backend/src/services/script-assistant.ts && echo NO_VISION_OK
curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
`)
  console.log('\n==> 已部署：不挂项目参考图 + 缩短历史')
} finally {
  conn.end()
}
