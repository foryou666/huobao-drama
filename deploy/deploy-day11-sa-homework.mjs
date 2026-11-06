/**
 * 剧本助手上传修复 + 第11天主剧本 Word + 人物四视图出图 + 作业素材不可复用
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const curriculum = fs.readFileSync(path.join(root, 'backend/src/data/comic-course-curriculum.ts'), 'utf8')
const media = fs.readFileSync(path.join(root, 'backend/src/services/script-assistant-media.ts'), 'utf8')
const course = fs.readFileSync(path.join(root, 'backend/src/services/comic-course.ts'), 'utf8')
const saPage = fs.readFileSync(path.join(root, 'frontend/app/pages/script-assistant/index.vue'), 'utf8')
const coursePage = fs.readFileSync(path.join(root, 'frontend/app/pages/course/index.vue'), 'utf8')
const docx = path.join(root, 'frontend/public/course/scripts/重回事故前，我停了整座城的燃气一卡.docx')

const checks = [
  [curriculum.includes("COMIC_COURSE_OPEN_THROUGH_DAY: number | null = 11"), 'OPEN_THROUGH_DAY 未设为 11'],
  [curriculum.includes("2026-11-03"), '第11天生效日未设为 2026-11-03'],
  [curriculum.includes('CAMP_SCRIPT_DOWNLOAD'), '缺少剧本下载资料'],
  [curriculum.includes('d11_v6'), '第11天未满6条视频'],
  [media.includes('applyCharacterAssetImageRules') && media.includes('16:9'), '人物四视图出图未就绪'],
  [course.includes('assertResourcesNotReused'), '作业素材去重未就绪'],
  [saPage.includes('extractScriptAssistantLocalFile'), '剧本助手本地抽文本未就绪'],
  [coursePage.includes('day-materials'), '课程下载入口未就绪'],
  [fs.existsSync(docx), '缺少主剧本 Word'],
  [fs.existsSync(path.join(root, 'frontend/app/utils/script-assistant-extract.js')), '缺少 extract 工具'],
]
for (const [ok, msg] of checks) {
  if (!ok) {
    console.error(msg)
    process.exit(1)
  }
}

function run(cmd) {
  return new Promise((resolve, reject) => {
    console.log('\n==>', cmd)
    const child = spawn(process.execPath, ['remote.mjs', cmd], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

await run('sync-backend-src')
await run('sync-frontend')
console.log('\n==> 已部署：剧本助手上传、第11天主剧本 Word、人物四视图出图、作业不可复用')
