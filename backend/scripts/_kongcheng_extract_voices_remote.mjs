/**
 * 《请别叫醒我》从已完成成片抽角色音色 3–4s，写入项目音色库。
 * 线上：cd /opt/hongguoduanju/backend && npx tsx scripts/_kongcheng_extract_voices_remote.mjs
 */
import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { randomUUID } from 'crypto'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const DRAMA_ID = Number(process.env.KONGCHENG_DRAMA_ID || 45)
const DATA = path.join(APP, 'data')
const TMP = path.join(DATA, 'tmp/kongcheng-voices')
const OUT = process.env.KONGCHENG_VOICE_OUT || path.join(DATA, 'tmp/kongcheng-voices.json')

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
const { getAudioDurationSeconds, validateVoiceRefDuration } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/audio-duration.ts')).href)
const TARGET_SEC = 3.5
const MIN_SEC = 3
const MAX_SEC = 4
const { upsertLibraryAsset } = await import(pathToFileURL(path.join(APP, 'backend/src/services/asset-library.ts')).href)
const { syncProjectAsset } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/oss-entity-sync.ts')).href)
const { isOssConfigured } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/oss-upload.ts')).href)

const ffmpegBin = resolveFfmpegExecutable()
if (!ffmpegBin || (ffmpegBin !== 'ffmpeg' && !fs.existsSync(ffmpegBin))) {
  throw new Error('找不到 ffmpeg: ' + ffmpegBin)
}
console.log('ffmpeg', ffmpegBin)

