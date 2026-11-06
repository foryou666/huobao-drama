/**
 * 无限画布：独立静态站 /infinite-canvas/
 * - 旧 /create-canvas/、/hb-canvas/ → 301 /infinite-canvas/
 * - Nuxt 无对应页面；中间件只 abort，绝不整页跳转
 * - 中文产品名「无限画布」（不含「火宝」）
 * - frontend 2.5.48；不碰短剧 DB
 */
import fs from 'fs'
import path from 'path'
import os from 'os'
import { fileURLToPath } from 'url'
import { spawn, execFileSync } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const canvasRoot = path.resolve(root, '..', 'huobao-canvas')
const webDir = path.join(canvasRoot, 'apps', 'web')
const MOUNT = 'infinite-canvas'

function loadEnvFile(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (!m) continue
    o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}
for (const [k, v] of Object.entries(loadEnvFile(path.join(deployDir, '.env')))) {
  if (process.env[k] == null) process.env[k] = v
}

const HOST = process.env.DEPLOY_SSH_HOST || '8.160.163.57'
const PORT = Number(process.env.DEPLOY_SSH_PORT || 22)
const USER = process.env.DEPLOY_SSH_USER || 'root'
const PASS = process.env.DEPLOY_SSH_PASSWORD || ''
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const REMOTE_DIR = process.env.CREATE_CANVAS_DIR || '/opt/huobao-canvas'
const CANVAS_PORT = Number(process.env.CREATE_CANVAS_PORT || 16812)

if (!PASS) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.48') {
  console.error('frontend version 不是 2.5.48')
  process.exit(1)
}
const mw = fs.readFileSync(path.join(root, 'frontend/app/middleware/auth.global.ts'), 'utf8')
if (!mw.includes('abortNavigation') || mw.includes('external: true')) {
  console.error('middleware 必须 abort 且不得 external，中止')
  process.exit(1)
}
if (fs.existsSync(path.join(root, 'frontend/app/pages/create-canvas'))) {
  console.error('请删除 pages/create-canvas，中止')
  process.exit(1)
}
const toolbox = fs.readFileSync(path.join(root, 'frontend/app/constants/toolbox-items.js'), 'utf8')
if (!toolbox.includes(`href: '/${MOUNT}/'`) || !toolbox.includes("label: '无限画布'")) {
  console.error('toolbox 入口不对，中止')
  process.exit(1)
}
const titleSrc = fs.readFileSync(path.join(webDir, 'index.html'), 'utf8')
if (!titleSrc.includes('<title>无限画布</title>') || titleSrc.includes('火宝')) {
  console.error('画布 index.html 标题必须是无限画布且不含火宝，中止')
  process.exit(1)
}

process.env.NUXT_IGNORE_LOCK = '1'
process.env.ALLOW_UPLOAD_DB = '0'
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'

console.log(`==> 构建画布静态 /${MOUNT}/`)
execFileSync(npmCmd, ['run', 'build'], {
  cwd: webDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    VITE_BASE: `/${MOUNT}/`,
    VITE_DRAMA_MODE: '1',
    VITE_DRAMA_API_BASE: '/api/v1',
    VITE_CANVAS_API_PREFIX: '/create-canvas-api',
  },
})
const distDir = path.join(webDir, 'dist')
const builtHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')
if (!builtHtml.includes('无限画布') || builtHtml.includes('火宝')) {
  console.error('构建产物标题不对，中止')
  process.exit(1)
}
fs.writeFileSync(
  path.join(distDir, 'config.js'),
  `window.__APP_CONFIG__ = {
  dramaMode: true,
  dramaApiBase: "/api/v1",
  canvasApiPrefix: "/create-canvas-api"
};
`,
)

console.log('==> 构建 frontend 2.5.48')
for (const p of ['.nuxt', '.output', 'node_modules/.vite']) {
  const abs = path.join(root, 'frontend', p)
  if (fs.existsSync(abs)) fs.rmSync(abs, { recursive: true, force: true })
}
await new Promise((resolve, reject) => {
  const child = spawn(npmCmd, ['run', 'generate:dist'], {
    cwd: path.join(root, 'frontend'),
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, NUXT_IGNORE_LOCK: '1' },
  })
  child.on('exit', (c) => (c === 0 ? resolve() : reject(new Error(`fe build ${c}`))))
})

const feTar = path.join(os.tmpdir(), `frontend-dist-${Date.now()}.tgz`)
const canvasTar = path.join(os.tmpdir(), `${MOUNT}-static-${Date.now()}.tgz`)
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-czf', feTar, '-C', path.join(root, 'frontend'), 'dist'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('fe tar'))))
})
await new Promise((resolve, reject) => {
  const staging = path.join(os.tmpdir(), `${MOUNT}-stg-${Date.now()}`)
  fs.mkdirSync(path.join(staging, MOUNT), { recursive: true })
  fs.cpSync(distDir, path.join(staging, MOUNT), { recursive: true })
  const tar = spawn('tar', ['-czf', canvasTar, '-C', staging, MOUNT], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('canvas tar'))))
})

