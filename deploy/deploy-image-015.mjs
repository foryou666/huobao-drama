/**
 * 生图统一 0.15 元 = 15 积分。ALLOW_UPLOAD_DB=0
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

const constants = fs.readFileSync(path.join(root, 'backend/src/constants/credit-actions.ts'), 'utf8')
if (!constants.includes('export const IMAGE_CREDIT_COST = 15')) {
  console.error('IMAGE_CREDIT_COST 不是 15，中止')
  process.exit(1)
}
if (!constants.includes('export const APIMART_IMAGE_1K_CREDIT_COST = 15')) {
  console.error('APIMART 1K 不是 15，中止')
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
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "IMAGE_CREDIT_COST = 15" /opt/hongguoduanju/backend/src/constants/credit-actions.ts && echo COST_OK',
      'grep -q applyImage015YuanCreditPricingMigration /opt/hongguoduanju/backend/src/index.ts && echo MIGRATE_OK',
      'sleep 2',
      `cd /opt/hongguoduanju/backend && NODE_PATH=/opt/hongguoduanju/backend/node_modules node -e "
const Database=require('better-sqlite3');
const db=new Database('/opt/hongguoduanju/data/huobao_drama.db',{readonly:true});
const rows=db.prepare(\\"SELECT action,cost FROM credit_pricing WHERE action LIKE 'image.generate%' OR action IN ('character.image','character.transform','character.outfit','scene.image','grid.generate','storyboard.blocking') ORDER BY action\\").all();
console.log(JSON.stringify(rows));
"`,
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 生图 15 积分（0.15 元）已发布')
