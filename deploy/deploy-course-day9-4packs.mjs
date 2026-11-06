/**
 * 第9天改为 4 个官方复刻练习包（11441/11442/11444/11445）并部署
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const raw = fs.readFileSync(path.join(deployDir, '.env'))
for (const line of raw.toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const DATA = `${APP}/data`
const packs = fs.readFileSync(path.join(root, 'backend/src/data/viral-remake-course-packs.ts'), 'utf8')
const curriculum = fs.readFileSync(path.join(root, 'backend/src/data/comic-course-curriculum.ts'), 'utf8')
if (!packs.includes("id: 'd9_4'") || !curriculum.includes("packId: 'd9_4'") || !curriculum.includes('今日共交 4 条成片')) {
  console.error('课表/练习包未改为 4 条')
  process.exit(1)
}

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

function exec(conn, command, { timeout = 900000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout ${timeout}`))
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

function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

const COPY_SH = `
set -e
DATA="${DATA}"
mkdir -p "$DATA/static/course/day9/pack1" "$DATA/static/course/day9/pack2" \\
         "$DATA/static/course/day9/pack3" "$DATA/static/course/day9/pack4"

# pack1 ← 11441
cp -f "$DATA/static/viral-remake/sources/56dd3a10-90ba-4dad-9488-bcc2b3b8bc8d.mp4" "$DATA/static/course/day9/pack1/source.mp4"
cp -f "$DATA/static/uploads/1d68628b-c6d5-4d01-928f-9d5ec9f4e0b1.png" "$DATA/static/course/day9/pack1/img1.png"
cp -f "$DATA/static/videos/7c296fe9-3d38-4cd2-bbff-2a9772f10549.mp4" "$DATA/static/course/day9/pack1/demo.mp4"

# pack2 ← 11442
cp -f "$DATA/static/viral-remake/sources/a3f68d4b-e9e6-49eb-8f6a-98b230dd1f24.mp4" "$DATA/static/course/day9/pack2/source.mp4"
cp -f "$DATA/static/uploads/9cff8a64-eaae-4407-a20f-6d3421350469.png" "$DATA/static/course/day9/pack2/img1.png"
cp -f "$DATA/static/uploads/f9e83d1c-fd5e-4683-93fa-03bff89d68e3.png" "$DATA/static/course/day9/pack2/img2.png"
cp -f "$DATA/static/videos/95b19ba0-af1e-4343-b059-fba418e4092e.mp4" "$DATA/static/course/day9/pack2/demo.mp4"

# pack3 ← 11444（本地无成片文件则从上游拉 demo）
cp -f "$DATA/static/viral-remake/sources/a8af82fd-0dc4-4fcc-a03e-acaf96e02252.mp4" "$DATA/static/course/day9/pack3/source.mp4"
cp -f "$DATA/static/uploads/ebb5b6cc-3ce6-42e6-b5c4-4cdd0ef8e5be.png" "$DATA/static/course/day9/pack3/img1.png"
if [ ! -s "$DATA/static/course/day9/pack3/demo.mp4" ] || [ "$(stat -c%s "$DATA/static/course/day9/pack3/demo.mp4" 2>/dev/null || echo 0)" -lt 1000 ]; then
  curl -fsSL -A 'Mozilla/5.0' -o "$DATA/static/course/day9/pack3/demo.mp4" \\
    'https://www.iblob.cc/api/files/54390/2f0a5f3dbcda29b911a159980759c7b5070d01998a08298a19943f3baf9eaf35'
fi

# pack4 ← 11445（用已截好的 15s 片段作原片，避免学员再踩时长）
cp -f "$DATA/static/viral-remake/segments/cf67806d_head15.mp4" "$DATA/static/course/day9/pack4/source.mp4"
cp -f "$DATA/static/uploads/bcd6b811-7ea9-4810-b9f5-a787a7e1ec3e.png" "$DATA/static/course/day9/pack4/img1.png"
cp -f "$DATA/static/uploads/27f19a07-f1e0-4d89-968c-129d578291cf.png" "$DATA/static/course/day9/pack4/img2.png"
cp -f "$DATA/static/videos/f14c0e06-4901-43a3-9695-e3bde0c355b9.mp4" "$DATA/static/course/day9/pack4/demo.mp4"

python3 - <<'PY'
import os
base="/opt/hongguoduanju/data/static/course/day9"
need=[
  "pack1/source.mp4","pack1/img1.png","pack1/demo.mp4",
  "pack2/source.mp4","pack2/img1.png","pack2/img2.png","pack2/demo.mp4",
  "pack3/source.mp4","pack3/img1.png","pack3/demo.mp4",
  "pack4/source.mp4","pack4/img1.png","pack4/img2.png","pack4/demo.mp4",
]
ok=True
for rel in need:
  p=os.path.join(base, rel)
  sz=os.path.getsize(p) if os.path.isfile(p) else -1
  print(f"{rel}\\t{sz}")
  if sz < 1000: ok=False
print("ASSETS_OK" if ok else "ASSETS_FAIL")
raise SystemExit(0 if ok else 1)
PY
`

const conn = await connect()
try {
  console.log('==> 拷贝 4 个练习包素材')
  await exec(conn, COPY_SH)

  console.log('==> 上传课表与练习包定义')
  for (const rel of [
    'backend/src/data/viral-remake-course-packs.ts',
    'backend/src/data/comic-course-curriculum.ts',
  ]) {
    const base = path.basename(rel)
    const tmp = `/tmp/day9_${base}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }

  console.log('==> 重启校验')
  await exec(conn, `
    set +e
    systemctl restart hongguoduanju
    for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
      sleep 2
      curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
    done
    set -e
    systemctl is-active hongguoduanju
    grep -q "packId: 'd9_4'" ${APP}/backend/src/data/comic-course-curriculum.ts && echo CURRICULUM_4_OK
    grep -q "id: 'd9_4'" ${APP}/backend/src/data/viral-remake-course-packs.ts && echo PACKS_4_OK
    test -f ${DATA}/static/course/day9/pack3/source.mp4 && echo FILE_P3_OK
    test -f ${DATA}/static/course/day9/pack4/demo.mp4 && echo FILE_P4_OK
    curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
    echo DAY9_4PACKS_OK
  `)
  console.log('\\n==> 第9天已改为 4 个练习包（对应你的 4 条成片）')
} finally {
  conn.end()
}
