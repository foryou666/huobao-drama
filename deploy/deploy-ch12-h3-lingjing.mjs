/**
 * 通道12：模型名 H3、1 积分、仅 lingjing。frontend 2.5.40。ALLOW_UPLOAD_DB=0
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
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const comfy = fs.readFileSync(path.join(root, 'backend/src/constants/comfy-h3.ts'), 'utf8')
if (!comfy.includes('COMFY_H3_CREDIT_COST = 1')) {
  console.error('COMFY_H3_CREDIT_COST 不是 1')
  process.exit(1)
}
if (!comfy.includes("return 'H3'")) {
  console.error('模型名未改为 H3')
  process.exit(1)
}

const indexTs = fs.readFileSync(path.join(root, 'backend/src/index.ts'), 'utf8')
if (!indexTs.includes('applyComfyH3OneCreditRestorePricingMigration()')) {
  console.error('缺少 restore 1 积分迁移调用')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.40') {
  console.error('frontend version 不是 2.5.40')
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
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

const verifyJs = `
import Database from 'better-sqlite3';
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true });
const p = db.prepare("SELECT action,cost,label FROM credit_pricing WHERE action='video.generate.comfy_h3.hailuo3'").get();
const meta = db.prepare("SELECT value FROM app_meta WHERE key='credit_pricing_comfy_h3_hailuo3_1_v2'").get();
console.log(JSON.stringify({ pricing: p, restoreMeta: meta?.value || null }, null, 2));
if (!p || Number(p.cost) !== 1) process.exit(2);
if (!String(p.label || '').includes('H3')) process.exit(3);
if (!meta?.value) process.exit(4);
`

await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "COMFY_H3_CREDIT_COST = 1" /opt/hongguoduanju/backend/src/constants/comfy-h3.ts && echo COST_OK',
      "grep -q \"return 'H3'\" /opt/hongguoduanju/backend/src/constants/comfy-h3.ts && echo LABEL_OK",
      'grep -q userCanUseComfyH3Channel /opt/hongguoduanju/backend/src/routes/videos.ts && echo ACCESS_OK',
      'grep -q includeComfyH3 /opt/hongguoduanju/frontend/app/constants/video-channels.js && echo NAV_OK',
      "cat > /opt/hongguoduanju/backend/_verify-ch12.mjs <<'EOF'",
      verifyJs.trim(),
      'EOF',
      'cd /opt/hongguoduanju/backend && node _verify-ch12.mjs',
      'rm -f /opt/hongguoduanju/backend/_verify-ch12.mjs',
      'cd /opt/hongguoduanju/backend && npx --yes tsx -e "import { comfyH3VideoModelLabel, COMFY_H3_CREDIT_COST } from \'./src/constants/comfy-h3.ts\'; console.log(JSON.stringify({ label: comfyH3VideoModelLabel(), cost: COMFY_H3_CREDIT_COST })); if (comfyH3VideoModelLabel()!==\'H3\'||COMFY_H3_CREDIT_COST!==1) process.exit(5);"',
      'grep -q 2.5.40 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.40 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)

console.log('\n==> 通道12：H3 · 1 积分 · 仅 lingjing（2.5.40）')
