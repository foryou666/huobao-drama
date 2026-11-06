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

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}
function exec(conn, command, { timeout = 2400000 } = {}) {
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
      sftp.fastPut(local, remote, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}
function download(conn, remote, local) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastGet(remote, local, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}

const conn = await connect()
try {
  // diagnose + restart
  await exec(conn, `ss -lntp | grep 5679 || true; pm2 list || true; systemctl is-active hongguoduanju 2>/dev/null || true`, { timeout: 60000 })
  await exec(conn, `
    set -e
    if command -v pm2 >/dev/null 2>&1; then
      pm2 restart all || pm2 restart hongguoduanju || pm2 restart backend || true
      sleep 3
      pm2 list || true
    fi
    if systemctl list-units --type=service 2>/dev/null | grep -qi hongguo; then
      systemctl restart hongguoduanju || systemctl restart hongguo || true
      sleep 2
    fi
    # fallback: start backend if still down
    if ! ss -lntp | grep -q ':5679'; then
      cd ${APP}/backend
      if [ -f ecosystem.config.cjs ]; then pm2 start ecosystem.config.cjs || true; fi
      if [ -f ecosystem.config.js ]; then pm2 start ecosystem.config.js || true; fi
      nohup npm run start > /tmp/hongguo-backend.log 2>&1 &
      sleep 5
    fi
    ss -lntp | grep 5679 || (echo 'STILL_DOWN'; cat /tmp/hongguo-backend.log 2>/dev/null | tail -40; exit 1)
    curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/health || curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/ || true
  `, { timeout: 120000 })

  await upload(conn, path.join(deployDir, '_remote-gas-ep1-lingjing-full.mjs'), '/tmp/_remote-gas-ep1-lingjing-full.mjs')
  await exec(
    conn,
    `cp /tmp/_remote-gas-ep1-lingjing-full.mjs ${APP}/backend/_remote-gas-ep1-lingjing-full.mjs && cd ${APP}/backend && APP_DIR=${APP} npx --yes tsx _remote-gas-ep1-lingjing-full.mjs`,
  )
  await download(
    conn,
    '/tmp/gas-ep1-lingjing-full-result.json',
    path.join(deployDir, '_tmp_gas_ep1_lingjing_full_result.json'),
  )
} finally {
  conn.end()
}
