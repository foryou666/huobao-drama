/**
 * 小云雀 Fast 2.0 重载荷测试：复用失败任务 #6793 的参考素材（9图+3音）
 * 用法: npx tsx scripts/xyq-heavy-smoke-test.mjs [--task-id 6793] [--duration 15]
 */
import Database from 'better-sqlite3'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import {
  XYQ_VIDEO_PART_AGENT,
  XYQ_VIDEO_MODELS,
  buildXyqVideoPartToolParam,
  buildXyqSubmitMessage,
} from '../src/constants/xyq-web.js'
import {
  submitXyqRun,
  pollXyqRunOnce,
  validateXyqSession,
  decodeXyqTaskId,
  encodeXyqTaskId,
  uploadXyqAsset,
} from '../src/services/xyq-web-client.js'

const dbPath = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const taskId = Number(process.argv.find((_, i, a) => a[i - 1] === '--task-id') || 6793)
const durationSec = Number(process.argv.find((_, i, a) => a[i - 1] === '--duration') || 15)
const modelFlag = process.argv.find((_, i, a) => a[i - 1] === '--model') || '2.0-fast'
const skipAudio = process.argv.includes('--no-audio')
const skipImages = process.argv.includes('--no-images')
const shortPrompt = process.argv.includes('--short-prompt')
const maxImages = Number(process.argv.find((_, i, a) => a[i - 1] === '--max-images') || 0) || null
const siteModel = modelFlag === '2.5' ? XYQ_VIDEO_MODELS.SEEDANCE_2_5 : XYQ_VIDEO_MODELS.FAST_VIP

function argFlag(name) {
  const i = process.argv.indexOf(name)
  return i >= 0 ? process.argv[i + 1] : null
}

function loadActiveSession() {
  const db = new Database(dbPath, { readonly: true })
  const row = db.prepare(`SELECT value FROM app_meta WHERE key = 'xyq_web_session'`).get()
  db.close()
  if (!row?.value) throw new Error('DB 中无 xyq_web_session')
  const store = JSON.parse(row.value)
  const id = store.activeId || store.sessions?.[0]?.id
  const session = (store.sessions || []).find(s => s.id === id) || store.sessions?.[0]
  if (!session?.accessKey && !session?.access_key) throw new Error('无可用 Access Key')
  return {
    id: session.id,
    label: session.label || session.id,
    accessKey: String(session.accessKey || session.access_key).trim(),
  }
}

function loadTaskRecord(id) {
  const db = new Database(dbPath, { readonly: true })
  const row = db.prepare(`
    SELECT prompt, duration, resolution, aspect_ratio, reference_payload, model
    FROM video_generations WHERE id = ?
  `).get(id)
  db.close()
  if (!row) throw new Error(`任务 #${id} 不存在`)
  return row
}

function parseRefs(raw) {
  if (!raw) return []
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
  const list = Array.isArray(parsed) ? parsed : (parsed?.content_refs || [])
  return list.filter(r => r?.url && r?.type)
}

