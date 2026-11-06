import fs from 'fs'
import path from 'path'
import { Client } from 'ssh2'
const root = path.resolve('c:/Users/zzyun/Projects/huobao-drama')
const envText = fs.readFileSync(path.join(root, 'deploy/.env'), 'latin1')
for (const line of envText.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({
      host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
      port: Number(process.env.DEPLOY_SSH_PORT || 22),
      username: process.env.DEPLOY_SSH_USER || 'root',
      password: process.env.DEPLOY_SSH_PASSWORD || '',
      readyTimeout: 30000,
    })
  })
}
const conn = await connect()
await new Promise((resolve, reject) => {
  conn.exec('tail -n 40 /opt/hongguoduanju/data/tmp/cuojia-ep9-3dlook.log; echo ---; ps -p $(cat /opt/hongguoduanju/data/tmp/cuojia-ep9-3dlook.pid 2>/dev/null) -o pid,etime,cmd 2>/dev/null || echo gen_dead; echo ---; sqlite3 /opt/hongguoduanju/data/drama_generator.db "SELECT id,status,progress,error_message,file_path FROM image_generations WHERE id>=6595 ORDER BY id;"', (err, stream) => {
    if (err) return reject(err)
    stream.on('data', (d) => process.stdout.write(d))
    stream.stderr.on('data', (d) => process.stderr.write(d))
    stream.on('close', resolve)
  })
})
conn.end()
