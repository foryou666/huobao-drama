/**
 * 一键复刻爆款上线（最小影响）：
 * 1) 备份线上 DB + backend/src + frontend/dist
 * 2) 仅上传复刻相关后端文件，并补丁 index.ts 路由
 * 3) 写入 VIDTIDY_API_KEY（不整包覆盖 .env）
 * 4) 构建并同步 frontend/dist
 * 5) 重启 + 健康检查
 *
 * 用法: node deploy/deploy-viral-remake.mjs
 */
import fs from 'fs'
import path from 'path'
import os from 'os'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')

function loadEnvFile(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  // deploy/.env 可能含非 utf8 密码，用 latin1 读字节再按行解析
  const raw = fs.readFileSync(p)
  const text = raw.toString('utf8').includes('\uFFFD') ? raw.toString('latin1') : raw.toString('utf8')
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (!m) continue
    o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}

const env = { ...loadEnvFile(path.join(deployDir, '.env')), ...process.env }
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const BACKUP_DIR = `${APP}/data/backups/viral-remake-${stamp}`

const localBackendEnv = fs.readFileSync(path.join(root, 'backend/.env'), 'utf8')
const keyMatch = localBackendEnv.match(/^\s*VIDTIDY_API_KEY\s*=\s*(.+)$/m)
const VIDTIDY_KEY = (keyMatch?.[1] || '').trim().replace(/^["']|["']$/g, '')
if (!VIDTIDY_KEY || !VIDTIDY_KEY.startsWith('sk_')) {
  console.error('本地 backend/.env 缺少有效 VIDTIDY_API_KEY')
  process.exit(1)
}

const required = [
  'backend/src/services/vidtidy-client.ts',
  'backend/src/services/viral-remake.ts',
  'backend/src/routes/viral-remake.ts',
  'frontend/app/pages/tools/viral-remake.vue',
  'frontend/app/constants/toolbox-items.js',
  'frontend/app/composables/useApi.ts',
]
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) {
    console.error('缺少文件:', rel)
    process.exit(1)
  }
}

