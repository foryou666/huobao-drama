/**
 * 一键复刻：当前页生成 + 隐藏提示词
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const raw = fs.readFileSync(path.join(deployDir, '.env'))
for (const line of raw.toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const page = fs.readFileSync(path.join(root, 'frontend/app/pages/tools/viral-remake.vue'), 'utf8')
if (page.includes('openStudio') || page.includes('填入工作室') || page.includes('去生成')) {
  console.error('页面仍含跳转工作室逻辑，中止')
  process.exit(1)
}
if (!page.includes('一键生成') || !page.includes('viralRemakeAPI.generate')) {
  console.error('页面未接当前页生成，中止')
  process.exit(1)
}
const route = fs.readFileSync(path.join(root, 'backend/src/routes/viral-remake.ts'), 'utf8')
if (!route.includes("/generate'") && !route.includes('/generate"') && !route.includes("'/generate'")) {
  if (!route.includes("app.post('/generate'")) {
    console.error('后端缺少 /generate')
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

function exec(conn, command, { timeout = 900000 } = {}) {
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

function runCli(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

const conn = await connect()
try {
  console.log('==> 上传后端')
  for (const rel of [
    'backend/src/services/viral-remake.ts',
    'backend/src/routes/viral-remake.ts',
  ]) {
    const base = path.basename(rel)
    const tmp = `/tmp/${base}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }

  await runCli(['sync-frontend'], 'sync-frontend')

  await exec(conn, `
    set +e
    for i in 1 2 3 4 5 6 7 8 9 10; do
      sleep 2
      curl -sS -m 5 -o /dev/null -w '' http://127.0.0.1:5679/api/v1/health && break
    done
    set -e
    systemctl is-active hongguoduanju
    grep -q "app.post('/generate'" ${APP}/backend/src/routes/viral-remake.ts && echo GEN_ROUTE_OK
    grep -R --include='*.js' -l '一键生成' ${APP}/frontend/dist/_nuxt | head -2
    CODE=$(curl -sS -m 8 -o /tmp/vr_gen.json -w '%{http_code}' -X POST http://127.0.0.1:5679/api/v1/viral-remake/generate -H 'Content-Type: application/json' -d '{}')
    echo GEN_HTTP_$CODE
    # 未登录 401；已登录空 body 400 —— 都说明路由在
    test "$CODE" = "401" -o "$CODE" = "400" -o "$CODE" = "403"
    curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
    echo INPLACE_OK
  `)
  console.log('\n==> 当前页一键生成已上线')
} finally {
  conn.end()
}
