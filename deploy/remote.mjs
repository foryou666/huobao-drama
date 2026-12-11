/**
 * 远程 SSH 执行 / SFTP 上传（密码通过环境变量 DEPLOY_SSH_PASSWORD，勿写入仓库）
 * 用法:
 *   DEPLOY_SSH_HOST=8.160.163.57 DEPLOY_SSH_USER=root DEPLOY_SSH_PASSWORD=*** node deploy/remote.mjs exec "uname -a"
 *   DEPLOY_SSH_PASSWORD=*** node deploy/remote.mjs upload backend/.env /opt/hongguoduanju/backend/.env
 *   DEPLOY_SSH_PASSWORD=*** node deploy/remote.mjs publish
 *   DEPLOY_SSH_PASSWORD=*** node deploy/remote.mjs pull
 *   DEPLOY_SSH_PASSWORD=*** node deploy/remote.mjs pull-env
 *   PULL_STATIC=1 DEPLOY_SSH_PASSWORD=*** node deploy/remote.mjs pull-static
 */
import fs from 'fs'
import path from 'path'
import { Client } from 'ssh2'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'

function connect() {
  if (!cfg.password) {
    console.error('请设置环境变量 DEPLOY_SSH_PASSWORD')
    process.exit(1)
  }
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({
      ...cfg,
      readyTimeout: 60000,
      keepaliveInterval: 10000,
      keepaliveCountMax: 3,
    })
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
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

function uploadFile(conn, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const abs = path.isAbsolute(localPath) ? localPath : path.join(root, localPath)
      if (!fs.existsSync(abs)) return reject(new Error(`local missing: ${abs}`))
      const remoteDir = path.posix.dirname(remotePath.replace(/\\/g, '/'))
      sftp.mkdir(remoteDir, { mode: 0o755 }, () => {
        sftp.fastPut(abs, remotePath, (putErr) => {
          sftp.end()
          if (putErr) reject(putErr)
          else resolve()
        })
      })
    })
  })
}

function downloadFile(conn, remotePath, localPath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const abs = path.isAbsolute(localPath) ? localPath : path.join(root, localPath)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      sftp.fastGet(remotePath.replace(/\\/g, '/'), abs, (getErr) => {
        sftp.end()
        if (getErr) reject(getErr)
        else resolve(abs)
      })
    })
  })
}

function backupLocalIfExists(relPath) {
  const abs = path.join(root, relPath)
  if (!fs.existsSync(abs)) return
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupDir = path.join(root, 'data', 'backups', `pull-${stamp}`)
  fs.mkdirSync(backupDir, { recursive: true })
  const dest = path.join(backupDir, path.basename(relPath))
  fs.copyFileSync(abs, dest)
  console.log(`  本地备份: ${dest}`)
}

/**
 * 前端发布包：
 * - lite（默认）：只打 _nuxt + html + 小资源（约几十 MB），线上保留 wedding/course/home-demos
 * - full：整包 dist（含演示视频，约 400MB+），FRONTEND_FULL=1 或 sync-frontend-full
 * 两者都只写 frontend/dist，绝不碰 data/static（用户上传图/OSS 本地缓存不受影响）
 */
function wantFrontendFull(cmd) {
  return cmd === 'sync-frontend-full'
    || process.env.FRONTEND_FULL === '1'
    || String(process.env.FRONTEND_SYNC_MODE || '').toLowerCase() === 'full'
}

async function buildFrontendLocally() {
  const { spawn } = await import('child_process')
  console.log('==> 本地构建 frontend/dist')
  await new Promise((resolve, reject) => {
    const child = spawn('npm', ['run', 'generate:dist'], {
      cwd: path.join(root, 'frontend'),
      stdio: 'inherit',
      shell: true,
      env: process.env,
    })
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`frontend build exit ${code}`)))
  })
}

