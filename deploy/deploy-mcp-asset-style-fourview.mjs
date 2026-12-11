/**
 * MCP 资产生图：风格必问 + 人物四视图。ALLOW_UPLOAD_DB=0
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const text = fs.readFileSync(path.join(deployDir, '.env')).toString('latin1')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'

for (const [rel, needle] of [
  ['backend/src/services/agent-im-assets.ts', 'buildCharacterAssetPrompt'],
  ['backend/src/services/agent-im-assets.ts', 'imageStyleAskText'],
  ['backend/src/services/agent-im.ts', 'awaiting_style'],
  ['backend/src/services/agent-im.ts', 'runAssetGeneration'],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error(`缺少 ${needle} @ ${rel}`)
    process.exit(1)
  }
}

function run(args, label) {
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

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'python3 - <<\'PY\'',
      'from pathlib import Path',
      'root=Path("/opt/hongguoduanju")',
      'assert "awaiting_style" in (root/"backend/src/services/agent-im.ts").read_text(encoding="utf-8")',
      'assert "buildCharacterAssetPrompt" in (root/"backend/src/services/agent-im-assets.ts").read_text(encoding="utf-8")',
      'assert "FOURVIEW_CORE" in (root/"backend/src/services/agent-im-assets.ts").read_text(encoding="utf-8")',
      'print("MCP_ASSET_STYLE_OK")',
      'PY',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> MCP 资产风格必问 + 四视图已发布')
