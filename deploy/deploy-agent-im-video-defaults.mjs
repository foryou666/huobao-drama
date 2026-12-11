/**
 * Agent-IM / MCP：视频默认 Seedance 2.0 + 480p，画幅必问。
 * ALLOW_UPLOAD_DB=0（仅 backend）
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

const checks = [
  ['backend/src/constants/spark-hub.ts', 'SPARK_HUB_AGENT_DEFAULT_VIDEO_MODEL'],
  ['backend/src/constants/spark-hub.ts', 'SPARK_HUB_AGENT_DEFAULT_RESOLUTION'],
  ['backend/src/services/agent-im.ts', 'awaiting_aspect'],
  ['backend/src/services/agent-im.ts', 'aspectRatioAskText'],
  ['backend/src/mcp/tools.ts', 'SPARK_HUB_AGENT_DEFAULT_VIDEO_MODEL'],
]
for (const [rel, needle] of checks) {
  const body = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!body.includes(needle)) {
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
      'sh=(root/"backend/src/constants/spark-hub.ts").read_text(encoding="utf-8")',
      'assert "SPARK_HUB_AGENT_DEFAULT_VIDEO_MODEL" in sh',
      'assert "SPARK_HUB_AGENT_DEFAULT_RESOLUTION" in sh',
      'assert "SEEDANCE_2_0" in sh',
      'im=(root/"backend/src/services/agent-im.ts").read_text(encoding="utf-8")',
      'assert "awaiting_aspect" in im and "aspectRatioAskText" in im',
      'print("AGENT_IM_VIDEO_DEFAULTS_OK")',
      'PY',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> Agent-IM 视频默认（2.0 / 480p / 画幅必问）已发布')