async function buildFrontendDistTar({ full = false } = {}) {
  const { spawn } = await import('child_process')
  const os = await import('os')
  await buildFrontendLocally()
  const distDir = path.join(root, 'frontend', 'dist')
  const tmpTar = path.join(os.tmpdir(), `frontend-dist-${full ? 'full' : 'lite'}-${Date.now()}.tgz`)
  // 注意：tar 的输出路径若为 Windows 绝对路径，Git Bash 会把它转成 C:\... 并当成远程主机名。
  // 这里改用 cwd + 相对文件名，避免路径转换。
  const tarName = path.basename(tmpTar)

  if (full) {
    console.log('==> 打包 frontend/dist（完整，含演示视频）')
    await new Promise((resolve, reject) => {
      const tar = spawn('tar', ['-czf', tarName, '-C', path.join(root, 'frontend'), 'dist'], {
        cwd: path.join(root, 'frontend'),
        stdio: 'inherit',
        shell: false,
      })
      tar.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`tar exit ${code}`)))
    })
  } else {
    // 轻量包：应用壳 + 小静态。线上已有的大目录不打进包，合并时原样保留。
    const skipDirs = new Set(['wedding-showcase', 'course', 'home-demos'])
    if (process.env.INCLUDE_NEW_SHOWCASE !== '1') skipDirs.add('enterprise-showcase')
    const entries = fs.readdirSync(distDir).filter((name) => !skipDirs.has(name))
    if (!entries.includes('_nuxt')) throw new Error('frontend/dist/_nuxt 缺失，构建异常')
    console.log(`==> 打包 frontend/dist（轻量 ${entries.length} 项，跳过演示视频目录）`)
    await new Promise((resolve, reject) => {
      const tar = spawn('tar', ['-czf', tarName, ...entries], {
        cwd: distDir,
        stdio: 'inherit',
        shell: false,
      })
      tar.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`tar exit ${code}`)))
    })
  }

  const tarAbs = path.join(full ? path.join(root, 'frontend') : distDir, tarName)
  const mb = (fs.statSync(tarAbs).size / 1024 / 1024).toFixed(1)
  console.log(`==> 发布包大小 ${mb} MB (${full ? 'full' : 'lite'})`)
  return { tarPath: tarAbs, full }
}

async function syncFrontendDist(conn, prebuilt = null) {
  const built = prebuilt || await buildFrontendDistTar({ full: false })
  const tmpTar = built.tarPath
  const full = !!built.full
  try {
    if (full) {
      console.log('==> 上传完整 frontend/dist（staging 替换，失败不空站）')
      await uploadFile(conn, tmpTar, '/tmp/frontend-dist-full.tgz')
      await exec(conn, `
        set -e
        rm -rf ${APP_DIR}/frontend/dist.next /tmp/frontend-dist-full-unpack
        mkdir -p /tmp/frontend-dist-full-unpack
        tar -xzf /tmp/frontend-dist-full.tgz -C /tmp/frontend-dist-full-unpack
        test -d /tmp/frontend-dist-full-unpack/dist/_nuxt
        mv /tmp/frontend-dist-full-unpack/dist ${APP_DIR}/frontend/dist.next
        rm -rf ${APP_DIR}/frontend/dist.prev
        if [ -d ${APP_DIR}/frontend/dist ]; then mv ${APP_DIR}/frontend/dist ${APP_DIR}/frontend/dist.prev; fi
        mv ${APP_DIR}/frontend/dist.next ${APP_DIR}/frontend/dist
        rm -rf ${APP_DIR}/frontend/dist.prev /tmp/frontend-dist-full-unpack /tmp/frontend-dist-full.tgz
      `)
    } else {
      console.log('==> 上传轻量 frontend（合并进现有 dist，保留演示视频目录）')
      await uploadFile(conn, tmpTar, '/tmp/frontend-dist-lite.tgz')
      await exec(conn, `
        set -e
        mkdir -p ${APP_DIR}/frontend/dist /tmp/frontend-dist-lite-unpack
        rm -rf /tmp/frontend-dist-lite-unpack/*
        tar -xzf /tmp/frontend-dist-lite.tgz -C /tmp/frontend-dist-lite-unpack
        test -d /tmp/frontend-dist-lite-unpack/_nuxt
        # 原子替换 _nuxt，避免半截覆盖
        rm -rf ${APP_DIR}/frontend/dist/_nuxt.next
        mv /tmp/frontend-dist-lite-unpack/_nuxt ${APP_DIR}/frontend/dist/_nuxt.next
        rm -rf ${APP_DIR}/frontend/dist/_nuxt
        mv ${APP_DIR}/frontend/dist/_nuxt.next ${APP_DIR}/frontend/dist/_nuxt
        # 拷贝 html / logo / director-3d 等小文件（不删 wedding-showcase/course/home-demos）
        cp -a /tmp/frontend-dist-lite-unpack/. ${APP_DIR}/frontend/dist/
        rm -rf /tmp/frontend-dist-lite-unpack /tmp/frontend-dist-lite.tgz
        echo "LITE_SYNC_OK"
        du -sh ${APP_DIR}/frontend/dist ${APP_DIR}/frontend/dist/_nuxt 2>/dev/null || true
      `)
    }
  } finally {
    try { fs.unlinkSync(tmpTar) } catch { /* ignore */ }
  }
}

