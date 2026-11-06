/**
 * 倒计时仅设置首页 / 隐藏开放平台 / 实战营剧本助手 / 首页创作工具 2 行
 * frontend only → sync-frontend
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

const tiles = fs.readFileSync(path.join(root, 'frontend/app/constants/home-tool-tiles.js'), 'utf8')
for (const needle of ['一键复刻视频', '无限画布', '剧本助手', 'viral-remake', 'script-assistant']) {
  if (!tiles.includes(needle)) {
    console.error(`home-tool-tiles 缺少 ${needle}`)
    process.exit(1)
  }
}

const indexCss = fs.readFileSync(path.join(root, 'frontend/app/pages/index.vue'), 'utf8')
if (!indexCss.includes('repeat(5, minmax(0, 1fr))')) {
  console.error('首页创作工具未设为 5 列（2 行）')
  process.exit(1)
}

const layout = fs.readFileSync(path.join(root, 'frontend/app/layouts/default.vue'), 'utf8')
if (layout.includes('开放平台') || layout.includes('/open-platform')) {
  console.error('用户菜单仍含开放平台')
  process.exit(1)
}

const course = fs.readFileSync(path.join(root, 'frontend/app/pages/course/index.vue'), 'utf8')
if (!course.includes('打开剧本助手') || !course.includes('/script-assistant')) {
  console.error('实战营缺少剧本助手入口')
  process.exit(1)
}

const studioPanel = fs.readFileSync(path.join(root, 'frontend/app/components/AdminStudioUnifiedPanel.vue'), 'utf8')
if (!studioPanel.includes('ch10-countdown-banner')) {
  console.error('倒计时未放在生成视频(新)面板')
  process.exit(1)
}
const settings = fs.readFileSync(path.join(root, 'frontend/app/pages/settings.vue'), 'utf8')
if (settings.includes('ch10-countdown-banner')) {
  console.error('settings.vue 仍含全页倒计时')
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

await run(['sync-frontend'], 'build + upload frontend dist + restart')
console.log('ui-nav-fixes deployed')
