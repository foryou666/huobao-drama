/**
 * 版本号进设置 + 剧本助手多会话/滚动/本地缓存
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

const env = { ...loadEnvFile(path.join(deployDir, '.env')), ...process.env }
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

const appVue = fs.readFileSync(path.join(root, 'frontend/app/app.vue'), 'utf8')
if (appVue.includes('AppVersionBadge') || appVue.includes('showVersionBadge')) {
  console.error('左下角版本号未移除')
  process.exit(1)
}
if (!fs.existsSync(path.join(root, 'frontend/app/components/AdminVersionPanel.vue'))) {
  console.error('缺少 AdminVersionPanel')
  process.exit(1)
}
const sa = fs.readFileSync(path.join(root, 'backend/src/services/script-assistant.ts'), 'utf8')
if (!sa.includes('listScriptAssistantThreads') || !sa.includes('createScriptAssistantThread')) {
  console.error('剧本助手多会话未就绪')
  process.exit(1)
}
const page = fs.readFileSync(path.join(root, 'frontend/app/pages/script-assistant/index.vue'), 'utf8')
if (!page.includes('sa-sidebar') || !page.includes('新对话')) {
  console.error('剧本助手侧栏未就绪')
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

await run(['sync-backend-src'], 'upload backend src + restart')
await run(['sync-frontend'], 'build + upload frontend dist + restart')
console.log('sa-sessions-version deployed')