/** 仅同步 backend/src（跳过 npm ci，适合小改动） */
async function syncBackendSrc(conn) {
  const { spawn } = await import('child_process')
  const os = await import('os')
  const tmpTar = path.join(os.tmpdir(), `backend-src-${Date.now()}.tgz`)
  // 注意：tar 的输出路径若为 Windows 绝对路径，Git Bash 会把它转成 C:\... 并当成远程主机名。
  // 这里改用 cwd=backend + 相对文件名，避免路径转换。
  const tarName = path.basename(tmpTar)
  await new Promise((resolve, reject) => {
    const tar = spawn('tar', ['-czf', tarName, 'src'], {
      cwd: path.join(root, 'backend'),
      stdio: 'inherit',
      shell: false,
    })
    tar.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`tar exit ${code}`)))
  })
  await uploadFile(conn, path.join(root, 'backend', tarName), '/tmp/backend-src.tgz')
  fs.unlinkSync(path.join(root, 'backend', tarName))
  await exec(conn, `cd ${APP_DIR}/backend && tar -xzf /tmp/backend-src.tgz && rm -f /tmp/backend-src.tgz`)
}

/** 本机打包上传代码（排除 node_modules / static 大文件） */
async function syncCode(conn) {
  const { spawn } = await import('child_process')
  const os = await import('os')
  const tmpTar = path.join(os.tmpdir(), `hongguoduanju-${Date.now()}.tgz`)
  // 同上：输出路径用相对文件名 + cwd，避免 Git Bash 路径转换
  const tarName = path.basename(tmpTar)
  console.log('==> 本地打包', root)
  await new Promise((resolve, reject) => {
    const tar = spawn('tar', [
      '-czf', tarName,
      '--exclude=node_modules',
      '--exclude=.git',
      '--exclude=frontend/.nuxt',
      '--exclude=frontend/.output',
      '--exclude=data/static',
      '--exclude=data/huobao_drama.db',
      '--exclude=data/huobao_drama.db-wal',
      '--exclude=data/huobao_drama.db-shm',
      '--exclude=deploy/node_modules',
      '.',
    ], { cwd: root, stdio: 'inherit', shell: false })
    tar.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`tar exit ${code}`)))
  })

  console.log('==> 上传代码包')
  await uploadFile(conn, path.join(root, tarName), '/tmp/hongguoduanju-src.tgz')
  fs.unlinkSync(path.join(root, tarName))

  await exec(conn, `
    mkdir -p ${APP_DIR} && cd ${APP_DIR} &&
    tar -xzf /tmp/hongguoduanju-src.tgz &&
    rm -f /tmp/hongguoduanju-src.tgz &&
    cd backend && npm ci &&
    cd ../frontend && npm ci && npm run generate:dist &&
    cd ../backend && npx playwright-core install chromium || true &&
    npx playwright-core install-deps chromium || true
  `, { timeout: 3600000 })
}

