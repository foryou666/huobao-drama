/**
 * 备份线上 huobao_drama.db 到服务器 backups/ 并下载到本地 data/backups/
 * 用法: node deploy/backup-remote-db.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const text = fs.readFileSync(path.join(root, 'deploy', '.env')).toString('latin1')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const remoteName = `huobao_drama.backup-${stamp}.db`
const remotePath = `${APP_DIR}/data/backups/${remoteName}`
const localDir = path.join(root, 'data', 'backups')
const localPath = path.join(localDir, remoteName)

const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}

function exec(conn, command, { timeout = 300000 } = {}) {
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
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

function download(conn, remote, local) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      fs.mkdirSync(path.dirname(local), { recursive: true })
      sftp.fastGet(remote, local, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

const conn = await connect()
try {
  console.log('==> 线上一致性拷贝（sqlite3 backup 优先，否则 cp）')
  await exec(conn, `
    set -e
    mkdir -p ${APP_DIR}/data/backups
    DB=${APP_DIR}/data/huobao_drama.db
    OUT=${remotePath}
    if command -v sqlite3 >/dev/null 2>&1; then
      sqlite3 "$DB" ".backup '$OUT'"
    else
      # 用 Node better-sqlite3 做 online backup
      cd ${APP_DIR}/backend && node --input-type=module -e "
        import Database from 'better-sqlite3';
        const src = new Database('${APP_DIR}/data/huobao_drama.db');
        await src.backup('${remotePath}');
        src.close();
        console.log('better-sqlite3 backup ok');
      "
    fi
    ls -lah "$OUT"
    # 简单校验
    cd ${APP_DIR}/backend && node --input-type=module -e "
      import Database from 'better-sqlite3';
      const db = new Database('${remotePath}', { readonly: true });
      const v = db.prepare('SELECT COUNT(*) c, MAX(id) m FROM video_generations').get();
      const t = db.prepare('SELECT COUNT(*) c, MAX(id) m FROM credit_transactions').get();
      console.log(JSON.stringify({ video_generations: v, credit_transactions: t }));
      db.close();
    "
  `, { timeout: 600000 })

  console.log('\n==> 下载到本地')
  await download(conn, remotePath, localPath)
  const mb = (fs.statSync(localPath).size / 1024 / 1024).toFixed(1)
  console.log(`完成: ${localPath} (${mb} MB)`)
  console.log(`服务器: ${remotePath}`)
} finally {
  conn.end()
}
