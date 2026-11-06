/**
 * 从《错嫁有喜》已完成成片抽各角色对白，写入项目音色库。
 * 线上：cd /opt/hongguoduanju/backend && npx tsx scripts/_cuojia_extract_voices_remote.mjs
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
const OUT = process.env.CUOJIA_VOICE_OUT || path.join(DATA, 'tmp/cuojia-voices.json')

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
if (!drama) throw new Error('drama 44 不存在')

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

function findShot(code) {
  return db.prepare(`
    SELECT id, duration, local_path, video_url, status
    FROM video_generations
    WHERE drama_id=? AND status='completed'
      AND (deleted_at IS NULL OR deleted_at='')
      AND prompt LIKE ?
    ORDER BY id DESC LIMIT 1
  `).get(DRAMA_ID, `%${code}｜%`)
}

function lensWindows(actualDur, lensCount, lenses) {
  const slot = actualDur / lensCount
  return lenses.map((n) => {
    const start = Math.max(0, (n - 1) * slot + 0.15)
    const end = Math.min(actualDur - 0.05, n * slot - 0.12)
    const dur = Math.max(0.7, end - start)
    return { start, dur }
  })
}

/** 先放最能代表该角色的连续对白，保证发给接口的前 3 秒是本人。 */
const VOICE_PLAN = [
  {
    name: '祝小萤',
    clips: [{ code: '1-3A', start: 0.8, dur: 3.5 }],
  },
  {
    name: '许非墨',
    clips: [{ code: '1-2A', lensCount: 7, lenses: [3, 5, 2] }],
  },
  {
    name: '随从',
    clips: [{ code: '1-2A', lensCount: 7, lenses: [1, 4] }],
  },
  {
    name: '宾客甲',
    clips: [
      { code: '1-1A', lensCount: 6, lenses: [3] },
      { code: '1-1B', lensCount: 6, lenses: [4] },
    ],
  },
  {
    name: '宾客乙',
    clips: [
      { code: '1-1A', lensCount: 6, lenses: [4] },
      { code: '1-1B', lensCount: 6, lenses: [5] },
    ],
  },
  {
    name: '门房',
    clips: [{ code: '1-4A', lensCount: 6, lenses: [1, 3] }],
  },
  {
    name: '船夫',
    clips: [
      { code: '2-1A', lensCount: 6, lenses: [1, 4, 6] },
      { code: '2-1B', lensCount: 6, lenses: [2, 4] },
    ],
  },
  {
    name: '力夫甲',
    clips: [
      { code: '4-2A', lensCount: 5, lenses: [1] },
      { code: '3-2A', lensCount: 6, lenses: [3, 1] },
    ],
  },
  {
    name: '力夫乙',
    clips: [
      { code: '3-1A', lensCount: 5, lenses: [2, 4] },
      { code: '3-1B', lensCount: 4, lenses: [1, 3] },
    ],
  },
  {
    name: '衙役',
    clips: [
      { code: '4-1B', lensCount: 6, lenses: [1, 3] },
      { code: '4-1A', lensCount: 6, lenses: [2, 4] },
    ],
  },
  {
    name: '喜娘',
    clips: [{ code: '4-2A', lensCount: 5, lenses: [2, 4] }],
  },
  {
    name: '崔姑娘',
    clips: [{ code: '4-3A', lensCount: 6, lenses: [1, 3, 4, 6] }],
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

function concatMp3(parts, outAbs) {
  const listFile = path.join(TMP, `list-${randomUUID().slice(0, 8)}.txt`)
  fs.writeFileSync(listFile, parts.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'))
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', listFile, '-c:a', 'libmp3lame', '-b:a', '128k', outAbs])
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
  const slices = []
  const usedCodes = []
  for (const clip of item.clips) {
    const row = findShot(clip.code)
    if (!row) {
      console.log('missing shot', clip.code, 'for', item.name)
      continue
    }
    const videoAbs = absMedia(row.local_path)
    if (!videoAbs || !fs.existsSync(videoAbs)) {
      console.log('missing file', clip.code, row.local_path)
      continue
    }
    const actual = ffprobeDuration(videoAbs) || Number(row.duration) || 15
    const windows = clip.lenses
      ? lensWindows(actual, clip.lensCount, clip.lenses)
      : [{ start: clip.start, dur: clip.dur }]
    for (const win of windows) {
      if (slices.length && usedCodes.reduce((s, c) => s + Number((c.split('+')[1] || 0)), 0) >= TARGET_SEC) break
      const sliceAbs = path.join(TMP, `${item.name}-${clip.code}-${slices.length}.mp3`)
      try {
        extractSlice(videoAbs, win.start, Math.min(win.dur, TARGET_SEC), sliceAbs)
        if (fs.existsSync(sliceAbs) && fs.statSync(sliceAbs).size > 800) {
          slices.push(sliceAbs)
          usedCodes.push(`${clip.code}@${win.start.toFixed(1)}+${Math.min(win.dur, TARGET_SEC).toFixed(1)}`)
        }
      } catch (err) {
        console.log('slice fail', item.name, clip.code, err.message || err)
      }
    }
  }
  if (!slices.length) {
    results.push({ name: item.name, ok: false, error: 'no slices' })
    console.log('FAIL', item.name, 'no slices')
    continue
  }

  const mergedAbs = path.join(TMP, `${item.name}-merged.mp3`)
  if (slices.length === 1) fs.copyFileSync(slices[0], mergedAbs)
  else concatMp3(slices, mergedAbs)

  const filename = `${randomUUID()}.mp3`
  const destRel = `static/assets/${filename}`
  const destAbs = path.join(DATA, destRel)
  fitDuration(mergedAbs, destAbs, MIN_SEC, MAX_SEC)

  const duration = await getAudioDurationSeconds(destRel)
  const durationError = validateVoiceRefDuration(duration)
  if (durationError) {
    results.push({ name: item.name, ok: false, error: durationError, duration })
    console.log('FAIL', item.name, durationError)
    continue
  }

  const assetName = `${item.name}的声音`
  const char = db.prepare('SELECT id FROM characters WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, item.name)
  const id = upsertLibraryAsset({
    dramaId: DRAMA_ID,
    name: assetName,
    description: `从已生成成片抽取：${usedCodes.join(', ')}`,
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
    name: item.name, ok: true, asset_id: id, asset_name: assetName,
    duration: Math.round(duration * 10) / 10, path: destRel, clips: usedCodes, character_id: char?.id || null,
  })
  console.log('OK', item.name, `id=${id}`, `${duration.toFixed(1)}s`, usedCodes.join(' | '))
}

fs.writeFileSync(OUT, JSON.stringify({ ok: true, drama_id: DRAMA_ID, results }, null, 2))
console.log('DONE', results.filter((r) => r.ok).length, '/', results.length)
console.log(JSON.stringify(results, null, 2))