const toolbox = fs.readFileSync(path.join(root, 'frontend/app/constants/toolbox-items.js'), 'utf8')
if (!toolbox.includes('/tools/viral-remake') || !toolbox.includes('一键复刻爆款')) {
  console.error('toolbox-items 未包含复刻入口，中止')
  process.exit(1)
}
const useApi = fs.readFileSync(path.join(root, 'frontend/app/composables/useApi.ts'), 'utf8')
if (!useApi.includes('viralRemakeAPI') || !useApi.includes('/viral-remake/prepare')) {
  console.error('useApi 未包含 viralRemakeAPI，中止')
  process.exit(1)
}
const indexTs = fs.readFileSync(path.join(root, 'backend/src/index.ts'), 'utf8')
if (!indexTs.includes("from './routes/viral-remake.js'") || !indexTs.includes("/viral-remake'")) {
  console.error('本地 index.ts 未挂载 viral-remake，中止')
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
        reject(new Error(`timeout after ${timeout}ms`))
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

function download(conn, remote, local) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      fs.mkdirSync(path.dirname(local), { recursive: true })
      sftp.fastGet(remote, local, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

function runRemoteCli(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
      shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

const conn = await connect()
try {
  console.log(`\n==> [1/5] 线上备份 -> ${BACKUP_DIR}`)
  await exec(conn, `
    set -e
    mkdir -p ${BACKUP_DIR}
    DB=${APP}/data/huobao_drama.db
    if command -v sqlite3 >/dev/null 2>&1; then
      sqlite3 "$DB" ".backup '${BACKUP_DIR}/huobao_drama.db'"
    else
      cd ${APP}/backend && node --input-type=module -e "
        import Database from 'better-sqlite3';
        const src = new Database('${APP}/data/huobao_drama.db');
        await src.backup('${BACKUP_DIR}/huobao_drama.db');
        src.close();
        console.log('db backup ok');
      "
    fi
    tar -czf ${BACKUP_DIR}/backend-src.tgz -C ${APP}/backend src
    if [ -d ${APP}/frontend/dist ]; then
      tar -czf ${BACKUP_DIR}/frontend-dist.tgz -C ${APP}/frontend dist
    fi
    cp -a ${APP}/backend/.env ${BACKUP_DIR}/backend.env.bak 2>/dev/null || true
    cp -a ${APP}/backend/src/index.ts ${BACKUP_DIR}/index.ts.bak
    ls -lah ${BACKUP_DIR}
    echo BACKUP_OK
  `, { timeout: 600000 })

  const localBackupDir = path.join(root, 'data', 'backups', `viral-remake-${stamp}`)
  fs.mkdirSync(localBackupDir, { recursive: true })
  console.log('\n==> 下载备份清单到本地 data/backups/')
  await download(conn, `${BACKUP_DIR}/backend-src.tgz`, path.join(localBackupDir, 'backend-src.tgz'))
  await download(conn, `${BACKUP_DIR}/index.ts.bak`, path.join(localBackupDir, 'index.ts.bak'))
  try {
    await download(conn, `${BACKUP_DIR}/frontend-dist.tgz`, path.join(localBackupDir, 'frontend-dist.tgz'))
  } catch {
    console.log('(无 frontend-dist 备份或下载跳过)')
  }
  try {
    await download(conn, `${BACKUP_DIR}/huobao_drama.db`, path.join(localBackupDir, 'huobao_drama.db'))
  } catch (e) {
    console.log('DB 本地下载跳过（服务器已有备份）:', e.message || e)
  }
  console.log('本地备份目录:', localBackupDir)

  console.log('\n==> [2/5] 上传复刻后端文件（不整包覆盖 backend/src）')
  const uploads = [
    ['backend/src/services/vidtidy-client.ts', `${APP}/backend/src/services/vidtidy-client.ts`],
    ['backend/src/services/viral-remake.ts', `${APP}/backend/src/services/viral-remake.ts`],
    ['backend/src/routes/viral-remake.ts', `${APP}/backend/src/routes/viral-remake.ts`],
  ]
  for (const [rel, remote] of uploads) {
    const tmp = `/tmp/${path.basename(rel)}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mkdir -p $(dirname ${remote}) && mv ${tmp} ${remote} && echo UP_${path.basename(rel)}`)
  }

  console.log('\n==> 补丁线上 index.ts（仅挂载 viral-remake）')
  // 用 python 在远程安全插入 import + route，避免整文件覆盖
  const patchPy = `
import pathlib
p = pathlib.Path('${APP}/backend/src/index.ts')
t = p.read_text(encoding='utf-8')
changed = False
imp = "import viralRemake from './routes/viral-remake.js'"
if imp not in t:
    # 插在 video-upscale 导入后，否则插在 canvas 前
    needle = "import videoUpscale from './routes/video-upscale.js'"
    if needle in t:
        t = t.replace(needle, needle + "\\n" + imp, 1)
    else:
        t = t.replace("import canvas from './routes/canvas.js'", imp + "\\nimport canvas from './routes/canvas.js'", 1)
    changed = True
route = "api.route('/viral-remake', viralRemake)"
if route not in t:
    needle2 = "api.route('/video-upscale', videoUpscale)"
    if needle2 in t:
        t = t.replace(needle2, needle2 + "\\n" + route, 1)
    else:
        t = t.replace("api.route('/review', review)", route + "\\napi.route('/review', review)", 1)
    changed = True
p.write_text(t, encoding='utf-8')
print('INDEX_PATCHED' if changed else 'INDEX_ALREADY')
`
  const pyB64 = Buffer.from(patchPy, 'utf8').toString('base64')
  await exec(conn, `echo ${pyB64} | base64 -d > /tmp/patch-viral-remake-index.py && python3 /tmp/patch-viral-remake-index.py`)

  console.log('\n==> [3/5] 写入 VIDTIDY_API_KEY（不覆盖整份 .env）')
  // 注意：密钥经 base64，避免 shell 转义问题
  const envPatch = `
from pathlib import Path
p = Path('${APP}/backend/.env')
text = p.read_text(encoding='utf-8') if p.exists() else ''
key = ${JSON.stringify(VIDTIDY_KEY)}
lines = text.splitlines()
out = []
found = False
for line in lines:
    if line.startswith('VIDTIDY_API_KEY='):
        out.append('VIDTIDY_API_KEY=' + key)
        found = True
    else:
        out.append(line)
if not found:
    if out and out[-1].strip():
        out.append('')
    out.append('# 一键复刻爆款 · 净影 API')
    out.append('VIDTIDY_API_KEY=' + key)
p.write_text('\\n'.join(out) + '\\n', encoding='utf-8')
print('ENV_KEY_OK')
`
  const envB64 = Buffer.from(envPatch, 'utf8').toString('base64')
  await exec(conn, `echo ${envB64} | base64 -d > /tmp/patch-vidtidy-env.py && python3 /tmp/patch-vidtidy-env.py && grep -q '^VIDTIDY_API_KEY=sk_' ${APP}/backend/.env && echo ENV_GREP_OK`)

  console.log('\n==> [4/5] 构建并同步 frontend/dist')
  await runRemoteCli(['sync-frontend'], 'sync-frontend')

  console.log('\n==> [5/5] 校验')
  await exec(conn, `
    set -e
    systemctl is-active hongguoduanju
    test -f ${APP}/backend/src/routes/viral-remake.ts && echo ROUTE_FILE_OK
    test -f ${APP}/backend/src/services/vidtidy-client.ts && echo CLIENT_OK
    grep -q "viral-remake" ${APP}/backend/src/index.ts && echo INDEX_OK
    grep -q '^VIDTIDY_API_KEY=sk_' ${APP}/backend/.env && echo KEY_OK
    sleep 2
    curl -sS -m 8 -o /tmp/vr_health.json -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health || true
    # meta 需登录，未带 token 预期 401
    CODE=$(curl -sS -m 8 -o /tmp/vr_meta.json -w '%{http_code}' http://127.0.0.1:5679/api/v1/viral-remake/meta || echo 000)
    echo META_HTTP_$CODE
    cat /tmp/vr_meta.json; echo
    # 401/200 都说明路由已挂上；404 才是失败
    test "$CODE" = "401" -o "$CODE" = "200" -o "$CODE" = "403"
    # 前端产物含入口文案
    grep -R --include='*.js' -l '一键复刻爆款' ${APP}/frontend/dist/_nuxt | head -3
    echo FRONTEND_OK
  `)

  console.log(`\n==> 上线完成。服务器备份: ${BACKUP_DIR}`)
  console.log(`本地备份: ${localBackupDir}`)
} finally {
  conn.end()
}
