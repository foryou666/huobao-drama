/**
 * 修复 /create-canvas 无尾斜杠落到 Nuxt 404。
 * - nginx: location = /create-canvas → 301 /create-canvas/
 * - 同步 frontend（菜单硬跳转 + Nuxt 兜底页）
 * 不碰数据库。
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

const layout = fs.readFileSync(path.join(root, 'frontend/app/layouts/default.vue'), 'utf8')
if (!layout.includes('openToolboxExternal')) {
  console.error('default.vue 缺少 openToolboxExternal，中止')
  process.exit(1)
}
if (!fs.existsSync(path.join(root, 'frontend/app/pages/create-canvas/index.vue'))) {
  console.error('缺少 pages/create-canvas/index.vue，中止')
  process.exit(1)
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.42') {
  console.error('frontend version 不是 2.5.42，中止')
  process.exit(1)
}

process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

console.log('==> 本地构建 frontend')
if (fs.existsSync(path.join(root, 'frontend/.nuxt'))) {
  fs.rmSync(path.join(root, 'frontend/.nuxt'), { recursive: true, force: true })
}
await new Promise((resolve, reject) => {
  const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'generate:dist'], {
    cwd: path.join(root, 'frontend'),
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, NUXT_IGNORE_LOCK: '1' },
  })
  child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`build exit ${code}`))))
})

const distDir = path.join(root, 'frontend', 'dist')
const hasCreateCanvas = [...fs.readdirSync(path.join(distDir, '_nuxt'))]
  .filter((f) => f.endsWith('.js'))
  .some((f) => {
    const t = fs.readFileSync(path.join(distDir, '_nuxt', f), 'utf8')
    return t.includes('/create-canvas/') && (t.includes('创作画布') || t.includes('openToolboxExternal') || t.includes('location.assign'))
  })
if (!hasCreateCanvas && !fs.existsSync(path.join(distDir, 'create-canvas', 'index.html'))) {
  console.error('dist 未包含创作画布入口/兜底页，中止')
  process.exit(1)
}

const tmpTar = path.join(os.tmpdir(), `frontend-dist-${Date.now()}.tgz`)
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-czf', tmpTar, '-C', path.join(root, 'frontend'), 'dist'], {
    stdio: 'inherit',
    shell: false,
  })
  tar.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`tar exit ${code}`))))
})

const nginxSnippet = `# --- BEGIN create-canvas (auto) ---
# 无尾斜杠会落到 Nuxt，整页 404；强制跳到静态画布
location = /create-canvas {
    return 301 /create-canvas/;
}

# 创作画布静态（独立目录）
location /create-canvas/ {
    root ${REMOTE_DIR}/public;
    try_files $uri $uri/ /create-canvas/index.html;
}

# 画布存图 API → :${CANVAS_PORT}（与短剧 /api/v1 隔离）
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
await new Promise((resolve, reject) => {
  conn.on('ready', resolve)
  conn.on('error', reject)
  conn.connect({ host: HOST, port: PORT, username: USER, password: PASS, readyTimeout: 60000 })
})

function exec(cmd, timeout = 120000) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err)
      let out = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error('timeout'))
      }, timeout)
      stream.on('data', (d) => (out += d))
      stream.stderr.on('data', (d) => (out += d))
      stream.on('close', (code) => {
        clearTimeout(timer)
        console.log(out.trim())
        code === 0 ? resolve(out) : reject(new Error(`exit ${code}\n${out}`))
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

console.log('==> 上传 frontend/dist')
await upload(tmpTar, '/tmp/frontend-dist.tgz')
fs.unlinkSync(tmpTar)

fs.writeFileSync(path.join(os.tmpdir(), 'nginx-create-canvas.snippet.conf'), nginxSnippet.replace(/\r\n/g, '\n'))
await upload(path.join(os.tmpdir(), 'nginx-create-canvas.snippet.conf'), '/tmp/nginx-create-canvas.snippet.conf')

console.log('==> 安装 frontend + 修补 nginx（不碰 data）')
await exec(`
set -e
test -d ${APP}/data
test -f ${APP}/data/huobao_drama.db
cd ${APP}/frontend && rm -rf dist && tar -xzf /tmp/frontend-dist.tgz && rm -f /tmp/frontend-dist.tgz
test -f ${APP}/frontend/dist/index.html

NGX=/etc/nginx/conf.d/ai.weikuaiche.cn.conf
BAK="$NGX.bak.create-canvas-slash.$(date +%Y%m%d%H%M%S)"
cp -a "$NGX" "$BAK"
python3 - "$NGX" /tmp/nginx-create-canvas.snippet.conf <<'PY'
import re, sys
from pathlib import Path
ngx_path = Path(sys.argv[1])
snippet = Path(sys.argv[2]).read_text()
text = ngx_path.read_text()
pat = re.compile(r"# --- BEGIN create-canvas \\(auto\\) ---.*?# --- END create-canvas \\(auto\\) ---\\n?", re.S)
block = snippet.rstrip() + "\\n"
if not pat.search(text):
    raise SystemExit('create-canvas block missing')
text = pat.sub(block, text)
ngx_path.write_text(text)
print('nginx patched')
PY
nginx -t
systemctl reload nginx
systemctl restart hongguoduanju
sleep 10
systemctl is-active hongguoduanju
systemctl is-active huobao-canvas
curl -sk --http1.1 -o /dev/null -w "slash:%{http_code}\\n" -H "Host: ai.weikuaiche.cn" https://127.0.0.1/create-canvas/
curl -sk --http1.1 -o /dev/null -w "noslash:%{http_code} redirect:%{redirect_url}\\n" -H "Host: ai.weikuaiche.cn" https://127.0.0.1/create-canvas
curl -sk --http1.1 -H "Host: ai.weikuaiche.cn" https://127.0.0.1/create-canvas/ | head -c 120; echo
curl -sS -m 5 -o /dev/null -w "drama:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health
curl -sS -m 5 -o /dev/null -w "canvas_api:%{http_code}\\n" http://127.0.0.1:${CANVAS_PORT}/api/healthz
test -f ${APP}/data/huobao_drama.db && echo drama_db_ok
`)

conn.end()
console.log('\\n完成：打开 https://ai.weikuaiche.cn/create-canvas/')
