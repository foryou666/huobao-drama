/**
 * 线上隔离部署「创作画布」
 * - 只写 /opt/huobao-canvas
 * - 绝不上传短剧 DB / 不 restart hongguoduanju
 * - nginx 仅追加 /create-canvas* location 后 reload
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { execFileSync } from 'child_process'
import { Client } from 'ssh2'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const deployDir = __dirname
const canvasRoot = path.resolve(root, '..', 'huobao-canvas')
const webDir = path.join(canvasRoot, 'apps', 'web')
const serverDir = path.join(canvasRoot, 'apps', 'server')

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

const envFile = loadEnvFile(path.join(deployDir, '.env'))
for (const [k, v] of Object.entries(envFile)) {
  if (process.env[k] == null) process.env[k] = v
}

const HOST = process.env.DEPLOY_SSH_HOST || '8.160.163.57'
const PORT = Number(process.env.DEPLOY_SSH_PORT || 22)
const USER = process.env.DEPLOY_SSH_USER || 'root'
const PASS = process.env.DEPLOY_SSH_PASSWORD || ''
const REMOTE_DIR = process.env.CREATE_CANVAS_DIR || '/opt/huobao-canvas'
const DRAMA_APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const CANVAS_PORT = Number(process.env.CREATE_CANVAS_PORT || 16812)

if (!PASS) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
if (!fs.existsSync(webDir)) {
  console.error('找不到画布仓库:', canvasRoot)
  process.exit(1)
}

console.log('=== 隔离部署创作画布 ===')
console.log('- 主机:', HOST)
console.log('- 画布目录:', REMOTE_DIR)
console.log('- 短剧目录(只读校验):', DRAMA_APP)
console.log('- 不上传短剧 data / 不 restart 主服务')

function runLocal(cmd, args, cwd, extraEnv = {}) {
  console.log(`\n$ ${cmd} ${args.join(' ')}`)
  execFileSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
    shell: process.platform === 'win32',
  })
}

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
runLocal(npmCmd, ['run', 'build'], webDir, {
  VITE_BASE: '/create-canvas/',
  VITE_DRAMA_MODE: '1',
  VITE_DRAMA_API_BASE: '/api/v1',
  VITE_CANVAS_API_PREFIX: '/create-canvas-api',
})

const distDir = path.join(webDir, 'dist')
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('构建失败：无 dist/index.html')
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

const staging = path.join(deployDir, '.tmp-create-canvas')
fs.rmSync(staging, { recursive: true, force: true })
// public/create-canvas/* 配合 nginx root
fs.mkdirSync(path.join(staging, 'public', 'create-canvas'), { recursive: true })
fs.mkdirSync(path.join(staging, 'server'), { recursive: true })
fs.cpSync(distDir, path.join(staging, 'public', 'create-canvas'), { recursive: true })
fs.cpSync(path.join(serverDir, 'src'), path.join(staging, 'server', 'src'), { recursive: true })
fs.copyFileSync(path.join(serverDir, 'package.json'), path.join(staging, 'server', 'package.json'))
// engine.js 通过 ../../web/src 复用前端协议模块（与 monorepo 布局一致）
fs.mkdirSync(path.join(staging, 'web'), { recursive: true })
fs.cpSync(path.join(webDir, 'src'), path.join(staging, 'web', 'src'), { recursive: true })

const nginxSnippet = `# --- BEGIN create-canvas (auto) ---
# 无尾斜杠会落到 Nuxt，整页 404；强制跳到静态画布
location = /create-canvas {
    return 301 /create-canvas/;
}

# 创作画布静态（独立目录）
location /create-canvas/ {
    root ${REMOTE_DIR}/public;
    # hash 路由下深链不再依赖 try_files 回退；仍保留以兼容旧书签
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
fs.writeFileSync(path.join(staging, 'nginx-create-canvas.snippet.conf'), nginxSnippet)

fs.writeFileSync(
  path.join(staging, 'huobao-canvas.service'),
  `[Unit]
Description=Huobao Create Canvas (isolated from hongguoduanju)
After=network.target

[Service]
Type=simple
WorkingDirectory=${REMOTE_DIR}/server
Environment=PORT=${CANVAS_PORT}
Environment=DATA_DIR=${REMOTE_DIR}/data
Environment=NODE_ENV=production
ExecStart=/usr/bin/node src/index-storage.js
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
`,
)

let bootstrap = fs.readFileSync(path.join(deployDir, 'create-canvas-remote-bootstrap.sh'), 'utf8')
bootstrap = bootstrap
  .replaceAll('/opt/huobao-canvas', REMOTE_DIR)
  .replaceAll('/opt/hongguoduanju', DRAMA_APP)
bootstrap = `REMOTE_DIR='${REMOTE_DIR}'
DRAMA_APP='${DRAMA_APP}'
CANVAS_PORT='${CANVAS_PORT}'
export REMOTE_DIR DRAMA_APP CANVAS_PORT
` + bootstrap
// bootstrap 里仍用 web-dist，改成 public
bootstrap = bootstrap
  .replaceAll('web-dist', 'public/create-canvas')
  .replaceAll('mkdir -p "$REMOTE_DIR/public/create-canvas"', 'mkdir -p "$REMOTE_DIR/public" "$REMOTE_DIR/public/create-canvas" "$REMOTE_DIR/server" "$REMOTE_DIR/data"')
  .replace(
    'find "$REMOTE_DIR/public/create-canvas" -mindepth 1 -maxdepth 1 -exec rm -rf {} +',
    'rm -rf "$REMOTE_DIR/public/create-canvas"\nmkdir -p "$REMOTE_DIR/public/create-canvas"',
  )
  .replace(
    'cp -a "$UPLOAD/public/create-canvas/." "$REMOTE_DIR/public/create-canvas/"',
    'cp -a "$UPLOAD/public/." "$REMOTE_DIR/public/"',
  )

// Fix the install section more carefully by rewriting lines in the shell file
bootstrap = fs.readFileSync(path.join(deployDir, 'create-canvas-remote-bootstrap.sh'), 'utf8')
bootstrap = `#!/bin/bash
set -euo pipefail
REMOTE_DIR='${REMOTE_DIR}'
DRAMA_APP='${DRAMA_APP}'
CANVAS_PORT='${CANVAS_PORT}'
UPLOAD='/tmp/create-canvas-upload'

echo "[1] 安全检查"
test -d "$DRAMA_APP/data"
test -d "$UPLOAD"
if [ "$REMOTE_DIR" = "$DRAMA_APP" ]; then echo FATAL; exit 1; fi
mkdir -p "$REMOTE_DIR/public" "$REMOTE_DIR/server" "$REMOTE_DIR/data"

echo "[2] 安装到 $REMOTE_DIR"
rm -rf "$REMOTE_DIR/public/create-canvas"
mkdir -p "$REMOTE_DIR/public"
cp -a "$UPLOAD/public/." "$REMOTE_DIR/public/"
rm -rf "$REMOTE_DIR/server/src" "$REMOTE_DIR/web"
cp -a "$UPLOAD/server/." "$REMOTE_DIR/server/"
cp -a "$UPLOAD/web" "$REMOTE_DIR/web"
install -m 644 "$UPLOAD/huobao-canvas.service" /etc/systemd/system/huobao-canvas.service
cp "$UPLOAD/nginx-create-canvas.snippet.conf" "$REMOTE_DIR/nginx-create-canvas.snippet.conf"

echo "[3] systemd"
systemctl daemon-reload
systemctl enable huobao-canvas.service
systemctl restart huobao-canvas.service
sleep 2
systemctl is-active huobao-canvas.service
curl -sS -m 5 -o /dev/null -w "canvas_health:%{http_code}\\n" "http://127.0.0.1:\${CANVAS_PORT}/api/healthz"

echo "[4] nginx"
NGX=""
for cand in /etc/nginx/sites-enabled/ai.weikuaiche.cn /etc/nginx/sites-available/ai.weikuaiche.cn /etc/nginx/conf.d/ai.weikuaiche.cn.conf; do
  [ -f "$cand" ] && NGX="$cand" && break
done
[ -z "$NGX" ] && NGX=$(grep -RIl "server_name[[:space:]]\\+ai.weikuaiche.cn" /etc/nginx 2>/dev/null | head -n1 || true)
if [ -z "$NGX" ]; then
  echo "WARN: 未找到 nginx conf，snippet 已放 $REMOTE_DIR"
else
  BAK="$NGX.bak.create-canvas.$(date +%Y%m%d%H%M%S)"
  cp -a "$NGX" "$BAK"
  echo "nginx backup: $BAK"
  python3 - "$NGX" "$UPLOAD/nginx-create-canvas.snippet.conf" <<'PY'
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
  echo "nginx reloaded"
fi

echo "[5] 短剧主服务"
systemctl is-active hongguoduanju || true
curl -sS -m 5 -o /dev/null -w "drama_health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health || true
ls -ld "$DRAMA_APP/data" "$REMOTE_DIR/data"

echo "[6] 冒烟"
curl -sS -m 8 -o /dev/null -w "page:%{http_code}\\n" https://ai.weikuaiche.cn/create-canvas/ || true
curl -sS -m 5 -o /dev/null -w "api:%{http_code}\\n" https://ai.weikuaiche.cn/create-canvas-api/healthz || true
echo DONE
`
fs.writeFileSync(path.join(staging, 'remote-bootstrap.sh'), bootstrap.replace(/\r\n/g, '\n'))

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ host: HOST, port: PORT, username: USER, password: PASS, readyTimeout: 60000 })
  })
}

function exec(conn, command, timeout = 600000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout: ${command.slice(0, 80)}`))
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

function uploadDir(conn, localDir, remoteDir) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const upload = (local, remote) =>
        new Promise((res, rej) => {
          const st = fs.statSync(local)
          if (st.isDirectory()) {
            sftp.mkdir(remote, { mode: 0o755 }, () => {
              Promise.all(
                fs.readdirSync(local).map((name) => upload(path.join(local, name), `${remote}/${name}`)),
              )
                .then(res)
                .catch(rej)
            })
          } else {
            sftp.fastPut(local, remote, (e) => (e ? rej(e) : res()))
          }
        })
      upload(localDir, remoteDir)
        .then(() => {
          sftp.end()
          resolve()
        })
        .catch((e) => {
          sftp.end()
          reject(e)
        })
    })
  })
}

const conn = await connect()
try {
  console.log('\n==> 上传 /tmp/create-canvas-upload')
  await exec(conn, 'rm -rf /tmp/create-canvas-upload && mkdir -p /tmp/create-canvas-upload')
  await uploadDir(conn, staging, '/tmp/create-canvas-upload')
  await exec(conn, 'chmod +x /tmp/create-canvas-upload/remote-bootstrap.sh && bash /tmp/create-canvas-upload/remote-bootstrap.sh')
  console.log('\n完成')
  console.log('打开: https://ai.weikuaiche.cn/create-canvas/')
  console.log('登录: 设置页账号，或 ?token=短剧JWT')
} finally {
  conn.end()
}
