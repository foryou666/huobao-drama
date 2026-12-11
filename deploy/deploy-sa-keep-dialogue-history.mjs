/**
 * 剧本助手历史：含台词的长回复不再截成 1200 导致丢词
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

const src = fs.readFileSync(path.join(root, 'backend/src/services/script-assistant.ts'), 'utf8')
for (const needle of [
  'clipHistoryAssistantContent',
  'SCRIPT_ASSISTANT_HISTORY_ASSIST_CLIP_WITH_DIALOGUE',
  '台词锁定·历史截断保底',
  '禁止用「此处填原句」',
]) {
  if (!src.includes(needle)) {
    console.error(`缺少 ${needle}`)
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
      'grep -q clipHistoryAssistantContent /opt/hongguoduanju/backend/src/services/script-assistant.ts',
      'grep -q SCRIPT_ASSISTANT_HISTORY_ASSIST_CLIP_WITH_DIALOGUE /opt/hongguoduanju/backend/src/services/script-assistant.ts',
      'systemctl is-active hongguoduanju',
      'echo SA_KEEP_DIALOGUE_HISTORY_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 剧本助手台词历史保底已发布')
