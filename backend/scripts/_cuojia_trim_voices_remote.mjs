/**
 * 把《错嫁有喜》音色库已有 MP3 裁到 3.5 秒（3–4 秒）。
 */
import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const DRAMA_ID = Number(process.env.CUOJIA_DRAMA_ID || 44)
const DATA = path.join(APP, 'data')
const TARGET_SEC = 3.5

process.chdir(path.join(APP, 'backend'))

function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    const k = m[1]
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(k in process.env) || !String(process.env[k] || '').trim()) process.env[k] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))
loadEnvFile(path.join(APP, 'deploy/.env'))

const { resolveFfmpegExecutable, ensureFfmpegConfigured } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/ffmpeg-path.ts')).href)
ensureFfmpegConfigured()
const { getAudioDurationSeconds } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/audio-duration.ts')).href)
const { syncProjectAsset } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/oss-entity-sync.ts')).href)
const { isOssConfigured } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/oss-upload.ts')).href)

const ffmpegBin = resolveFfmpegExecutable()
const db = new Database(path.join(APP, 'data/huobao_drama.db'))

function absMedia(rel) {
  const raw = String(rel || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (path.isAbsolute(raw)) return raw
  if (raw.startsWith('static/')) return path.join(DATA, raw)
  return path.join(DATA, 'static', raw)
}

function nowSql() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}

const rows = db.prepare(`
  SELECT id, name, url, local_path, duration
  FROM assets
  WHERE drama_id=? AND type='voice' AND deleted_at IS NULL
  ORDER BY id
`).all(DRAMA_ID)

console.log('voices', rows.length)
for (const row of rows) {
  const rel = String(row.local_path || row.url || '').replace(/^\/+/, '')
  const abs = absMedia(rel)
  if (!abs || !fs.existsSync(abs)) {
    console.log('missing', row.id, row.name, rel)
    continue
  }
  const before = await getAudioDurationSeconds(rel)
  const tmp = abs.replace(/\.mp3$/i, '') + '.trim35.mp3'
  execFileSync(ffmpegBin, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', abs,
    '-t', String(TARGET_SEC),
    '-ac', '1', '-ar', '44100',
    '-c:a', 'libmp3lame', '-b:a', '128k',
    tmp,
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  fs.copyFileSync(tmp, abs)
  fs.unlinkSync(tmp)
  const after = await getAudioDurationSeconds(rel)
  const size = fs.statSync(abs).size
  db.prepare('UPDATE assets SET duration=?, file_size=?, updated_at=? WHERE id=?')
    .run(Math.round(after), size, nowSql(), row.id)
  if (isOssConfigured()) {
    await syncProjectAsset(DRAMA_ID, rel).catch((err) => console.log('oss skip', row.name, err?.message || err))
  }
  console.log('trimmed', row.id, row.name, `${before.toFixed(1)}s -> ${after.toFixed(1)}s`)
}
console.log('DONE')
