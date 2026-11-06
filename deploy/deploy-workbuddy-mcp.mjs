/**
 * 部署 WorkBuddy MCP / OAuth / Agent-IM（对齐 LibTV）
 *   node deploy/deploy-workbuddy-mcp.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const deployDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '.')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

function run(args, label) {
  console.log(`\n==> ${label}`)
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir, stdio: 'inherit', env: process.env, shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(['exec', 'systemctl is-active hongguoduanju'], '确认服务 active')
console.log('\n完成：WorkBuddy MCP + OAuth + OpenAPI 会话已上线')
console.log('开放平台页: https://ai.weikuaiche.cn/open-platform')
console.log('MCP: https://ai.weikuaiche.cn/api/v1/mcp')
console.log('OAuth: https://ai.weikuaiche.cn/oauth/authorize')
