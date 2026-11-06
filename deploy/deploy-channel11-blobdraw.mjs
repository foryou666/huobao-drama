/**
 * 通道11 BlobDraw（mx-sd-2.5-101010 / 301010）。frontend 2.5.18。
 * ALLOW_UPLOAD_DB=0；密钥从本地 backend/.env 写入线上，不入库。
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
  console.error('缺少 DEPLOY_SSH_PASSWORD（请在 deploy/.env 配置）')
  process.exit(1)
}

const apiKey = String(loadEnvFile(path.join(root, 'backend/.env')).BLOBDRAW_API_KEY || '').trim()
if (!apiKey.startsWith('bd_')) {
  console.error('本地 backend/.env 缺少 BLOBDRAW_API_KEY，中止发布')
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
if (!channels.includes("'/videos/blobdraw'") || !channels.includes("label: '通道11'")) {
  console.error('通道11 未列入导航，中止发布')
  process.exit(1)
}

const adapter = fs.readFileSync(path.join(root, 'backend/src/services/adapters/blobdraw-video.ts'), 'utf8')
const constants = fs.readFileSync(path.join(root, 'backend/src/constants/blobdraw.ts'), 'utf8')
if (!adapter.includes("provider = 'blobdraw'") || !constants.includes('mx-sd-2.5-101010') || !constants.includes('mx-sd-2.5-301010')) {
  console.error('BlobDraw adapter 未就绪，中止发布')
  process.exit(1)
}

const page = fs.readFileSync(path.join(root, 'frontend/app/pages/videos/blobdraw.vue'), 'utf8')
if (!page.includes('blobdraw-mode') || !page.includes('通道11')) {
  console.error('blobdraw.vue 未就绪，中止发布')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.18') {
  console.error('frontend/package.json version 不是 2.5.18，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「通道11 BlobDraw」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)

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
  '    if line.startswith("BLOBDRAW_API_KEY="):',
  '        out.append("BLOBDRAW_API_KEY=" + val)',
  '        found = True',
  '    else:',
  '        out.append(line)',
  'if not found:',
  '    if out and out[-1].strip():',
  '        out.append("")',
  '    out.append("# 通道11 BlobDraw")',
  '    out.append("BLOBDRAW_API_KEY=" + val)',
  'p.write_text("\\n".join(out).rstrip() + "\\n", encoding="utf-8")',
  'print("BLOBDRAW_ENV_OK")',
  'PY',
].join('\n')

await run(['exec', py], '写入线上 BLOBDRAW_API_KEY')
await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'grep -q "^BLOBDRAW_API_KEY=bd_" "$APP/backend/.env" && echo ENV_OK',
      'grep -q "blobdraw" "$APP/backend/src/services/adapters/registry.ts" && echo ADAPTER_OK',
      'test -f "$APP/frontend/dist/index.html" && echo FRONTEND_OK',
      'grep -q "2.5.18" "$APP/frontend/dist/index.html" || grep -q "2.5.18" "$APP/frontend/package.json"',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验通道11',
)

console.log('\n==> 通道11 BlobDraw 2.5.18 已发布')