async function uploadDatabase(conn) {
  const dbLocal = path.join(root, 'data', 'huobao_drama.db')
  if (!fs.existsSync(dbLocal)) {
    console.log('本地无 data/huobao_drama.db，跳过')
    return
  }

  if (process.env.ALLOW_UPLOAD_DB !== '1') {
    console.error('\n!! 拒绝上传本地数据库覆盖线上。')
    console.error('   publish 默认不再上传 DB。若确需覆盖，请显式设置 ALLOW_UPLOAD_DB=1')
    console.error('   且会先在服务器备份现有库。')
    return
  }

  console.log('\n==> 停止服务并上传数据库（ALLOW_UPLOAD_DB=1）')
  await exec(conn, 'systemctl stop hongguoduanju || true')

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  await exec(conn, `
    mkdir -p ${APP_DIR}/data/backups &&
    if [ -f ${APP_DIR}/data/huobao_drama.db ]; then
      cp -a ${APP_DIR}/data/huobao_drama.db ${APP_DIR}/data/backups/huobao_drama.before-upload-${stamp}.db &&
      echo "backed up remote db -> data/backups/huobao_drama.before-upload-${stamp}.db"
    fi
  `)

  try {
    const { spawnSync } = await import('child_process')
    spawnSync('node', ['-e', `
      const Database = require('better-sqlite3');
      const db = new Database(${JSON.stringify(dbLocal)});
      db.pragma('wal_checkpoint(TRUNCATE)');
      db.close();
    `], { cwd: path.join(root, 'backend'), stdio: 'inherit', shell: true })
  } catch {
    /* 尽力 checkpoint */
  }

  const mb = (fs.statSync(dbLocal).size / 1024 / 1024).toFixed(1)
  console.log(`上传 huobao_drama.db (${mb} MB)`)
  await uploadFile(conn, dbLocal, `${APP_DIR}/data/huobao_drama.db`)

  await exec(conn, `
    rm -f ${APP_DIR}/data/huobao_drama.db-wal ${APP_DIR}/data/huobao_drama.db-shm
    systemctl start hongguoduanju
    sleep 2
  `)
}

async function publish(conn) {
  console.log('\n==> 上传 backend/.env')
  await uploadFile(conn, 'backend/.env', `${APP_DIR}/backend/.env`)

  await uploadDatabase(conn)

  console.log('\n==> 服务器更新部署（可选）')
  try {
    await exec(conn, `sed -i 's/\\r$//' ${APP_DIR}/deploy/*.sh 2>/dev/null; chmod +x ${APP_DIR}/deploy/*.sh && APP_DIR=${APP_DIR} bash ${APP_DIR}/deploy/update.sh`, { timeout: 900000 })
  } catch (err) {
    console.warn('update.sh 跳过:', err.message)
    await exec(conn, 'systemctl restart hongguoduanju')
  }
}

async function prepareRemoteDbBackup(conn) {
  const remoteTmp = '/tmp/huobao_pull.db'
  await exec(conn, `
    cd ${APP_DIR}/backend && node --input-type=module -e "
      import Database from 'better-sqlite3';
      const src = '${APP_DIR}/data/huobao_drama.db';
      const dst = '${remoteTmp}';
      const db = new Database(src, { readonly: true });
      await db.backup(dst);
      db.close();
      console.log('backup ok');
    "
  `, { timeout: 300000 })
  return remoteTmp
}

