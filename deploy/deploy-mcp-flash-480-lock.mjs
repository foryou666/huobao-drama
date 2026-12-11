/**
 * MCP 出片硬锁 S 2.5 Flash · 480p。ALLOW_UPLOAD_DB=0
 *   node deploy/deploy-mcp-flash-480-lock.mjs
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
  ['backend/src/constants/mcp-video.ts', 'MCP_LOCKED_VIDEO_MODEL'],
  ['backend/src/constants/mcp-video.ts', 'applyMcpVideoLock'],
  ['backend/src/mcp/tools.ts', 'applyMcpVideoLock'],
  ['backend/src/mcp/tools.ts', '硬锁通道4 · S 2.5 Flash · 480p'],
  ['backend/src/services/agent-im.ts', 'MCP_LOCKED_VIDEO_MODEL'],
  ['backend/src/services/agent-im.ts', 'lockedMcpVideoModel'],
  ['workbuddy-connector/skills/yingguang-video/SKILL.md', 'MCP 出片硬锁'],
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
      'mcp=(root/"backend/src/constants/mcp-video.ts").read_text(encoding="utf-8")',
      'tools=(root/"backend/src/mcp/tools.ts").read_text(encoding="utf-8")',
      'agent=(root/"backend/src/services/agent-im.ts").read_text(encoding="utf-8")',
      'assert "MCP_LOCKED_VIDEO_MODEL" in mcp',
      'assert "applyMcpVideoLock" in mcp and "applyMcpVideoLock" in tools',
      'assert "SEEDANCE_2_5_FLASH" in mcp',
      'assert "480p" in mcp',
      'assert "硬锁通道4 · S 2.5 Flash · 480p" in tools',
      'assert "lockedMcpVideoModel" in agent',
      'assert "MCP_LOCKED_VIDEO_RESOLUTION" in agent',
      'print("MCP_FLASH_480_LOCK_OK")',
      'PY',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> MCP 出片已硬锁 S 2.5 Flash · 480p')
