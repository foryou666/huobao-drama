import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const text = fs.readFileSync(path.join(deployDir, '.env'), 'utf8')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

const REF_LOCAL = path.join(
  process.env.USERPROFILE || '',
  '.cursor/projects/c-Users-zzyun-Projects-huobao-drama/assets',
  'c__Users_zzyun_AppData_Roaming_Cursor_User_workspaceStorage_90cd4416d6c0c9f02c33a3d96de878f8_images_86f3d0a3f70e87d6210f73d45236c328-7ad04025-35b0-46ff-88a6-3fcb3a906072.jpg',
)

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}
function exec(conn, command, { timeout = 900000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      let stdout = '', stderr = ''
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}
function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const dir = path.posix.dirname(remote.replace(/\\/g, '/'))
      sftp.mkdir(dir, { mode: 0o755 }, () => {
        sftp.fastPut(local, remote, (e) => { sftp.end(); e ? reject(e) : resolve() })
      })
    })
  })
}

if (!fs.existsSync(REF_LOCAL)) {
  console.error('缺少参考图', REF_LOCAL)
  process.exit(1)
}

const conn = await connect()
try {
  console.log('==> upload face ref + job')
  await upload(conn, REF_LOCAL, `${APP}/data/static/images/yuanxiao_face_ref_user.jpg`)
  await upload(conn, path.join(deployDir, '_remote-regen-yuanxiao.mjs'), '/tmp/_remote-regen-yuanxiao.mjs')
  await exec(
    conn,
    `cp /tmp/_remote-regen-yuanxiao.mjs ${APP}/backend/_remote-regen-yuanxiao.mjs && cd ${APP}/backend && APP_DIR=${APP} npx --yes tsx _remote-regen-yuanxiao.mjs`,
  )
  await exec(conn, 'cat /tmp/gas-regen-yuanxiao-result.json')
} finally {
  conn.end()
}
