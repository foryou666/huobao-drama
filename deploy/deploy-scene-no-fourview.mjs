/**
 * 修复：场景提示词误强制成角色四视图
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env')).toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'

const be = fs.readFileSync(path.join(root, 'backend/src/services/agent-im-assets.ts'), 'utf8')
if (!be.includes('looksLikeSceneAssetPrompt') || !be.includes('场景意图优先')) {
  console.error('agent-im-assets 修复未就绪')
  process.exit(1)
}
const route = fs.readFileSync(path.join(root, 'backend/src/routes/images.ts'), 'utf8')
if (!route.includes('sceneId: body.scene_id')) {
  console.error('images.ts 未传 sceneId')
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

await run(['sync-backend-src'], '同步 backend/src + 重启')

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const verify = [
  'set -e',
  `grep -q looksLikeSceneAssetPrompt ${APP}/backend/src/services/agent-im-assets.ts && echo BE_OK`,
  `grep -q 'sceneId: body.scene_id' ${APP}/backend/src/routes/images.ts && echo BE2_OK`,
  'systemctl is-active hongguoduanju',
  `cd ${APP}/backend && npx --yes tsx -e "import { enforceCharacterFourViewPrompt } from './src/services/agent-im-assets.ts'; const p='纯场景空镜，画面中没有任何人物；【场景·助老食堂】内景'; const o=enforceCharacterFourViewPrompt(p); console.log('VERIFY', JSON.stringify({ enforced:o.enforced, head:o.prompt.slice(0,40) })); if(o.enforced) process.exit(2)"`,
].join('\n')

console.log('\n==> 校验')
await new Promise((resolve, reject) => {
  const conn = new Client()
  conn
    .on('ready', () => {
      conn.exec(verify, (err, stream) => {
        if (err) {
          conn.end()
          return reject(err)
        }
        let out = ''
        stream.on('data', (d) => {
          const s = d.toString()
          out += s
          process.stdout.write(s)
        })
        stream.stderr.on('data', (d) => process.stderr.write(d))
        stream.on('close', (code) => {
          conn.end()
          if (code !== 0) return reject(new Error('verify exit ' + code))
          if (!out.includes('BE_OK') || !out.includes('"enforced":false')) {
            return reject(new Error('校验失败'))
          }
          resolve()
        })
      })
    })
    .on('error', reject)
    .connect({
      host: process.env.DEPLOY_SSH_HOST,
      port: +(process.env.DEPLOY_SSH_PORT || 22),
      username: process.env.DEPLOY_SSH_USER || 'root',
      password: process.env.DEPLOY_SSH_PASSWORD,
      readyTimeout: 60000,
    })
})

console.log('\nDONE: 场景提示词不再被强制成角色四视图')
