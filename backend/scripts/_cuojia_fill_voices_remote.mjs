/**
 * 给还没有音色的角色，从已完成成片里截 3–4 秒 MP3 写入资产库。
 */
import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { randomUUID } from 'crypto'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const DRAMA_ID = Number(process.env.CUOJIA_DRAMA_ID || 44)
const DATA = path.join(APP, 'data')
const TMP = path.join(DATA, 'tmp/cuojia-voices')
const MIN_SEC = 3
const MAX_SEC = 4
const TARGET = 3.5

process.chdir(path.join(APP, 'backend'))
function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(m[1] in process.env) || !String(process.env[m[1]] || '').trim()) process.env[m[1]] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))
loadEnvFile(path.join(APP, 'deploy/.env'))

const { resolveFfmpegExecutable, ensureFfmpegConfigured } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/ffmpeg-path.ts')).href)
ensureFfmpegConfigured()
const { getAudioDurationSeconds, validateVoiceRefDuration } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/audio-duration.ts')).href)
const { upsertLibraryAsset } = await import(pathToFileURL(path.join(APP, 'backend/src/services/asset-library.ts')).href)
const { syncProjectAsset } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/oss-entity-sync.ts')).href)
const { isOssConfigured } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/oss-upload.ts')).href)

const ffmpegBin = resolveFfmpegExecutable()
const db = new Database(path.join(APP, 'data/huobao_drama.db'))

