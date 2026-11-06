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
const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve).on('error', reject).connect({ ...cfg, readyTimeout: 60000 })
})
function exec(command, timeout = 300000) {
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

const remote = `
set -e
mkdir -p ${APP}/data/static/audio
if [ ! -x /usr/local/bin/ffmpeg ]; then
  cd /tmp
  rm -rf ffmpeg-static ffbin ff.tgz ffmpeg-*-amd64-static
  if curl -fsSL -o ff.tgz https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-amd64-static.tar.xz; then
    tar -xJf ff.tgz
    FF=$(find /tmp -maxdepth 2 -type f -name ffmpeg | head -n 1)
    install -m 755 "$FF" /usr/local/bin/ffmpeg
  else
    curl -fsSL -o /usr/local/bin/ffmpeg https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-linux-x64
    chmod +x /usr/local/bin/ffmpeg
  fi
fi
/usr/local/bin/ffmpeg -version | head -n 1
/usr/local/bin/ffmpeg -y -i ${APP}/data/static/assets/2a9f0055-0f48-494b-9849-f4e32d43c412.mp3 -t 4.8 -ac 1 -ar 24000 -b:a 64k ${APP}/data/static/audio/gas-voice-shenzhou-5s.mp3
/usr/local/bin/ffmpeg -y -i ${APP}/data/static/assets/ce96f1fe-c19b-4a9b-821e-6648be691d67.mp3 -t 4.8 -ac 1 -ar 24000 -b:a 64k ${APP}/data/static/audio/gas-voice-caiguodong-5s.mp3
ls -la ${APP}/data/static/audio/gas-voice-shenzhou-5s.mp3 ${APP}/data/static/audio/gas-voice-caiguodong-5s.mp3
echo DONE_FFMPEG_TRIM
`
await exec(remote)
conn.end()
