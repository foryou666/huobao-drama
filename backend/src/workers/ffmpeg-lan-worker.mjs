#!/usr/bin/env node
/**
 * 局域网 ffmpeg worker：领取拼接、裁切、切镜、抽帧、抽音轨，做完回传。
 * 服务器不再跑这些 ffmpeg。
 *
 * 环境变量：
 *   YINGGUANG_API_BASE   默认 https://ai.weikuaiche.cn
 *   FFMPEG_LAN_WORKER_ID 本机名，可选
 *   COMFY_WORKER_API_KEY 若站点开启了 worker 密钥，填同一把
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const API_BASE = String(process.env.YINGGUANG_API_BASE || 'https://ai.weikuaiche.cn').replace(/\/+$/, '')
const WORKER_ID = String(process.env.FFMPEG_LAN_WORKER_ID || 'lan-ffmpeg').trim() || 'lan-ffmpeg'
const API_KEY = String(process.env.COMFY_WORKER_API_KEY || '').trim()
const POLL_MS = Number(process.env.FFMPEG_LAN_POLL_MS || 8000)
const OPS = 'concat,cut,mux,scene-detect,blur-band,audio-extract,frames'
const CACHE_DIR = path.join(os.tmpdir(), 'ffmpeg-lan-cache')

function headers(json = false) {
  const h = {
    'X-Comfy-H3-Worker-Id': WORKER_ID,
    'X-Ffmpeg-Lan-Ops': OPS,
  }
  if (API_KEY) h.Authorization = `Bearer ${API_KEY}`
  if (json) h['Content-Type'] = 'application/json'
  return h
}

async function api(pathname, { method = 'GET', body, isForm } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/ffmpeg-lan${pathname}`, {
    method,
    headers: isForm ? headers() : headers(!!body && !isForm),
    body,
  })
  const text = await res.text()
  let data = null
  try { data = JSON.parse(text) } catch { /* ignore */ }
  if (!res.ok || (data && data.code && data.code !== 200)) {
    throw new Error(data?.message || text.slice(0, 300) || `HTTP ${res.status}`)
  }
  return data?.data ?? data
}