async function fetchMedia(url) {
  const u = String(url).trim()
  if (u.startsWith('/static/') || u.startsWith('static/')) {
    const rel = u.replace(/^\//, '')
    const local = join('/opt/hongguoduanju/data', rel)
    if (existsSync(local)) {
      const buffer = readFileSync(local)
      const ext = local.split('.').pop()?.toLowerCase() || 'bin'
      const mime = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
        : ext === 'webp' ? 'image/webp' : ext === 'mp3' ? 'audio/mpeg' : ext === 'wav' ? 'audio/wav'
        : ext === 'mp4' ? 'video/mp4' : 'application/octet-stream'
      return { buffer, filename: local.split('/').pop() || 'file', mimeType: mime }
    }
  }
  const full = u.startsWith('http') ? u : `http://127.0.0.1:5679${u.startsWith('/') ? u : '/' + u}`
  const resp = await fetch(full)
  if (!resp.ok) throw new Error(`fetch ${full} HTTP ${resp.status}`)
  const buffer = Buffer.from(await resp.arrayBuffer())
  const ct = String(resp.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim()
  const filename = u.split('/').pop()?.split('?')[0] || 'ref.bin'
  return { buffer, filename, mimeType: ct }
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

async function main() {
  const record = loadTaskRecord(taskId)
  const refs = parseRefs(record.reference_payload)
  let images = refs.filter(r => r.type === 'image')
  let audios = refs.filter(r => r.type === 'audio')
  let videos = refs.filter(r => r.type === 'video')
  if (skipAudio) audios = []
  if (skipImages) images = []
  if (maxImages != null && maxImages > 0) images = images.slice(0, maxImages)

  console.log('=== 小云雀 Fast 2.0 重载荷测试 ===')
  console.log('reuse task:', taskId, `refs=${images.length}图/${audios.length}音/${videos.length}视频`)
  console.log('duration:', durationSec, 's model:', siteModel)

  if (images.length === 0 && audios.length === 0) {
    throw new Error('参考素材为空，无法测试')
  }

  const session = loadActiveSession()
  console.log('session:', session.label)

  const valid = await validateXyqSession(session)
  console.log('access_key valid:', valid)
  if (!valid) throw new Error('Access Key 无效')

  const uploadedImages = []
  const uploadedAudios = []
  const uploadedVideos = []
  const assetIds = []

  for (const ref of [...images, ...videos, ...audios]) {
    console.log(`uploading ${ref.type}: ${String(ref.url).slice(0, 80)}...`)
    const media = await fetchMedia(ref.url)
    const assetId = await uploadXyqAsset(session, media)
    assetIds.push(assetId)
    const item = { pippit_asset_id: assetId, name: media.filename }
    if (ref.type === 'video') uploadedVideos.push(item)
    else if (ref.type === 'audio') uploadedAudios.push(item)
    else uploadedImages.push(item)
    console.log(`  -> asset_id=${assetId}`)
  }

  const prompt = shortPrompt
    ? '橘猫在窗台打盹，镜头缓慢推近，电影感，无字幕。'
    : String(record.prompt || '').trim().slice(0, 3000)
  const ratio = String(record.aspect_ratio || '9:16')
  const resolution = String(record.resolution || '480p')

  const videoPartToolParam = buildXyqVideoPartToolParam({
    model: siteModel,
    prompt,
    duration: durationSec,
    aspectRatio: ratio,
    resolution,
    images: uploadedImages,
    videos: uploadedVideos,
    audios: uploadedAudios,
  })
  videoPartToolParam.duration_sec = durationSec

  console.log('\n--- submit ---')
  console.log(JSON.stringify({
    imageCount: uploadedImages.length,
    audioCount: uploadedAudios.length,
    videoCount: uploadedVideos.length,
    prompt_len: prompt.length,
    ratio,
    resolution,
    duration_sec: durationSec,
    model: videoPartToolParam.model,
  }))

  const t0 = Date.now()
  const result = await submitXyqRun(session, {
    message: buildXyqSubmitMessage({ prompt, model: siteModel, duration: durationSec }),
    agentName: XYQ_VIDEO_PART_AGENT,
    videoPartToolParam,
  })
  console.log('submit OK thread:', result.threadId, 'run:', result.runId, 'ms:', Date.now() - t0)

  const decoded = decodeXyqTaskId(encodeXyqTaskId(result.threadId, result.runId))

  console.log('\n--- poll ---')
  for (let i = 1; i <= 90; i++) {
    await sleep(i === 1 ? 5000 : 10000)
    try {
      const poll = await pollXyqRunOnce(session, decoded.threadId, decoded.runId)
      console.log(`attempt ${i}: status=${poll.status}${poll.error ? ` error=${poll.error}` : ''}${poll.videoUrl ? ' HAS_URL' : ''}`)
      if (poll.status === 'completed' && poll.videoUrl) {
        console.log('\n=== 重载荷测试成功 ===')
        console.log('video_url:', poll.videoUrl)
        return
      }
      if (poll.status === 'failed' || poll.status === 'canceled' || poll.status === 'requires_action') {
        console.log('\n=== 重载荷测试失败（上游明确失败）===')
        process.exitCode = 1
        return
      }
    } catch (err) {
      console.log(`attempt ${i}: THROW ${err.message}`)
      if (/创作失败|服务器繁忙|积分不足|invalid|参数|duration|Ak明细/i.test(String(err.message))) {
        console.log('\n=== 重载荷测试失败（API/上游拒绝）===')
        process.exitCode = 1
        return
      }
    }
  }
  console.log('\n=== 重载荷测试超时 ===')
  process.exitCode = 1
}

main().catch(err => {
  console.error('FATAL:', err.message || err)
  process.exit(1)
})
