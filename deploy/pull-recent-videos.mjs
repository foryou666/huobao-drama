/**
 * 拉取服务器上「今天 0 点之后」改动的视频到本地，供快照回滚前兜底。
 * 用法: node deploy/pull-recent-videos.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'
import { spawn } from 'child_process'
import os from 'os'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const text = fs.readFileSync(path.join(root, 'deploy', '.env')).toString('latin1')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const OUT_DIR = path.join(root, 'data', 'recovery', `videos-since-midnight-${stamp}`)
const REMOTE_VIDEOS = `${APP_DIR}/data/static/videos`
// 服务器时区按 CST：今天 0 点 = 今天本地日界
const SINCE = '2026-08-30 00:00:00'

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
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}

function exec(conn, command, { timeout = 600000 } = {}) {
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
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

function downloadFile(conn, remotePath, localPath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      fs.mkdirSync(path.dirname(localPath), { recursive: true })
      sftp.fastGet(remotePath, localPath, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

const conn = await connect()
try {
  console.log('扫描服务器视频（mtime >=', SINCE, '）…')
  const { stdout } = await exec(conn, `
    find ${REMOTE_VIDEOS} -type f \\( -name '*.mp4' -o -name '*.webm' -o -name '*.mov' \\) \\
      ! -newermt '${SINCE}' -prune -o \\
      -type f \\( -name '*.mp4' -o -name '*.webm' -o -name '*.mov' \\) -newermt '${SINCE}' \\
      -printf '%TY-%Tm-%Td %TH:%TM\\t%s\\t%P\\n' 2>/dev/null | sort
  `)

  // 上面 find 写法容易踩坑，改用更稳妥的
  const listed = await exec(conn, `
    find ${REMOTE_VIDEOS} -type f \\( -name '*.mp4' -o -name '*.webm' -o -name '*.mov' \\) -newermt '${SINCE}' \\
      -printf '%TY-%Tm-%Td %TH:%TM\\t%s\\t%P\\n' 2>/dev/null | sort
  `)

  const lines = listed.stdout.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  console.log('命中', lines.length, '个文件')
  if (!lines.length) {
    console.log('没有需要拉取的文件')
    process.exit(0)
  }

  const manifest = []
  let totalBytes = 0
  for (const line of lines) {
    const parts = line.split('\t')
    if (parts.length < 3) continue
    const [mtime, sizeStr, rel] = parts
    const size = Number(sizeStr) || 0
    totalBytes += size
    manifest.push({ mtime, size, rel })
  }
  console.log('总大小约', (totalBytes / 1024 / 1024).toFixed(1), 'MB')
  console.log('输出目录', OUT_DIR)
  fs.mkdirSync(OUT_DIR, { recursive: true })

  // 服务器端打 tar，再一次下载（比逐文件 SFTP 快）
  const remoteList = '/tmp/recent-videos-list.txt'
  const remoteTar = '/tmp/recent-videos.tgz'
  const listBody = manifest.map(m => m.rel).join('\n') + '\n'
  await exec(conn, `cat > ${remoteList} <<'EOF'\n${listBody}EOF`)
  console.log('服务器打包中…')
  await exec(conn, `
    cd ${REMOTE_VIDEOS} &&
    tar -czf ${remoteTar} -T ${remoteList} &&
    ls -lah ${remoteTar}
  `, { timeout: 900000 })

  const localTar = path.join(os.tmpdir(), `recent-videos-${stamp}.tgz`)
  console.log('下载压缩包…')
  await downloadFile(conn, remoteTar, localTar)
  const tarStat = fs.statSync(localTar)
  console.log('已下载', (tarStat.size / 1024 / 1024).toFixed(1), 'MB ->', localTar)

  console.log('解压到本地…')
  await new Promise((resolve, reject) => {
    const child = spawn('tar', ['-xzf', localTar, '-C', OUT_DIR], { stdio: 'inherit', shell: false })
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`tar exit ${code}`)))
  })

  fs.writeFileSync(
    path.join(OUT_DIR, 'MANIFEST.json'),
    JSON.stringify({
      pulled_at: new Date().toISOString(),
      since: SINCE,
      count: manifest.length,
      total_bytes: totalBytes,
      files: manifest,
      note: '快照回滚到今天0点前，请先保留本目录；回滚后如需可再上传回服务器 static/videos',
    }, null, 2),
  )
  fs.writeFileSync(
    path.join(OUT_DIR, 'MANIFEST.txt'),
    manifest.map(m => `${m.mtime}\t${m.size}\t${m.rel}`).join('\n') + '\n',
  )

  await exec(conn, `rm -f ${remoteTar} ${remoteList}`)
  try { fs.unlinkSync(localTar) } catch {}

  console.log('\\n完成：', manifest.length, '个文件')
  console.log('本地路径：', OUT_DIR)
} finally {
  conn.end()
}