async function pullFromServer(conn, { withStatic = false } = {}) {
  console.log('==> 从服务器拉取配置与数据库')
  console.log(`    服务器: ${cfg.username}@${cfg.host}:${APP_DIR}`)

  const items = [
    { remote: `${APP_DIR}/backend/.env`, local: 'backend/.env' },
    { remote: `${APP_DIR}/configs/config.yaml`, local: 'configs/config.yaml' },
  ]

  for (const item of items) {
    backupLocalIfExists(item.local)
    console.log(`\n下载 ${item.remote}`)
    const saved = await downloadFile(conn, item.remote, item.local)
    const kb = (fs.statSync(saved).size / 1024).toFixed(1)
    console.log(`  -> ${saved} (${kb} KB)`)
  }

  console.log('\n==> 备份并下载数据库（在线 backup，不停服）')
  backupLocalIfExists('data/huobao_drama.db')
  const remoteDb = await prepareRemoteDbBackup(conn)
  const dbLocal = await downloadFile(conn, remoteDb, 'data/huobao_drama.db')
  const mb = (fs.statSync(dbLocal).size / 1024 / 1024).toFixed(1)
  console.log(`  -> ${dbLocal} (${mb} MB)`)
  await exec(conn, `rm -f ${remoteDb}`)

  const seedDir = path.join(root, 'data', 'seed')
  fs.mkdirSync(seedDir, { recursive: true })
  backupLocalIfExists('data/seed/huobao_drama.db')
  fs.copyFileSync(dbLocal, path.join(seedDir, 'huobao_drama.db'))
  console.log('  -> 已同步到 data/seed/huobao_drama.db')

  if (withStatic) {
    console.log('\n==> 下载 data/static（可能很大，请耐心等待）')
    const remoteTar = '/tmp/hongguoduanju-static.tgz'
    await exec(conn, `tar -czf ${remoteTar} -C ${APP_DIR}/data static`, { timeout: 3600000 })
    const localTar = path.join(root, 'data', 'backups', 'server-static.tgz')
    fs.mkdirSync(path.dirname(localTar), { recursive: true })
    await downloadFile(conn, remoteTar, localTar)
    await exec(conn, `rm -f ${remoteTar}`)
    const { spawnSync } = await import('child_process')
    if (process.platform === 'win32') {
      spawnSync('tar', ['-xzf', localTar, '-C', path.join(root, 'data')], { stdio: 'inherit' })
    } else {
      spawnSync('tar', ['-xzf', localTar, '-C', path.join(root, 'data')], { stdio: 'inherit' })
    }
    console.log('  -> 已解压到 data/static/')
  } else {
    console.log('\n跳过 data/static（默认）。媒体多在 OSS；若需本地文件可运行:')
    console.log('  PULL_STATIC=1 DEPLOY_SSH_PASSWORD=*** node deploy/remote.mjs pull-static')
  }

  console.log('\n==> 拉取完成。请重启本地 backend 使配置生效。')
}

