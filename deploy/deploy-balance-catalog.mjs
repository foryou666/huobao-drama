/**
 * Apimart 账户余额 + Magi 下架 + 上游模型目录扫描 · 2.5.139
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

for (const [rel, needle] of [
  ['backend/src/services/ops-notify.ts', '/v1/user/balance'],
  ['backend/src/services/ops-notify.ts', '无余额接口'],
  ['backend/src/services/linglu-price-monitor.ts', 'syncLingluModelCatalog'],
  ['backend/src/constants/admin-notify.ts', 'upstream_model_catalog'],
  ['backend/src/constants/linglu.ts', 'LINGLU_RETIRED_VIDEO_MODELS'],
  ['frontend/package.json', '"2.5.139"'],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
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
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "/v1/user/balance" /opt/hongguoduanju/backend/src/services/ops-notify.ts',
      'grep -q syncLingluModelCatalog /opt/hongguoduanju/backend/src/services/linglu-price-monitor.ts',
      'grep -q upstream_model_catalog /opt/hongguoduanju/backend/src/constants/admin-notify.ts',
      'grep -q \'appVersion:"2.5.139"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'cd /opt/hongguoduanju/backend && npx tsx -e "import { runLingluPriceScan } from \'./src/services/linglu-price-monitor.ts\'; import { collectUpstreamBalanceSnapshot } from \'./src/services/ops-notify.ts\'; import { getSpecialOfferPolicy, saveSpecialOfferPolicy } from \'./src/services/special-offer-settings.ts\'; const p=getSpecialOfferPolicy(); saveSpecialOfferPolicy(p); console.log(\'offer_models\', p.models.join(\',\')); const bal=await collectUpstreamBalanceSnapshot(); console.log(\'apimart\', JSON.stringify(bal.apimart)); console.log(\'iblob\', bal.iblob.detail); const scan=await runLingluPriceScan({ skipNotify:false }); console.log(\'catalog\', JSON.stringify(scan.catalog));"',
      'systemctl is-active hongguoduanju',
      'echo BALANCE_CATALOG_OK',
    ].join('\n'),
  ],
  '校验并扫一次目录/余额',
)
console.log('\n==> 余额口径与模型上下线已发布 · 2.5.139')
