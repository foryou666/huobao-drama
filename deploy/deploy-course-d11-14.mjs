/** 实训营第11–14天：每天1集 + 知识点改写；第11天 Word 下载不变 */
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
const coursePage = fs.readFileSync(path.join(root, 'frontend/app/pages/course/index.vue'), 'utf8')
const checks = [
  [curriculum.includes("COMIC_COURSE_OPEN_THROUGH_DAY: number | null = 11"), 'OPEN_THROUGH_DAY 须保持 11'],
  [curriculum.includes('NOTES_D11_REF_BRIDGE'), '缺少第11天参考素材知识点'],
  [curriculum.includes('NOTES_D12_LIGHT'), '缺少第12天光影知识点'],
  [curriculum.includes('NOTES_D13_SCENE'), '缺少第13天场景知识点'],
  [curriculum.includes('NOTES_D14_FRAME'), '缺少第14天构图知识点'],
  [curriculum.includes('d11_v6') && curriculum.includes("code: '1-1'"), '第11天须保留键并对齐本站第1集分镜'],
  [curriculum.includes('d12_ep2_v5') && curriculum.includes("code: '2-1'"), '第12天须对齐本站第2集分镜'],
  [curriculum.includes('d13_ep3_v6') && curriculum.includes("code: '3-6'"), '第13天须对齐本站第3集分镜'],
  [curriculum.includes('d14_ep4_v5') && curriculum.includes("code: '4-4B'"), '第14天须对齐本站第4集分镜'],
  [curriculum.includes('function gasShot') && !curriculum.includes('@图片${i + 1}'), '推荐提示词仍含@图片/@音频'],
  [!/day\(14[\s\S]*key: 'd11_v1'/.test(curriculum), '第14天不得占用 d11_v1'],
  [coursePage.includes('第11–14天：每天1集'), '课表阶段兜底未更新'],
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
console.log('\n==> 已部署：实训营第11–14天任务描述对齐本站已出片分镜')
