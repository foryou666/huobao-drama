/**
 * 轻量部署：剧本助手正反打骨架 + 出视频引导 + max_tokens 32k
 * - 只上传 backend 源码
 * - 不打包/不覆盖 frontend/dist、data/static
 * - 不上传、不覆盖生产数据库
 */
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
  'backend/src/constants/apimart-chat.ts',
  'backend/src/constants/script-assistant-shot-grammar.ts',
  'backend/src/services/script-assistant.ts',
  'backend/src/services/script-assistant-media.ts',
]

for (const rel of files) {
  const abs = path.join(root, rel)
  if (!fs.existsSync(abs)) {
    console.error('缺少文件', rel)
    process.exit(1)
  }
}

const sa = fs.readFileSync(path.join(root, 'backend/src/services/script-assistant.ts'), 'utf8')
const grammar = fs.readFileSync(path.join(root, 'backend/src/constants/script-assistant-shot-grammar.ts'), 'utf8')
const apimart = fs.readFileSync(path.join(root, 'backend/src/constants/apimart-chat.ts'), 'utf8')
if (!sa.includes('SCRIPT_ASSISTANT_SHOT_GRAMMAR') || !sa.includes('offer_generate_video')) {
  console.error('script-assistant 改动未就绪')
  process.exit(1)
}
if (!grammar.includes('谁说话切谁') || grammar.includes('王斌')) {
  console.error('shot-grammar 校验失败（需含镜头语法且不对用户露出王斌）')
  process.exit(1)
}
if (!/APIMART_CHAT_MAX_OUTPUT_TOKENS\s*=\s*32_?768/.test(apimart)) {
  console.error('max_tokens 未设为 32768')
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

function exec(conn, command, { timeout = 180000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout after ${timeout}ms`))
      }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({ stdout, stderr })
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => {
        stdout += d
        process.stdout.write(d)
      })
      stream.stderr.on('data', (d) => {
        stderr += d
        process.stderr.write(d)
      })
    })
  })
}

function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const remoteDir = path.posix.dirname(remote)
      sftp.mkdir(remoteDir, { mode: 0o755 }, () => {
        sftp.fastPut(local, remote, (e) => {
          sftp.end()
          e ? reject(e) : resolve()
        })
      })
    })
  })
}

const conn = await connect()
try {
  console.log('==> 轻量上传 backend（不碰 dist / static / db）')
  for (const rel of files) {
    const remoteRel = rel.replace(/\\/g, '/')
    const tmp = `/tmp/sa-light-${path.basename(rel)}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(
      conn,
      `mkdir -p ${APP}/${path.posix.dirname(remoteRel)} && mv ${tmp} ${APP}/${remoteRel} && echo UP_${path.basename(rel)}`,
    )
  }

  await exec(
    conn,
    `
set -e
# 明确不触碰
test -d ${APP}/frontend/dist && echo DIST_PRESERVED
test -d ${APP}/data && echo DATA_DIR_OK
# 重启后端进程（tsx 热读源码）；不动 nginx 静态、不动 sqlite 文件
systemctl restart hongguoduanju
for i in $(seq 1 25); do
  sleep 2
  if curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health; then
    echo HEALTH_OK
    break
  fi
done
grep -q 'SCRIPT_ASSISTANT_SHOT_GRAMMAR' ${APP}/backend/src/services/script-assistant.ts && echo GRAMMAR_WIRED
grep -q '32_768\\|32768' ${APP}/backend/src/constants/apimart-chat.ts && echo MAX_32K_OK
test -f ${APP}/backend/src/constants/script-assistant-shot-grammar.ts && echo GRAMMAR_FILE_OK
curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
`,
  )
  console.log('\n==> 轻量部署完成：backend only；未覆盖 frontend/dist、data/static、数据库')
  console.log('说明：按钮 UI 需前端打包才显示；本次后端会追加「要现在生成吗」文案，用户回复即可出视频。')
} finally {
  conn.end()
}
