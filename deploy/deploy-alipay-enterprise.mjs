/**
 * 切换支付宝为企业应用 2021006171628445 + 上传证书。ALLOW_UPLOAD_DB=0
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

const NEW_APP_ID = '2021006171628445'
const priv = fs.readFileSync(path.join(root, 'backend/certs/alipay_app_private.pem'), 'utf8')
const pub = fs.readFileSync(path.join(root, 'backend/certs/alipay_public.pem'), 'utf8')
if (!priv.includes('BEGIN PRIVATE KEY') || !pub.includes('BEGIN PUBLIC KEY')) {
  console.error('本地证书不完整')
  process.exit(1)
}

const envPath = path.join(root, 'backend/.env')
let envText = fs.readFileSync(envPath, 'utf8')
if (!/^ALIPAY_APP_ID=/m.test(envText)) {
  console.error('backend/.env 缺少 ALIPAY_APP_ID')
  process.exit(1)
}
envText = envText.replace(/^ALIPAY_APP_ID=.*$/m, `ALIPAY_APP_ID=${NEW_APP_ID}`)
if (!/^ALIPAY_ENABLED=/m.test(envText)) envText += `\nALIPAY_ENABLED=1\n`
else envText = envText.replace(/^ALIPAY_ENABLED=.*$/m, 'ALIPAY_ENABLED=1')
fs.writeFileSync(envPath, envText)
console.log('local .env APP_ID ->', NEW_APP_ID)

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

await run(
  ['upload', path.join(root, 'backend/certs/alipay_app_private.pem'), '/opt/hongguoduanju/backend/certs/alipay_app_private.pem'],
  '上传应用私钥',
)
await run(
  ['upload', path.join(root, 'backend/certs/alipay_public.pem'), '/opt/hongguoduanju/backend/certs/alipay_public.pem'],
  '上传支付宝公钥',
)
await run(
  [
    'exec',
    [
      'set -e',
      'chmod 600 /opt/hongguoduanju/backend/certs/alipay_app_private.pem',
      'chmod 644 /opt/hongguoduanju/backend/certs/alipay_public.pem',
      'openssl pkey -in /opt/hongguoduanju/backend/certs/alipay_app_private.pem -noout && echo PRIV_OK',
      'openssl pkey -pubin -in /opt/hongguoduanju/backend/certs/alipay_public.pem -noout && echo PUB_OK',
      // patch remote .env APP_ID
      [
        'python3 - <<\'PY\'',
        'from pathlib import Path',
        'p = Path("/opt/hongguoduanju/backend/.env")',
        'text = p.read_text(encoding="utf-8")',
        'lines = text.splitlines()',
        'out = []',
        'seen = set()',
        'pairs = {',
        `  "ALIPAY_APP_ID": "${NEW_APP_ID}",`,
        '  "ALIPAY_ENABLED": "1",',
        '  "ALIPAY_PRIVATE_KEY_PATH": "./certs/alipay_app_private.pem",',
        '  "ALIPAY_PUBLIC_KEY_PATH": "./certs/alipay_public.pem",',
        '  "ALIPAY_NOTIFY_URL": "https://ai.weikuaiche.cn/api/v1/payments/alipay/notify",',
        '  "ALIPAY_RETURN_URL": "https://ai.weikuaiche.cn/recharge",',
        '}',
        'for line in lines:',
        '    if not line or line.startswith("#") or "=" not in line:',
        '        out.append(line); continue',
        '    k, _, v = line.partition("=")',
        '    k = k.strip()',
        '    if k in pairs:',
        '        out.append(f"{k}={pairs[k]}")',
        '        seen.add(k)',
        '    else:',
        '        out.append(line)',
        'for k, v in pairs.items():',
        '    if k not in seen: out.append(f"{k}={v}")',
        'p.write_text("\\n".join(out) + "\\n", encoding="utf-8")',
        'print("ENV_OK", pairs["ALIPAY_APP_ID"])',
        'PY',
      ].join('\n'),
      'grep -E "^ALIPAY_APP_ID=|^ALIPAY_ENABLED=" /opt/hongguoduanju/backend/.env',
      'systemctl restart hongguoduanju',
      'sleep 2',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '更新线上 env + 证书校验 + 重启',
)

await run(
  [
    'exec',
    [
      'set -e',
      'cd /opt/hongguoduanju/backend',
      'node --input-type=module <<\'NODE\'',
      'import fs from "fs"',
      'import crypto from "crypto"',
      'const env = Object.fromEntries(fs.readFileSync(".env","utf8").split(/\\r?\\n/).map(l=>l.match(/^([^#=]+)=(.*)$/)).filter(Boolean).map(m=>[m[1].trim(),m[2].trim()]))',
      'if (env.ALIPAY_APP_ID !== "2021006171628445") throw new Error("bad app id "+env.ALIPAY_APP_ID)',
      'const priv = fs.readFileSync("certs/alipay_app_private.pem","utf8")',
      'const pub = fs.readFileSync("certs/alipay_public.pem","utf8")',
      'crypto.createPrivateKey(priv); crypto.createPublicKey(pub)',
      'const biz={out_trade_no:"ALI"+Date.now(),product_code:"FAST_INSTANT_TRADE_PAY",total_amount:"0.01",subject:"企业应用探测"}',
      'const params={app_id:env.ALIPAY_APP_ID,method:"alipay.trade.page.pay",format:"JSON",charset:"utf-8",sign_type:"RSA2",timestamp:new Date().toISOString().slice(0,19).replace("T"," "),version:"1.0",notify_url:env.ALIPAY_NOTIFY_URL,return_url:env.ALIPAY_RETURN_URL,biz_content:JSON.stringify(biz)}',
      'const content=Object.keys(params).sort().map(k=>k+"="+params[k]).join("&")',
      'params.sign=crypto.createSign("RSA-SHA256").update(content,"utf8").sign(priv,"base64")',
      'const url=(env.ALIPAY_GATEWAY||"https://openapi.alipay.com/gateway.do")+"?"+Object.keys(params).map(k=>encodeURIComponent(k)+"="+encodeURIComponent(params[k])).join("&")',
      'const resp=await fetch(url,{redirect:"manual"})',
      'const body=await resp.text()',
      'const ok=/支付宝|alipay|cashier|支付/i.test(body) || [301,302,303].includes(resp.status)',
      'const bad=/insufficient-isv-permissions|签名错误|验签错误|无效的签名/.test(body)',
      'console.log("app_id", env.ALIPAY_APP_ID)',
      'console.log("http", resp.status)',
      'console.log("page_pay_ok", ok)',
      'console.log("perm_error", bad)',
      'if (bad) process.exit(2)',
      'if (!ok) { console.log(body.replace(/\\s+/g," ").slice(0,300)); process.exit(3) }',
      'NODE',
      'grep -q "RECHARGE_ALIPAY_VISIBLE = true" /opt/hongguoduanju/backend/src/constants/recharge.ts && echo ALIPAY_VISIBLE',
    ].join('\n'),
  ],
  '线上 page.pay 探测',
)

console.log('\n==> 企业支付宝应用已切换并发布')
