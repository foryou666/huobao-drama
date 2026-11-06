import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const deployDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../deploy')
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
function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir, stdio: 'inherit', env: process.env, shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
  })
}

const scriptAbs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_pack_tailor_ep7_clips.mjs')
const localZip = path.join(os.homedir(), 'Downloads', 'tailor-ep7-clips.zip')
await run(['upload', scriptAbs, '/opt/hongguoduanju/backend/scripts/_pack_tailor_ep7_clips.mjs'])
await run([
  'exec',
  'cd /opt/hongguoduanju/backend && npx tsx scripts/_pack_tailor_ep7_clips.mjs; ls -lh /tmp/tailor-ep7-clips.zip',
])
await run(['download', '/tmp/tailor-ep7-clips.zip', localZip])
console.log('LOCAL', localZip, fs.existsSync(localZip) ? fs.statSync(localZip).size : 'missing')
