/**
 * 修复通道10 计价多乘 ×10（价表已是本站 1:100，勿再乘上游倍率）。
 * 仅同步 backend + 校验；不上传 DB。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  const k = m[1]
  const v = m[2].replace(/^["']|["']$/g, '').trim()
  if (process.env[k] == null) process.env[k] = v
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'

const spark = fs.readFileSync(path.join(root, 'backend/src/constants/spark-hub.ts'), 'utf8')
if (/from\s+['"]\.\/xingyuemeng-web\.js['"]/.test(spark) || /\*\s*XINGYUEMENG_UPSTREAM_TO_USER_CREDIT_RATIO/.test(spark)) {
  console.error('spark-hub.ts 仍在用上游 ×10 倍率扣费，中止')
  process.exit(1)
}
if (!spark.includes('SPARK_HUB_SITE_CREDITS_PER_YUAN')) {
  console.error('缺少 SPARK_HUB_SITE_CREDITS_PER_YUAN，中止')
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

const verifyJs = `
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
// 用 tsx 更稳；这里直接 grep + 简易 node 脚本读编译前源码常量
import fs from 'fs';
const src = fs.readFileSync('/opt/hongguoduanju/backend/src/constants/spark-hub.ts','utf8');
if (src.includes('XINGYUEMENG_UPSTREAM_TO_USER_CREDIT_RATIO')) process.exit(2);
if (!src.includes('SPARK_HUB_SITE_CREDITS_PER_YUAN')) process.exit(3);
console.log('SOURCE_OK');
`

await run(
  [
    'exec',
    [
      'set -e',
      "grep -q SPARK_HUB_SITE_CREDITS_PER_YUAN /opt/hongguoduanju/backend/src/constants/spark-hub.ts && echo FIX_MARKER_OK",
      "! grep -E 'from .\\\\./xingyuemeng-web|\\\\* XINGYUEMENG_UPSTREAM_TO_USER_CREDIT_RATIO' /opt/hongguoduanju/backend/src/constants/spark-hub.ts && echo NO_RATIO_OK",
      'cd /opt/hongguoduanju/backend && npx --yes tsx -e "import { resolveSparkHubUserCreditCost, SPARK_HUB_VIDEO_MODELS } from \'./src/constants/spark-hub.ts\'; const a=resolveSparkHubUserCreditCost(SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST,5,\'480p\'); const b=resolveSparkHubUserCreditCost(SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5,15,\'480p\'); console.log(JSON.stringify({fast5:a,s25_15:b})); if(a!==300||b!==1800) process.exit(4);"',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验通道10计价',
)

console.log('\n==> 通道10 ×10 多扣已修复（Fast 5s=300，S2.5 15s 480p=1800）')
