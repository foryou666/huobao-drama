import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const DEST = 'C:\\Users\\zzyun\\Desktop\\风行离婚后我认回了董事长亲妈\\40集以后'
const REMOTE_TAR = '/tmp/qiao1-ep40.tar'
const LOCAL_TAR = path.join(DEST, '_pack.tar')

const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function connect() {
  if (!cfg.password) throw new Error('缺少 DEPLOY_SSH_PASSWORD')
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 10000, keepaliveCountMax: 12 })
  })
}

function exec(conn, command, timeout = 600000) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout after ${timeout}ms`))
      }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({ stdout, stderr })
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => {
        stdout += d
        process.stdout.write(d)
      })
      stream.stderr.on('data', (d) => {
        stderr += d
        process.stderr.write(d)
      })
    })
  })
}

function download(conn, remotePath, localPath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      fs.mkdirSync(path.dirname(localPath), { recursive: true })
      sftp.fastGet(remotePath, localPath, (getErr) => {
        sftp.end()
        if (getErr) reject(getErr)
        else resolve(localPath)
      })
    })
  })
}

function runTarExtract(tarPath, destDir) {
  return new Promise((resolve, reject) => {
    const child = spawn('tar', ['-xf', tarPath, '-C', destDir], { stdio: 'inherit', shell: false })
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`tar extract exit ${code}`)))
  })
}

const conn = await connect()
try {
  console.log('==> pack on server')
  await exec(conn, `
    set -e
    cp /tmp/qiao1-pack-ep40.mjs /opt/hongguoduanju/backend/scripts/qiao1-pack-ep40.mjs
    cd /opt/hongguoduanju/backend && node scripts/qiao1-pack-ep40.mjs
    rm -f ${REMOTE_TAR}
    tar -cf ${REMOTE_TAR} -C /tmp/qiao1-ep40-pack .
    ls -lh ${REMOTE_TAR}
    find /tmp/qiao1-ep40-pack -type f | wc -l
  `, 300000)

  fs.mkdirSync(DEST, { recursive: true })
  console.log('==> download tar')
  await download(conn, REMOTE_TAR, LOCAL_TAR)
  const st = fs.statSync(LOCAL_TAR)
  console.log('downloaded', (st.size / 1024 / 1024).toFixed(1), 'MB')

  console.log('==> extract')
  await runTarExtract(LOCAL_TAR, DEST)
  fs.unlinkSync(LOCAL_TAR)

  await exec(conn, `rm -rf /tmp/qiao1-ep40-pack ${REMOTE_TAR}`, 60000)
} finally {
  conn.end()
}

const folders = fs.readdirSync(DEST).filter((n) => fs.statSync(path.join(DEST, n)).isDirectory())
let files = 0
for (const f of folders) {
  files += fs.readdirSync(path.join(DEST, f)).filter((n) => n.toLowerCase().endsWith('.mp4')).length
}
console.log(`done folders=${folders.length} files=${files} dest=${DEST}`)
