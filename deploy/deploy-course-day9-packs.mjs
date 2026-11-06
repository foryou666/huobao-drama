/**
 * 第9天复刻练习包：拷贝管理员3条素材 → 上传课表/接口/前端 → 重启校验
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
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
process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const DATA = `${APP}/data`

const packsFile = fs.readFileSync(path.join(root, 'backend/src/data/viral-remake-course-packs.ts'), 'utf8')
const curriculum = fs.readFileSync(path.join(root, 'backend/src/data/comic-course-curriculum.ts'), 'utf8')
const route = fs.readFileSync(path.join(root, 'backend/src/routes/viral-remake.ts'), 'utf8')
const page = fs.readFileSync(path.join(root, 'frontend/app/pages/tools/viral-remake.vue'), 'utf8')

if (!packsFile.includes("id: 'd9_1'") || !packsFile.includes("id: 'd9_3'")) {
  console.error('练习包定义不完整')
  process.exit(1)
}
if (!curriculum.includes("packId: 'd9_1'") || !curriculum.includes('今日共交 3 条成片')) {
  console.error('课表第9天未改为3个练习包任务')
  process.exit(1)
}
if (!route.includes('/course-packs') || !route.includes('getViralRemakeCoursePack')) {
  console.error('后端未暴露 course-packs')
  process.exit(1)
}
if (!page.includes('loadCoursePack') || !page.includes('coursePackBanner')) {
  console.error('前端未接入练习包预填')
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

function runCli(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

const COPY_ASSETS_SH = `
set -e
DATA="${DATA}"
mkdir -p "$DATA/static/course/day9/pack1" "$DATA/static/course/day9/pack2" "$DATA/static/course/day9/pack3"

# pack1: gen 11441
cp -f "$DATA/static/viral-remake/sources/56dd3a10-90ba-4dad-9488-bcc2b3b8bc8d.mp4" "$DATA/static/course/day9/pack1/source.mp4"
cp -f "$DATA/static/uploads/1d68628b-c6d5-4d01-928f-9d5ec9f4e0b1.png" "$DATA/static/course/day9/pack1/img1.png"
cp -f "$DATA/static/videos/7c296fe9-3d38-4cd2-bbff-2a9772f10549.mp4" "$DATA/static/course/day9/pack1/demo.mp4"

# pack2: gen 11442
cp -f "$DATA/static/viral-remake/sources/a3f68d4b-e9e6-49eb-8f6a-98b230dd1f24.mp4" "$DATA/static/course/day9/pack2/source.mp4"
cp -f "$DATA/static/uploads/9cff8a64-eaae-4407-a20f-6d3421350469.png" "$DATA/static/course/day9/pack2/img1.png"
cp -f "$DATA/static/uploads/f9e83d1c-fd5e-4683-93fa-03bff89d68e3.png" "$DATA/static/course/day9/pack2/img2.png"
cp -f "$DATA/static/videos/95b19ba0-af1e-4343-b059-fba418e4092e.mp4" "$DATA/static/course/day9/pack2/demo.mp4"

# pack3: gen 11443（成片失败，无 demo）
cp -f "$DATA/static/viral-remake/sources/91599018-8966-417f-87c5-feabfe1b8b63.mp4" "$DATA/static/course/day9/pack3/source.mp4"
cp -f "$DATA/static/uploads/bcd6b811-7ea9-4810-b9f5-a787a7e1ec3e.png" "$DATA/static/course/day9/pack3/img1.png"
cp -f "$DATA/static/uploads/27f19a07-f1e0-4d89-968c-129d578291cf.png" "$DATA/static/course/day9/pack3/img2.png"

# 校验体积
python3 - <<'PY'
import os
base="/opt/hongguoduanju/data/static/course/day9"
need=[
  "pack1/source.mp4","pack1/img1.png","pack1/demo.mp4",
  "pack2/source.mp4","pack2/img1.png","pack2/img2.png","pack2/demo.mp4",
  "pack3/source.mp4","pack3/img1.png","pack3/img2.png",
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

// 1) 拷贝素材 + 上传后端文件
{
  const conn = await connect()
  try {
    console.log('==> 拷贝练习包素材')
    await exec(conn, COPY_ASSETS_SH)

    console.log('==> 上传后端')
    for (const rel of [
      'backend/src/data/viral-remake-course-packs.ts',
      'backend/src/data/comic-course-curriculum.ts',
      'backend/src/routes/viral-remake.ts',
    ]) {
      const base = path.basename(rel)
      const tmp = `/tmp/${base}`
      await upload(conn, path.join(root, rel), tmp)
      await exec(conn, `mkdir -p ${APP}/${path.dirname(rel).replace(/\\/g, '/')} && mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
    }
  } finally {
    conn.end()
  }
}

// 2) 构建并同步前端
await runCli(['sync-frontend'], 'sync-frontend')

// 3) 重启 + 校验
{
  const conn = await connect()
  try {
    await exec(conn, `
      set +e
      systemctl restart hongguoduanju
      for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
        sleep 2
        curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
      done
      set -e
      systemctl is-active hongguoduanju
      grep -q "packId: 'd9_1'" ${APP}/backend/src/data/comic-course-curriculum.ts && echo CURRICULUM_D9_OK
      grep -q "static/course/day9/pack1/source.mp4" ${APP}/backend/src/data/viral-remake-course-packs.ts && echo PACKS_OK
      grep -q course-packs ${APP}/backend/src/routes/viral-remake.ts && echo ROUTE_OK
      test -f ${DATA}/static/course/day9/pack1/source.mp4 && echo FILE_P1_OK
      test -f ${DATA}/static/course/day9/pack2/img2.png && echo FILE_P2_OK
      test -f ${DATA}/static/course/day9/pack3/img2.png && echo FILE_P3_OK
      CODE=$(curl -sS -m 8 -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/viral-remake/course-packs)
      echo PACKS_HTTP_$CODE
      test "$CODE" = "401" -o "$CODE" = "403"
      grep -R --include='*.js' -l '练习素材已自动填好' ${APP}/frontend/dist/_nuxt | head -1
      curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
      echo DAY9_PACKS_OK
    `)
    console.log('\n==> 第9天 3 个练习包已上线（点「去生成」一键预填）')
  } finally {
    conn.end()
  }
}
