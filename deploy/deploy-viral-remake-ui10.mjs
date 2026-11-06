/**
 * 一键复刻：通道11 wan3.0 + 扣费（1秒1元 + 10元服务费）
 * 注意：先传后端并关掉 SSH，再构建前端（避免构建期间空闲超时）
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
const route = fs.readFileSync(path.join(root, 'backend/src/routes/viral-remake.ts'), 'utf8')
const svc = fs.readFileSync(path.join(root, 'backend/src/services/viral-remake.ts'), 'utf8')
if (!page.includes('抖音链接') || !page.includes('上传视频') || !page.includes('复刻作品') || page.includes('示例视频')) {
  console.error('页面布局未就绪')
  process.exit(1)
}
if (!route.includes('findBlobdrawVideoConfigRow') || !route.includes('REMAKE_MODEL')) {
  console.error('后端未切到通道11')
  process.exit(1)
}
if (!route.includes('yuan_per_sec') || !route.includes('REMAKE_SURCHARGE_YUAN')) {
  console.error('后端未接入 1秒1元 + 服务费扣费')
  process.exit(1)
}
if (!svc.includes('WAN_3_0_VIDEO') || !svc.includes('REMAKE_YUAN_PER_SEC') || !svc.includes('prepareViralRemakeFromLocal')) {
  console.error('服务层未就绪')
  process.exit(1)
}
if (page.includes('预计扣除') || page.includes('示例视频') || !page.includes('复刻作品')) {
  console.error('前端页面状态不符（应无预计扣除/示例视频，有复刻作品）')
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

// 1) 上传后端并立刻关掉连接（避免后续构建拖死 SSH）
{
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
  } finally {
    conn.end()
  }
}

// 2) 构建并同步前端（remote.mjs 自带独立 SSH）
await runCli(['sync-frontend'], 'sync-frontend')

// 3) 重启 + 校验
{
  const conn = await connect()
  try {
    await exec(conn, `
      set +e
      systemctl restart hongguoduanju
      for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
        sleep 2
        curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
      done
      set -e
      systemctl is-active hongguoduanju
      grep -q findBlobdrawVideoConfigRow ${APP}/backend/src/routes/viral-remake.ts && echo CH11_OK
      grep -q WAN_3_0_VIDEO ${APP}/backend/src/services/viral-remake.ts && echo WAN30_OK
      grep -q REMAKE_YUAN_PER_SEC ${APP}/backend/src/services/viral-remake.ts && echo BILL_OK
      grep -R --include='*.js' -l '复刻作品' ${APP}/frontend/dist/_nuxt | head -2
      ! grep -R --include='*.js' -l '预计扣除' ${APP}/frontend/dist/_nuxt | head -1 | grep -q .
      META=$(curl -sS -m 8 http://127.0.0.1:5679/api/v1/viral-remake/meta)
      echo "$META" | grep -q yuan_per_sec && echo META_BILL_OK
      echo "$META" | grep -q surcharge_credits && echo META_SURCHARGE_OK
      echo "$META" | head -c 500; echo
      CODE=$(curl -sS -m 8 -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:5679/api/v1/viral-remake/generate -H 'Content-Type: application/json' -d '{}')
      echo GEN_HTTP_$CODE
      test "$CODE" = "401" -o "$CODE" = "400" -o "$CODE" = "403"
      curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
      echo UI10_OK
    `)
    console.log('\n==> 复刻已切通道11 wan3.0；扣费=1秒1元 + 10元服务费')
  } finally {
    conn.end()
  }
}
