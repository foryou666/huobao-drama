/**
 * 下载《压力表不会撒谎》全部 completed 成片到本地
 * 命名：{集数}-{id}.mp4
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'
import https from 'https'
import http from 'http'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const text = fs.readFileSync(path.join(deployDir, '.env'), 'utf8')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const OUT_DIR = process.env.OUT_DIR || 'C:\\lingjing\\重回事故前我停了整个城市的燃气\\视频素材'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

fs.mkdirSync(OUT_DIR, { recursive: true })

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}
function exec(conn, command, { timeout = 180000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      let stdout = '', stderr = ''
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve(stdout) : reject(new Error(stderr || stdout || `exit ${code}`))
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
      sftp.fastPut(local, remote, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}
function downloadSftp(conn, remote, local) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastGet(remote, local, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}

function httpGetToFile(url, dest) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http
    const file = fs.createWriteStream(dest)
    const req = mod.get(url, { timeout: 300000 }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close()
        fs.unlinkSync(dest)
        return httpGetToFile(res.headers.location, dest).then(resolve, reject)
      }
      if (res.statusCode !== 200) {
        file.close()
        try { fs.unlinkSync(dest) } catch {}
        return reject(new Error(`HTTP ${res.statusCode} ${url.slice(0, 120)}`))
      }
      res.pipe(file)
      file.on('finish', () => file.close(() => resolve()))
    })
    req.on('error', (e) => {
      try { fs.unlinkSync(dest) } catch {}
      reject(e)
    })
  })
}

const conn = await connect()
const listLocal = path.join(deployDir, '_tmp_gas_completed_videos.json')
try {
  await upload(conn, path.join(deployDir, '_remote-gas-list-completed.mjs'), '/tmp/_remote-gas-list-completed.mjs')
  await exec(conn, `cp /tmp/_remote-gas-list-completed.mjs ${APP}/backend/ && cd ${APP}/backend && APP_DIR=${APP} npx --yes tsx _remote-gas-list-completed.mjs`)
  await downloadSftp(conn, '/tmp/gas-completed-videos.json', listLocal)
} catch (e) {
  conn.end()
  throw e
}

const items = JSON.parse(fs.readFileSync(listLocal, 'utf8'))
const withEp = items.filter((x) => x.ep != null)
const noEp = items.filter((x) => x.ep == null)
console.log('download_plan', withEp.length, 'skip_no_ep', noEp.length)
if (noEp.length) console.log('no_ep_ids', noEp.map((x) => x.id).join(','))

let ok = 0
let fail = 0
for (const item of withEp) {
  const name = `${item.ep}-${item.id}.mp4`
  const dest = path.join(OUT_DIR, name)
  if (fs.existsSync(dest) && fs.statSync(dest).size > 10000) {
    console.log('skip_exists', name, fs.statSync(dest).size)
    ok++
    continue
  }
  const tmp = dest + '.part'
  try {
    let done = false
    const localRel = String(item.local_path || '').replace(/^\/+/, '')
    if (localRel) {
      const remotePath = path.posix.join(APP, 'data', localRel.replace(/\\/g, '/'))
      try {
        await downloadSftp(conn, remotePath, tmp)
        done = true
        console.log('sftp', name, remotePath)
      } catch (e) {
        console.warn('sftp_fail', name, e.message?.slice?.(0, 120) || e)
      }
    }
    if (!done && item.video_url) {
      await httpGetToFile(item.video_url, tmp)
      done = true
      console.log('http', name)
    }
    if (!done) throw new Error('no source')
    fs.renameSync(tmp, dest)
    ok++
  } catch (e) {
    fail++
    console.error('FAIL', name, e.message || e)
    try { fs.unlinkSync(tmp) } catch {}
  }
}

conn.end()
console.log('DONE', JSON.stringify({ ok, fail, out_dir: OUT_DIR, total_planned: withEp.length }, null, 2))