const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const drama = db.prepare('SELECT id, title FROM dramas WHERE id=? AND deleted_at IS NULL').get(DRAMA_ID)
if (!drama) throw new Error('drama 不存在: ' + DRAMA_ID)
console.log('drama', drama.id, drama.title)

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
    execFileSync(ffmpegBin, ['-hide_banner', '-i', filePath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (err) {
    const blob = String(err.stderr || err.stdout || err.message || '')
    const m = blob.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
    if (!m) return 0
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
  }
  return 0
}

/** 优先用座位锁 v3 成片；找不到再退回同 code 最新 completed */
function findShot(code) {
  const v3 = db.prepare(`
    SELECT id, duration, local_path, video_url, status
    FROM video_generations
    WHERE drama_id=? AND status='completed'
      AND (deleted_at IS NULL OR deleted_at='')
      AND prompt LIKE ?
      AND prompt LIKE '%座位锁v3%'
    ORDER BY id DESC LIMIT 1
  `).get(DRAMA_ID, `%${code}｜%`)
  if (v3) return v3
  return db.prepare(`
    SELECT id, duration, local_path, video_url, status
    FROM video_generations
    WHERE drama_id=? AND status='completed'
      AND (deleted_at IS NULL OR deleted_at='')
      AND prompt LIKE ?
    ORDER BY id DESC LIMIT 1
  `).get(DRAMA_ID, `%${code}｜%`)
}

/**
 * 从第1集 v3 成片抽连续对白（保证前 3 秒是本人）。
 * 1-1A 约6镜/15s；1-1B 约5镜/15s；1-1C 约4镜/14s
 */
const VOICE_PLAN = [
  {
    name: '苏然',
    clips: [
      // 1-1A 镜头2「三小时，刚好够补一觉」
      { code: '1-1A', start: 2.4, dur: 3.5 },
      // 1-1B 镜头5「谢谢，我真不吃…」兜底
      { code: '1-1B', start: 11.5, dur: 3.4 },
    ],
  },
  {
    name: '周晓',
    clips: [
      // 1-1C 镜头1「附赠…不用额外付费」长句
      { code: '1-1C', start: 0.35, dur: 3.6 },
      // 1-1B 镜头1「牛肉饭和鸡肉饭」兜底
      { code: '1-1B', start: 0.3, dur: 3.4 },
    ],
  },
]

function ffmpeg(args) {
  execFileSync(ffmpegBin, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
}

function extractSlice(videoAbs, start, dur, outAbs) {
  ffmpeg([
    '-ss', start.toFixed(3),
    '-t', dur.toFixed(3),
    '-i', videoAbs,
    '-vn', '-ac', '1', '-ar', '44100',
    '-c:a', 'libmp3lame', '-b:a', '128k',
    outAbs,
  ])
}

function fitDuration(inputAbs, outAbs, minSec, maxSec) {
  const dur = ffprobeDuration(inputAbs)
  if (dur > maxSec) {
    ffmpeg(['-i', inputAbs, '-t', String(maxSec), '-c:a', 'libmp3lame', '-b:a', '128k', outAbs])
    return
  }
  if (dur > 0 && dur < minSec) {
    ffmpeg(['-i', inputAbs, '-af', `apad=whole_dur=${minSec}`, '-c:a', 'libmp3lame', '-b:a', '128k', outAbs])
    return
  }
  fs.copyFileSync(inputAbs, outAbs)
}

fs.mkdirSync(TMP, { recursive: true })
fs.mkdirSync(path.join(DATA, 'static/assets'), { recursive: true })

const results = []
for (const item of VOICE_PLAN) {
  let chosen = null
  const tried = []
  for (const clip of item.clips) {
    const row = findShot(clip.code)
    if (!row) {
      tried.push(`${clip.code}:missing_shot`)
      continue
    }
    const videoAbs = absMedia(row.local_path)
    if (!videoAbs || !fs.existsSync(videoAbs)) {
      tried.push(`${clip.code}:missing_file`)
      continue
    }
    const sliceAbs = path.join(TMP, `${item.name}-${clip.code}.mp3`)
    try {
      extractSlice(videoAbs, clip.start, Math.min(clip.dur, TARGET_SEC + 0.2), sliceAbs)
      if (fs.existsSync(sliceAbs) && fs.statSync(sliceAbs).size > 800) {
        chosen = {
          sliceAbs,
          code: clip.code,
          videoId: row.id,
          label: `${clip.code}@${clip.start}+${Math.min(clip.dur, TARGET_SEC).toFixed(1)}`,
        }
        break
      }
      tried.push(`${clip.code}:empty`)
    } catch (err) {
      tried.push(`${clip.code}:${err.message || err}`)
    }
  }

  if (!chosen) {
    results.push({ name: item.name, ok: false, error: 'no slices', tried })
    console.log('FAIL', item.name, 'no slices', tried.join(' | '))
    continue
  }

  const filename = `${randomUUID()}.mp3`
  const destRel = `static/assets/${filename}`
  const destAbs = path.join(DATA, destRel)
  fitDuration(chosen.sliceAbs, destAbs, MIN_SEC, MAX_SEC)

  const duration = await getAudioDurationSeconds(destRel)
  const durationError = validateVoiceRefDuration(duration)
  if (durationError) {
    results.push({ name: item.name, ok: false, error: durationError, duration, tried })
    console.log('FAIL', item.name, durationError)
    continue
  }

  const assetName = `${item.name}的声音`
  const char = db.prepare('SELECT id FROM characters WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, item.name)
  const id = upsertLibraryAsset({
    dramaId: DRAMA_ID,
    name: assetName,
    description: `从已生成成片抽取：${chosen.label} (video#${chosen.videoId})`,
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
    await syncProjectAsset(DRAMA_ID, destRel).catch((err) => {
      console.log('oss skip', item.name, err?.message || err)
    })
  }

  if (char) {
    db.prepare('UPDATE characters SET voice_sample_url=?, updated_at=? WHERE id=?').run(destRel, nowSql(), char.id)
  }

  results.push({
    name: item.name,
    ok: true,
    asset_id: id,
    asset_name: assetName,
    duration: Math.round(duration * 10) / 10,
    path: destRel,
    clip: chosen.label,
    video_id: chosen.videoId,
    character_id: char?.id || null,
  })
  console.log('OK', item.name, `id=${id}`, `${duration.toFixed(1)}s`, chosen.label)
}

fs.writeFileSync(OUT, JSON.stringify({ ok: true, drama_id: DRAMA_ID, results }, null, 2))
console.log('DONE', results.filter((r) => r.ok).length, '/', results.length)
console.log(JSON.stringify(results, null, 2))
console.log('NOTE: 王翠兰 / 乘务同事尚无成片对白，等第2集出片后再补抽。')
