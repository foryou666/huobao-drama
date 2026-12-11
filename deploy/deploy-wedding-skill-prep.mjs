/**
 * 上线婚礼微电影样片预处理结果：
 *   1. 上传 data/wedding-skill-prep/<id>/ → 线上 data/static/wedding-film/skills/<id>/（片段先传，manifest 最后传）
 *   2. 只替换 wedding-film.ts / wedding-film-skills.ts（先备份）
 *   3. 重启并做健康检查
 * 不上传数据库，不构建前端。已存在且大小一致的文件跳过，可断点续传。
 * 仅上传素材：node deploy/deploy-wedding-skill-prep.mjs --assets-only
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy', '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const assetsOnly = process.argv.includes('--assets-only')
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const PREP_LOCAL = path.join(root, 'data', 'wedding-skill-prep')
const PREP_REMOTE = `${APP}/data/static/wedding-film/skills`
const CODE_FILES = [
  'backend/src/services/wedding-film.ts',
  'backend/src/data/wedding-film-skills.ts',
  'backend/src/services/adapters/spark-hub-video.ts',
  'backend/src/utils/provider-error-sanitize.ts',
  'backend/src/data/wedding-film-music.ts',
  'backend/src/routes/wedding-film.ts',
  'backend/src/db/schema.ts',
  'backend/src/db/index.ts',
  'backend/scripts/generate-wedding-music-library.ts',
  'backend/src/constants/credit-actions.ts',
]

function mustInclude(rel, text) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!src.includes(text)) {
    console.error(`${rel} 缺少 ${text}，中止发布`)
    process.exit(1)
  }
}
mustInclude('backend/src/services/wedding-film.ts', 'loadPreparedSkill')
mustInclude('backend/src/services/wedding-film.ts', 'return !isWeddingFilmKilled()')
mustInclude('backend/src/services/wedding-film.ts', 'ensureLocalShotVideo')
mustInclude('backend/src/services/wedding-film.ts', 'muxWeddingMusic')
mustInclude('backend/src/services/wedding-film.ts', 'ensureOrderPoster')
mustInclude('backend/src/services/wedding-film.ts', 'WEDDING_QUALITIES')
mustInclude('backend/src/db/index.ts', "ensureColumn('wedding_film_orders', 'quality'")
mustInclude('backend/src/db/index.ts', "ensureColumn('wedding_film_orders', 'music_mode'")
mustInclude('backend/src/data/wedding-film-skills.ts', "aspect: '21:9'")
mustInclude('backend/src/services/adapters/spark-hub-video.ts', "record.style !== 'wedding_film'")
mustInclude('backend/src/utils/provider-error-sanitize.ts', 'OutputAudioSensitiveContentDetected')

const skills = fs.readdirSync(PREP_LOCAL, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(PREP_LOCAL, d.name, 'manifest.json')))
  .map((d) => d.name)
  .sort()
if (!skills.length) {
  console.error('本地没有预处理结果')
  process.exit(1)
}

const conn = await new Promise((resolve, reject) => {
  const c = new Client()
  c.on('ready', () => resolve(c))
  c.on('error', reject)
  c.connect({
    host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD,
    readyTimeout: 60000,
    keepaliveInterval: 10000,
  })
})

function exec(command, timeout = 180000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve(stdout) : reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d })
    })
  })
}

const sftp = await new Promise((resolve, reject) => conn.sftp((err, s) => (err ? reject(err) : resolve(s))))

function remoteSize(remote) {
  return new Promise((resolve) => sftp.stat(remote, (err, st) => resolve(err ? -1 : st.size)))
}

function put(local, remote) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(local, remote, { concurrency: 8, chunkSize: 256 * 1024 }, (e) => (e ? reject(e) : resolve()))
  })
}

try {
  console.log(`==> 上传 ${skills.length} 条样片预处理结果`)
  await exec(`mkdir -p ${skills.map((id) => `${PREP_REMOTE}/${id}`).join(' ')}`)
  let sent = 0
  let skipped = 0
  let bytes = 0
  for (const id of skills) {
    const dir = path.join(PREP_LOCAL, id)
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mp4') || f.endsWith('.m4a')).sort()
    for (const f of [...files, 'manifest.json']) {
      const local = path.join(dir, f)
      const remote = `${PREP_REMOTE}/${id}/${f}`
      const size = fs.statSync(local).size
      if (f !== 'manifest.json' && (await remoteSize(remote)) === size) {
        skipped += 1
        continue
      }
      await put(local, `${remote}.part`)
      await exec(`mv -f ${remote}.part ${remote}`)
      sent += 1
      bytes += size
    }
    console.log(`  ${id}: ${files.length} 段`)
  }
  console.log(`  上传 ${sent} 个文件（${(bytes / 1e6).toFixed(1)}MB），跳过 ${skipped} 个已存在`)

  if (!assetsOnly) {
    const stamp = Date.now()
    console.log('==> 备份并替换程序文件')
    await exec(`mkdir -p /var/tmp/hg-bak-${stamp} && ${CODE_FILES.map((f) => `{ [ ! -f ${APP}/${f} ] || cp ${APP}/${f} /var/tmp/hg-bak-${stamp}/${path.basename(f)}; }`).join(' && ')}`)
    for (const f of CODE_FILES) {
      await exec(`mkdir -p ${path.posix.dirname(`${APP}/${f}`)}`)
      await put(path.join(root, f), `${APP}/${f}.part`)
      await exec(`mv -f ${APP}/${f}.part ${APP}/${f}`)
    }
    console.log(`  备份在 /var/tmp/hg-bak-${stamp}/`)

    console.log('==> 重启服务')
    await exec('systemctl restart hongguoduanju', 120000)
    const out = await exec(`
      for i in $(seq 1 40); do curl -sf http://127.0.0.1:5679/api/v1/health >/dev/null && break; sleep 1; done
      systemctl is-active hongguoduanju
      curl -sf http://127.0.0.1:5679/api/v1/health; echo
      echo -n "wedding_meta:"; curl -sS -o /dev/null -w "%{http_code}" http://127.0.0.1:5679/api/v1/wedding-film/meta; echo
      journalctl -u hongguoduanju --since "-1min" --no-pager | grep -iE "error|wedding-film\\] manifest" | tail -n 10 || true
    `, 120000)
    process.stdout.write(out)
  }

  const counts = await exec(`for d in ${PREP_REMOTE}/*/; do echo "$(basename $d) $(ls $d | grep -c mp4) $(test -f $d/manifest.json && echo ok) $(test -f $d/music.m4a && echo music)"; done; du -sh ${PREP_REMOTE}; free -m | sed -n 2p`)
  console.log('==> 线上预处理目录')
  process.stdout.write(counts)
} finally {
  sftp.end()
  conn.end()
}
