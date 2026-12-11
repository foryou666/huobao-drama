/**
 * 活动通道上线：特价通道2 下线，特价通道改名活动通道。
 * ALLOW_UPLOAD_DB=0。灵鹿 Key 只写入线上 backend/.env，不打印。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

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

const env = {
  ...loadEnvFile(path.join(deployDir, '.env')),
  ...process.env,
}
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const apiKey = String(loadEnvFile(path.join(root, 'backend/.env')).LINGLU_API_KEY || '').trim()
if (!apiKey.startsWith('sk-') || apiKey.length < 20) {
  console.error('本地 backend/.env 缺少 LINGLU_API_KEY，中止发布')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

function run(args, label) {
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

const channels = fs.readFileSync(path.join(root, 'frontend/app/constants/video-channels.js'), 'utf8')
if (!channels.includes("label: '活动通道'") || channels.includes("label: '特价通道2'")) {
  console.error('导航未改成活动通道，中止发布')
  process.exit(1)
}
if (!channels.includes("VIDEO_CHANNEL_ACCESS_PUBLIC_IDS = ['studio']")) {
  console.error('仅生成视频(新) 仍包含活动通道，中止发布')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.93') {
  console.error('frontend version 不是 2.5.93，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「活动通道」2.5.93')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)
console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)

const py = [
  'python3 - <<\'PY\'',
  'from pathlib import Path',
  `p = Path(${JSON.stringify(`${appDir}/backend/.env`)})`,
  `val = ${JSON.stringify(apiKey)}`,
  'text = p.read_text(encoding="utf-8") if p.exists() else ""',
  'lines = text.splitlines()',
  'out = []',
  'found = False',
  'for line in lines:',
  '    if line.startswith("LINGLU_API_KEY="):',
  '        out.append("LINGLU_API_KEY=" + val)',
  '        found = True',
  '    else:',
  '        out.append(line)',
  'if not found:',
  '    if out and out[-1].strip():',
  '        out.append("")',
  '    out.append("# 活动通道 灵鹿")',
  '    out.append("LINGLU_API_KEY=" + val)',
  'p.write_text("\\n".join(out).rstrip() + "\\n", encoding="utf-8")',
  'print("LINGLU_ENV_OK")',
  'PY',
].join('\n')

await run(['exec', py], '写入线上 LINGLU_API_KEY')
await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'grep -q "^LINGLU_API_KEY=sk-" "$APP/backend/.env" && echo ENV_OK',
      'grep -q "linglu" "$APP/backend/src/services/adapters/registry.ts" && echo ADAPTER_OK',
      'grep -q "活动通道" "$APP/backend/src/constants/special-offer-channel.ts" && echo LABEL_OK',
      'test -f "$APP/frontend/dist/index.html" && echo FRONTEND_OK',
      'grep -R -l "活动通道" "$APP/frontend/dist" >/dev/null && echo NAV_OK',
      'systemctl is-active hongguoduanju',
      'curl -fsS http://127.0.0.1:5679/api/v1/health',
      'echo',
    ].join('\n'),
  ],
  '校验活动通道',
)

console.log('\n==> 活动通道 2.5.93 已发布，未上传数据库')