function nowSql() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}
function absMedia(rel) {
  const raw = String(rel || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (path.isAbsolute(raw)) return raw
  if (raw.startsWith('static/')) return path.join(DATA, raw)
  return path.join(DATA, 'static', raw)
}
function ffprobeDuration(filePath) {
  try {
    execFileSync(ffmpegBin, ['-hide_banner', '-i', filePath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (err) {
    const blob = String(err.stderr || err.stdout || err.message || '')
    const m = blob.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
    if (!m) return 0
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
  }
  return 0
}
function ffmpeg(args) {
  execFileSync(ffmpegBin, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
}

const ALIAS = {
  小萤: '祝小萤',
  '九岁的祝小萤': '祝小萤',
  九岁祝小萤: '祝小萤',
  少年许非墨: '许非墨',
  老夫人: '徐老夫人',
  祖母: '徐老夫人',
}

function canonName(raw) {
  const n = String(raw || '').trim()
  return ALIAS[n] || n
}

function firstDialogueSpeaker(prompt) {
  const m = String(prompt || '').match(/\n([^\n（:：]{1,12})(?:（[^）]*）)?[：:][“"']/)
  return m ? canonName(m[1].trim()) : ''
}

function speakerInPrompt(prompt, name) {
  const p = String(prompt || '')
  return p.includes(`\n${name}（`) || p.includes(`\n${name}：`) || p.includes(`\n${name}:`) || p.includes(`${name}（`) && p.includes(`：`)
}

const existing = new Set(
  db.prepare("SELECT name FROM assets WHERE drama_id=? AND type='voice' AND deleted_at IS NULL").all(DRAMA_ID).map((r) => r.name),
)

const wanted = db.prepare("SELECT id, name FROM characters WHERE drama_id=? AND deleted_at IS NULL").all(DRAMA_ID)
const extraNames = ['媒婆', '礼官', '族老', '围观妇人', '绿梅', '徐风清', '红雪', '绿烟', '徐老夫人', '厨娘', '管家', '洒墨']
const names = [...new Set([...wanted.map((c) => c.name), ...extraNames].map(canonName))]

const videos = db.prepare(`
  SELECT id, prompt, duration, local_path
  FROM video_generations
  WHERE drama_id=? AND status='completed' AND (deleted_at IS NULL OR deleted_at='')
    AND local_path IS NOT NULL AND local_path != ''
  ORDER BY id DESC
`).all(DRAMA_ID)

fs.mkdirSync(TMP, { recursive: true })
fs.mkdirSync(path.join(DATA, 'static/assets'), { recursive: true })

const results = []
for (const name of names) {
  const assetName = `${name}的声音`
  if (existing.has(assetName)) {
    console.log('have', assetName)
    continue
  }
  const firstHit = videos.find((v) => firstDialogueSpeaker(v.prompt) === name && fs.existsSync(absMedia(v.local_path)))
  const anyHit = firstHit || videos.find((v) => speakerInPrompt(v.prompt, name) && fs.existsSync(absMedia(v.local_path)))
  if (!anyHit) {
    console.log('no video', name)
    results.push({ name, ok: false, error: 'no completed video' })
    continue
  }
  const videoAbs = absMedia(anyHit.local_path)
  const actual = ffprobeDuration(videoAbs) || Number(anyHit.duration) || 12
  const start = firstHit ? 0.45 : Math.min(2.2, Math.max(0.4, actual * 0.18))
  const dur = Math.min(TARGET, Math.max(MIN_SEC, actual - start - 0.2))
  const tmpAbs = path.join(TMP, `${name}-${anyHit.id}.mp3`)
  const destRel = `static/assets/${randomUUID()}.mp3`
  const destAbs = path.join(DATA, destRel)
  try {
    ffmpeg(['-ss', start.toFixed(3), '-t', dur.toFixed(3), '-i', videoAbs, '-vn', '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', tmpAbs])
    const probed = ffprobeDuration(tmpAbs)
    if (probed > MAX_SEC) ffmpeg(['-i', tmpAbs, '-t', String(MAX_SEC), '-c:a', 'libmp3lame', '-b:a', '128k', destAbs])
    else if (probed > 0 && probed < MIN_SEC) ffmpeg(['-i', tmpAbs, '-af', `apad=whole_dur=${MIN_SEC}`, '-c:a', 'libmp3lame', '-b:a', '128k', destAbs])
    else fs.copyFileSync(tmpAbs, destAbs)
  } catch (err) {
    console.log('extract fail', name, err.message)
    results.push({ name, ok: false, error: String(err.message || err) })
    continue
  }
  const duration = await getAudioDurationSeconds(destRel)
  const durationError = validateVoiceRefDuration(duration)
  if (durationError) {
    console.log('dur fail', name, durationError, duration)
    results.push({ name, ok: false, error: durationError, duration })
    continue
  }
  const char = db.prepare('SELECT id FROM characters WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, name)
  const id = upsertLibraryAsset({
    dramaId: DRAMA_ID,
    name: assetName,
    description: `从成片 #${anyHit.id} 抽取 ${start.toFixed(1)}s+${dur.toFixed(1)}s`,
    type: 'voice',
    category: 'voice',
    url: destRel,
    localPath: destRel,
    sourceType: char ? 'character_voice' : 'extract',
    sourceId: char?.id ?? null,
    mimeType: 'audio/mpeg',
    duration: Math.round(duration),
    fileSize: fs.statSync(destAbs).size,
  })
  if (isOssConfigured()) {
    await syncProjectAsset(DRAMA_ID, destRel).catch((err) => console.log('oss skip', name, err?.message || err))
  }
  if (char) db.prepare('UPDATE characters SET voice_sample_url=?, updated_at=? WHERE id=?').run(destRel, nowSql(), char.id)
  existing.add(assetName)
  results.push({ name, ok: true, asset_id: id, from: anyHit.id, duration: Math.round(duration * 10) / 10, first: !!firstHit })
  console.log('OK', name, `vid=${anyHit.id}`, `${duration.toFixed(1)}s`, firstHit ? 'first-speaker' : 'mid')
}

fs.writeFileSync(path.join(DATA, 'tmp/cuojia-fill-voices.json'), JSON.stringify({ ok: true, results }, null, 2))
console.log('DONE', results.filter((r) => r.ok).length, '/', results.length)