async function showcaseAlreadyOnline() {
  if (process.env.INCLUDE_NEW_SHOWCASE !== '1' || process.env.FORCE_SHOWCASE_UPLOAD === '1') return false
  const conn = await connect()
  try {
    const probe = await exec(conn, `if [ -f ${APP_DIR}/frontend/dist/enterprise-showcase/videos/ad.mp4 ]; then echo PRESENT; else echo MISSING; fi`)
    return probe.stdout.includes('PRESENT')
  } finally {
    conn.end()
  }
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2)

  // sync-frontend：先本地构建，再开 SSH，避免构建期间连接空闲超时
  let frontendBuilt = null
  if (cmd === 'sync-frontend' || cmd === 'sync-frontend-full') {
    if (await showcaseAlreadyOnline()) {
      delete process.env.INCLUDE_NEW_SHOWCASE
      console.log('==> 线上已有企业微短剧样片，本次不重传')
    }
    frontendBuilt = await buildFrontendDistTar({ full: wantFrontendFull(cmd) })
  }

  const conn = await connect()
  try {
    if (cmd === 'exec') {
      await exec(conn, args.join(' '), { timeout: 900000 })
    } else if (cmd === 'download') {
      await downloadFile(conn, args[0], args[1])
      console.log('downloaded', args[0], '->', args[1])
    } else if (cmd === 'upload') {
      await uploadFile(conn, args[0], args[1])
      console.log('uploaded', args[0], '->', args[1])
    } else if (cmd === 'upload-db') {
      await uploadDatabase(conn)
    } else if (cmd === 'publish') {
      await publish(conn)
    } else if (cmd === 'pull-env') {
      const { spawnSync } = await import('child_process')
      const child = spawnSync(process.execPath, ['pull-env.mjs'], {
        cwd: path.join(root, 'deploy'),
        stdio: 'inherit',
        env: process.env,
      })
      if (child.status !== 0) process.exit(child.status || 1)
    } else if (cmd === 'pull' || cmd === 'pull-static') {
      await pullFromServer(conn, { withStatic: cmd === 'pull-static' || process.env.PULL_STATIC === '1' })
    } else if (cmd === 'install') {
      const script = fs.readFileSync(path.join(root, 'deploy', 'install-server.sh'), 'utf8')
      const b64 = Buffer.from(script).toString('base64')
      await exec(conn, `echo ${b64} | base64 -d > /tmp/install-hg.sh && chmod +x /tmp/install-hg.sh && APP_DIR=${APP_DIR} bash /tmp/install-hg.sh`, { timeout: 1800000 })
    } else if (cmd === 'bootstrap') {
      console.log('==> 安装系统依赖与 Node')
      await exec(conn, `
        export DEBIAN_FRONTEND=noninteractive
        if command -v apt-get >/dev/null; then
          apt-get update -qq && apt-get install -y -qq git curl ca-certificates build-essential python3 tar
          apt-get install -y -qq ffmpeg || true
          curl -fsSL https://deb.nodesource.com/setup_22.x | bash - || true
          apt-get install -y -qq nodejs || true
        elif command -v dnf >/dev/null || command -v yum >/dev/null; then
          (command -v dnf >/dev/null && dnf install -y git curl ca-certificates gcc-c++ make python3 tar) ||
          yum install -y git curl ca-certificates gcc-c++ make python3 tar
          (command -v dnf >/dev/null && dnf install -y nodejs npm) || yum install -y nodejs npm || true
        fi
        if ! command -v node >/dev/null; then
          curl -fsSL https://rpm.nodesource.com/setup_22.x | bash -
          (command -v dnf >/dev/null && dnf install -y nodejs) || yum install -y nodejs
        fi
        node -v && npm -v
        mkdir -p ${APP_DIR}/data/static
      `, { timeout: 600000 })
      await syncCode(conn)
      await exec(conn, `
        cp ${APP_DIR}/deploy/hongguoduanju.service /etc/systemd/system/hongguoduanju.service
        systemctl daemon-reload && systemctl enable hongguoduanju && systemctl restart hongguoduanju
      `)
      console.log('\n==> bootstrap 完成，请运行 publish 上传 .env 和数据库')
    } else if (cmd === 'sync-frontend' || cmd === 'sync-frontend-full') {
      await syncFrontendDist(conn, frontendBuilt)
      frontendBuilt = null
      await exec(conn, 'systemctl restart hongguoduanju')
    } else if (cmd === 'sync-backend-src') {
      await syncBackendSrc(conn)
      await exec(conn, 'systemctl restart hongguoduanju')
    } else if (cmd === 'sync-code') {
      await syncCode(conn)
      await exec(conn, `systemctl restart hongguoduanju`)
    } else {
      console.log('commands: exec | download | upload | upload-db | publish | pull | pull-env | pull-static | install | bootstrap | sync-code | sync-frontend | sync-frontend-full | sync-backend-src | sync-video-posters')
      console.log('  sync-frontend      默认轻量（保留线上 wedding/course/home-demos，不碰 data/static）')
      console.log('  sync-frontend-full  完整 dist（改演示视频时用）；或 FRONTEND_FULL=1')
      process.exit(1)
    }
  } finally {
    if (frontendBuilt?.tarPath) {
      try { fs.unlinkSync(frontendBuilt.tarPath) } catch { /* ignore */ }
    }
    conn.end()
  }
}

main().catch((err) => {
  console.error(err.message || err)
  process.exit(1)
})