function cacheFile(key) {
  const safe = String(key || '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120)
  return path.join(CACHE_DIR, safe)
}

function restoreCache(key, dest) {
  if (!key || /^https?:\/\//i.test(key)) return false
  const file = cacheFile(key)
  try {
    const stat = fs.statSync(file)
    if (stat.size > 0 && Date.now() - stat.mtimeMs < 30 * 60 * 1000) {
      fs.copyFileSync(file, dest)
      return true
    }
  } catch { /* miss */ }
  return false
}

function storeCache(key, dest) {
  if (!key || /^https?:\/\//i.test(key)) return
  fs.mkdirSync(CACHE_DIR, { recursive: true })
  fs.copyFileSync(dest, cacheFile(key))
}

async function downloadSource(job, source, dest) {
  if (restoreCache(source.key, dest)) return
  const url = source.url || `${API_BASE}/api/v1/ffmpeg-lan/jobs/${job.id}/sources/${source.index}`
  const res = await fetch(url, { headers: source.url ? {} : headers() })
  if (!res.ok) throw new Error(`下载第 ${source.index + 1} 段失败 ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (!buf.length) throw new Error(`第 ${source.index + 1} 段是空文件`)
  fs.writeFileSync(dest, buf)
  storeCache(source.key, dest)
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', ['-y', ...args], { windowsHide: true })
    let err = ''
    proc.stderr.on('data', (chunk) => { err = (err + chunk.toString()).slice(-4000) })
    proc.on('error', (error) => reject(new Error(error.message || '找不到 ffmpeg，请先安装并加入 PATH')))
    proc.on('close', (code) => {
      if (code === 0) resolve(err)
      else reject(new Error(err || `ffmpeg exit ${code}`))
    })
  })
}

function sourcesOf(job) {
  const list = Array.isArray(job.sources) && job.sources.length ? job.sources : job.inputs
  return Array.isArray(list) ? list : []
}

async function uploadVideo(job, filePath, filename) {
  const buf = fs.readFileSync(filePath)
  const form = new FormData()
  form.append('video', new Blob([buf], { type: 'video/mp4' }), filename)
  await api(`/jobs/${job.id}/complete`, { method: 'POST', body: form, isForm: true })
}

async function muxJob(job, dir, files) {
  if (files.length < 2) throw new Error('配乐需要成片和音轨')
  const outPath = path.join(dir, `mux-${job.id}.mp4`)
  const args = ['-i', files[0]]
  if (job.loop) args.push('-stream_loop', '-1')
  args.push(
    '-i', files[1],
    '-map', '0:v:0', '-map', '1:a:0',
    '-shortest',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k',
    '-movflags', '+faststart',
    outPath,
  )
  await runFfmpeg(args)
  await uploadVideo(job, outPath, `mux-${job.id}.mp4`)
}

async function concatJob(job, dir, files) {
  const listPath = path.join(dir, 'list.txt')
  const list = files.map((file) => `file '${file.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n')
  fs.writeFileSync(listPath, list, 'utf8')
  const outPath = path.join(dir, `merged-${job.id}.mp4`)
  await runFfmpeg([
    '-f', 'concat', '-safe', '0', '-i', listPath,
    '-fflags', '+genpts',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '23',
    '-c:a', 'aac', '-ar', '48000', '-b:a', '192k',
    '-movflags', '+faststart',
    outPath,
  ])
  await uploadVideo(job, outPath, `merged-${job.id}.mp4`)
}

async function cutJob(job, dir, input) {
  const outPath = path.join(dir, `cut-${job.id}.mp4`)
  const start = Math.max(0, Number(job.start_sec) || 0)
  const dur = Math.max(0.1, Number(job.duration_sec) || 1)
  await runFfmpeg([
    '-ss', String(start), '-i', input, '-t', String(dur),
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '23',
    '-c:a', 'aac', '-movflags', '+faststart',
    outPath,
  ])
  await uploadVideo(job, outPath, `cut-${job.id}.mp4`)
}

async function blurJob(job, dir, input) {
  const ratio = Math.min(0.35, Math.max(0.12, Number(job.band_ratio) || 0.2))
  const fc = `[0:v]split[base][tmp];[tmp]crop=iw:ih*${ratio}:0:ih-ih*${ratio},boxblur=24:8[blur];[base][blur]overlay=0:H-h[vout]`
  const outPath = path.join(dir, `blur-${job.id}.mp4`)
  await runFfmpeg([
    '-i', input,
    '-filter_complex', fc,
    '-map', '[vout]', '-map', '0:a?',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'copy', '-shortest', '-movflags', '+faststart',
    outPath,
  ])
  await uploadVideo(job, outPath, `blur-${job.id}.mp4`)
}

async function audioJob(job, dir, input) {
  const outPath = path.join(dir, `audio-${job.id}.wav`)
  await runFfmpeg(['-i', input, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', outPath])
  const buf = fs.readFileSync(outPath)
  const form = new FormData()
  form.append('video', new Blob([buf], { type: 'audio/wav' }), `audio-${job.id}.wav`)
  await api(`/jobs/${job.id}/complete`, { method: 'POST', body: form, isForm: true })
}

function parseSceneTimes(stderr) {
  const times = new Set()
  const re = /pts_time:([0-9.]+)/g
  for (const match of stderr.matchAll(re)) {
    const t = Number(match[1])
    if (Number.isFinite(t) && t > 0.05) times.add(Math.round(t * 100) / 100)
  }
  return [...times].sort((a, b) => a - b)
}

async function sceneJob(job, input) {
  const threshold = Number(job.threshold) || 0.32
  let stderr = ''
  try {
    stderr = await runFfmpeg([
      '-hide_banner', '-i', input,
      '-filter:v', `select=gt(scene\\,${threshold}),showinfo`,
      '-f', 'null', '-',
    ])
  } catch (err) {
    stderr = String(err?.message || '')
    if (!stderr.includes('pts_time')) throw err
  }
  await api(`/jobs/${job.id}/result`, {
    method: 'POST',
    body: JSON.stringify({ times: parseSceneTimes(stderr) }),
  })
}

async function framesJob(job, dir, input) {
  const times = Array.isArray(job.times) ? job.times : []
  const frames = []
  for (const time of times) {
    const mark = Math.max(0, Number(time) || 0)
    const outPath = path.join(dir, `frame-${mark.toFixed(3)}.jpg`)
    await runFfmpeg(['-ss', mark.toFixed(3), '-i', input, '-frames:v', '1', '-q:v', '2', outPath])
    const buf = fs.readFileSync(outPath)
    const form = new FormData()
    form.append('frame', new Blob([buf], { type: 'image/jpeg' }), `frame-${mark.toFixed(3)}.jpg`)
    const saved = await api(`/jobs/${job.id}/frames`, { method: 'POST', body: form, isForm: true })
    if (!saved?.path) throw new Error('抽帧回传没有路径')
    frames.push({ time: mark, path: saved.path })
  }
  await api(`/jobs/${job.id}/result`, {
    method: 'POST',
    body: JSON.stringify({ frames }),
  })
}

async function runJob(job) {
  const kind = job.kind || 'concat'
  const sources = sourcesOf(job)
  if (!sources.length) throw new Error('任务没有源片')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `ffmpeg-lan-${job.id}-`))
  const beat = setInterval(() => {
    api(`/jobs/${job.id}/heartbeat`, { method: 'POST', body: '{}' }).catch(() => {})
  }, 20_000)
  try {
    const files = []
    for (const source of sources) {
      const dest = path.join(dir, `${String(source.index).padStart(3, '0')}.mp4`)
      await downloadSource(job, source, dest)
      files.push(dest)
    }
    if (kind === 'concat') await concatJob(job, dir, files)
    else if (kind === 'mux') await muxJob(job, dir, files)
    else if (kind === 'cut') await cutJob(job, dir, files[0])
    else if (kind === 'blur-band') await blurJob(job, dir, files[0])
    else if (kind === 'audio-extract') await audioJob(job, dir, files[0])
    else if (kind === 'scene-detect') await sceneJob(job, files[0])
    else if (kind === 'frames') await framesJob(job, dir, files[0])
    else throw new Error(`不认识的任务 ${kind}`)
    console.log(`完成 #${job.id} ${kind}`)
  } finally {
    clearInterval(beat)
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

async function loop() {
  console.log(`ffmpeg worker 启动 → ${API_BASE} (${OPS})`)
  await api('/health')
  while (true) {
    try {
      const data = await api('/jobs/claim', { method: 'POST', body: '{}' })
      const job = data?.job
      if (job?.id) {
        console.log(`领取 #${job.id} ${job.kind || 'concat'}，${sourcesOf(job).length} 段`)
        try {
          await runJob(job)
        } catch (err) {
          console.error(`失败 #${job.id}:`, err.message)
          await api(`/jobs/${job.id}/fail`, {
            method: 'POST',
            body: JSON.stringify({ error: err.message || '处理失败' }),
          }).catch(() => {})
        }
      } else {
        await new Promise((r) => setTimeout(r, POLL_MS))
      }
    } catch (err) {
      console.error('领取循环出错:', err.message)
      await new Promise((r) => setTimeout(r, POLL_MS))
    }
  }
}

loop().catch((err) => {
  console.error(err)
  process.exit(1)
})
