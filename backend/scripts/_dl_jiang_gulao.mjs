import fs from 'fs'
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

fs.mkdirSync(path.resolve(deployDir, '../backend/scripts/_8492_faces'), { recursive: true })
await run(['download', '/opt/hongguoduanju/data/static/uploads/cc9adfd6-5efe-464c-98fd-80a5c7dbd78c.png', 'backend/scripts/_8492_faces/jiang_laopingwei.png'])
await run(['download', '/opt/hongguoduanju/data/static/uploads/d7b3690c-6976-40d0-8dba-25edc4b65b4e.png', 'backend/scripts/_8492_faces/jiang_gulao_hold.png'])
await run(['download', '/opt/hongguoduanju/data/static/uploads/f68f1868-38fd-4bb0-9738-1b661befaabf.png', 'backend/scripts/_8492_faces/jiang_pingweixi.png'])
