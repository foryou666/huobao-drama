/**
 * 生成视频(新) 音色严格按项目过滤。frontend 2.5.69。ALLOW_UPLOAD_DB=0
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
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const composer = fs.readFileSync(
  path.join(root, 'frontend/app/components/VideoStudioComposer.vue'),
  'utf8',
)
for (const needle of ['scopedVoiceAssets', 'voiceBelongsToDrama', 'await loadVoiceAssets(dramaId.value)']) {
  if (!composer.includes(needle)) {
    console.error(`VideoStudioComposer 缺少 ${needle}，中止`)
    process.exit(1)
  }
}

const modal = fs.readFileSync(
  path.join(root, 'frontend/app/components/VoiceAssetPickerModal.vue'),
  'utf8',
)
if (!modal.includes('scopedDramaId') || !modal.includes('await reloadVoices()')) {
  console.error('VoiceAssetPickerModal 未按项目过滤，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.69') {
  console.error('frontend version 不是 2.5.69')
  process.exit(1)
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

await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q \'appVersion:"2.5.69"\' /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 音色按项目过滤  2.5.69 已发布')