const nginxSnippet = `# --- BEGIN create-canvas (auto) ---
# 旧路径兼容 → 无限画布
location = /create-canvas { return 301 /${MOUNT}/; }
location /create-canvas/ { return 301 /${MOUNT}/; }
location = /hb-canvas { return 301 /${MOUNT}/; }
location /hb-canvas/ { return 301 /${MOUNT}/; }

location = /${MOUNT} { return 301 /${MOUNT}/; }

location /${MOUNT}/ {
    root ${REMOTE_DIR}/public;
    try_files $uri $uri/ /${MOUNT}/index.html;
}

location /create-canvas-api/ {
    proxy_pass http://127.0.0.1:${CANVAS_PORT}/api/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 600s;
}
# --- END create-canvas (auto) ---
`

const conn = new Client()
await new Promise((res, rej) => {
  conn.on('ready', res)
  conn.on('error', rej)
  conn.connect({ host: HOST, port: PORT, username: USER, password: PASS, readyTimeout: 60000 })
})
function exec(cmd, timeout = 180000) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err)
      let out = ''
      const t = setTimeout(() => reject(new Error('timeout')), timeout)
      stream.on('data', (d) => {
        out += d
        process.stdout.write(d)
      })
      stream.stderr.on('data', (d) => {
        out += d
        process.stderr.write(d)
      })
      stream.on('close', (c) => {
        clearTimeout(t)
        c === 0 ? resolve(out) : reject(new Error(out || `exit ${c}`))
      })
    })
  })
}
function upload(local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => (e ? reject(e) : resolve()))
    })
  })
}

const snippetLocal = path.join(os.tmpdir(), `nginx-${MOUNT}-${Date.now()}.conf`)
fs.writeFileSync(snippetLocal, nginxSnippet.replace(/\r\n/g, '\n'))

console.log('==> 上传（不碰 data）')
await upload(feTar, '/tmp/frontend-dist.tgz')
await upload(canvasTar, `/tmp/${MOUNT}-static.tgz`)
await upload(snippetLocal, `/tmp/nginx-${MOUNT}.snippet.conf`)
fs.unlinkSync(feTar)
fs.unlinkSync(canvasTar)
fs.unlinkSync(snippetLocal)

await exec(`
set -e
test -f ${APP}/data/huobao_drama.db
DB_BEFORE=$(stat -c %Y ${APP}/data/huobao_drama.db)

cd ${APP}/frontend && rm -rf dist && tar -xzf /tmp/frontend-dist.tgz && rm -f /tmp/frontend-dist.tgz
grep -R -l "${MOUNT}\\|无限画布" ${APP}/frontend/dist/_nuxt | head -5

rm -rf ${REMOTE_DIR}/public/${MOUNT} ${REMOTE_DIR}/public/hb-canvas
mkdir -p ${REMOTE_DIR}/public
tar -xzf /tmp/${MOUNT}-static.tgz -C ${REMOTE_DIR}/public
rm -f /tmp/${MOUNT}-static.tgz
test -f ${REMOTE_DIR}/public/${MOUNT}/index.html
grep -q '无限画布' ${REMOTE_DIR}/public/${MOUNT}/index.html
! grep -q '火宝' ${REMOTE_DIR}/public/${MOUNT}/index.html

NGX=""
for cand in /etc/nginx/conf.d/ai.weikuaiche.cn.conf /etc/nginx/sites-enabled/ai.weikuaiche.cn /etc/nginx/sites-available/ai.weikuaiche.cn; do
  [ -f "$cand" ] && NGX="$cand" && break
done
[ -n "$NGX" ]
BAK="$NGX.bak.${MOUNT}.$(date +%Y%m%d%H%M%S)"
cp -a "$NGX" "$BAK"
python3 - "$NGX" /tmp/nginx-${MOUNT}.snippet.conf <<'PY'
import re, sys
from pathlib import Path
ngx_path = Path(sys.argv[1])
snippet = Path(sys.argv[2]).read_text()
text = ngx_path.read_text()
pat = re.compile(r"# --- BEGIN create-canvas \\(auto\\) ---.*?# --- END create-canvas \\(auto\\) ---\\n?", re.S)
block = snippet.rstrip() + "\\n"
if pat.search(text):
    text = pat.sub(block, text)
else:
    m = re.search(r"(\\n\\s*location\\s+/\\s*\\{)", text)
    if not m:
        raise SystemExit("cannot find location / {")
    text = text[:m.start()] + "\\n" + block + text[m.start():]
ngx_path.write_text(text)
print("nginx updated:", ngx_path)
PY
nginx -t
systemctl reload nginx

systemctl restart hongguoduanju
for i in $(seq 1 30); do
  code=$(curl -sS -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/health || echo 000)
  if [ "$code" = "200" ]; then echo drama_up; break; fi
  sleep 2
done
systemctl is-active hongguoduanju huobao-canvas
DB_AFTER=$(stat -c %Y ${APP}/data/huobao_drama.db)
test "$DB_BEFORE" = "$DB_AFTER"

curl -sk --http1.1 -o /tmp/ic.html -w "ic:%{http_code}\\n" -H "Host: ai.weikuaiche.cn" https://127.0.0.1/${MOUNT}/
python3 -c "t=open('/tmp/ic.html',errors='ignore').read(); assert '无限画布' in t and '火宝' not in t, t[:300]; print('title_ok')"
curl -sk --http1.1 -o /dev/null -w "old_cc:%{http_code} loc:%{redirect_url}\\n" -H "Host: ai.weikuaiche.cn" https://127.0.0.1/create-canvas/
echo drama_db_mtime_unchanged
`)

conn.end()
console.log(`\n完成：入口 https://ai.weikuaiche.cn/${MOUNT}/ （无限画布）`)
