#!/usr/bin/env node
/**
 * 通道12 局域网 worker：向公网 inbox 领取任务 → 本机 ComfyUI → 回传成片。
 *
 * 环境变量：
 *   YINGGUANG_API_BASE     默认 https://ai.weikuaiche.cn
 *   COMFY_H3_WORKER_ID     本机名，可选
 *   COMFY_BASE             默认 http://127.0.0.1:8188
 *   COMFY_H3_WORKFLOW      workflow API JSON 路径，默认同目录 comfy-h3-workflow.placeholder.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const API_BASE = String(process.env.YINGGUANG_API_BASE || 'https://ai.weikuaiche.cn').replace(/\/+$/, '')
const WORKER_ID = String(process.env.COMFY_H3_WORKER_ID || 'lan-worker').trim() || 'lan-worker'
const COMFY_BASE = String(process.env.COMFY_BASE || 'http://127.0.0.1:8188').replace(/\/+$/, '')
function resolveWorkflowPath() {
  const fromEnv = String(process.env.COMFY_H3_WORKFLOW || '').trim()
  if (fromEnv) return fromEnv
  for (const name of ['hailuo3.json', 'hailuo3-api.json', 'workflow.json']) {
    const p = path.join(__dirname, name)
    if (fs.existsSync(p)) return p
  }
  return path.join(__dirname, 'comfy-h3-workflow.placeholder.json')
}
const WORKFLOW_PATH = resolveWorkflowPath()
const POLL_MS = Number(process.env.COMFY_H3_POLL_MS || 8000)

function headers(json = false) {
  const h = {
    'X-Comfy-H3-Worker-Id': WORKER_ID,
  }
  if (json) h['Content-Type'] = 'application/json'
  return h
}

async function api(pathname, { method = 'GET', body, isForm } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/channel-12${pathname}`, {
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

function deepReplace(value, map) {
  if (typeof value === 'string') {
    let next = value
    for (const [k, v] of Object.entries(map)) next = next.split(k).join(String(v))
    return next
  }
  if (Array.isArray(value)) return value.map((item) => deepReplace(item, map))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = deepReplace(v, map)
    return out
  }
  return value
}

function aspectSize(aspect, duration) {
  const portrait = String(aspect) === '9:16'
  return {
    width: portrait ? 720 : 1280,
    height: portrait ? 1280 : 720,
    duration: Math.min(15, Math.max(5, Math.round(Number(duration) || 5))),
  }
}

function guessExt(url, fallback) {
  try {
    const p = new URL(url).pathname
    const m = p.match(/\.(png|jpe?g|webp|gif|mp4|webm|mov|mp3|wav|m4a|aac)(?:$|\?)/i)
    if (m) return `.${m[1].toLowerCase().replace('jpeg', 'jpg')}`
  } catch { /* ignore */ }
  return fallback
}

async function uploadMediaToComfy(url, { prefix = 'h3ref', fallbackExt = '.png', mime = 'application/octet-stream' } = {}) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`下载参考素材失败 ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  const ext = guessExt(url, fallbackExt)
  const name = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}${ext}`
  const form = new FormData()
  form.append('image', new Blob([buf], { type: mime }), name)
  form.append('overwrite', 'true')
  const up = await fetch(`${COMFY_BASE}/upload/image`, { method: 'POST', body: form })
  const json = await up.json()
  if (!up.ok) throw new Error(`Comfy 上传参考素材失败: ${JSON.stringify(json).slice(0, 200)}`)
  return json.name || json.filename || name
}

async function uploadRefToComfy(url) {
  return uploadMediaToComfy(url, { prefix: 'h3ref', fallbackExt: '.png', mime: 'image/png' })
}

async function buildRefReplaceMap(job) {
  const imageUrls = Array.isArray(job.image_urls) ? job.image_urls.filter(Boolean).slice(0, 9) : []
  const videoUrls = Array.isArray(job.video_urls) ? job.video_urls.filter(Boolean).slice(0, 3) : []
  const audioUrls = Array.isArray(job.audio_urls) ? job.audio_urls.filter(Boolean).slice(0, 3) : []
  if (!imageUrls.length) throw new Error('任务没有参考图')

  const map = {}
  const imageNames = []
  for (let i = 0; i < imageUrls.length; i++) {
    const name = await uploadMediaToComfy(imageUrls[i], { prefix: `h3img${i + 1}`, fallbackExt: '.png', mime: 'image/png' })
    imageNames.push(name)
    map[`__REF_IMAGE_${i + 1}__`] = name
  }
  map.__REF_IMAGE__ = imageNames[0]
  for (let i = imageNames.length + 1; i <= 9; i++) map[`__REF_IMAGE_${i}__`] = imageNames[0]

  const videoNames = []
  for (let i = 0; i < videoUrls.length; i++) {
    const name = await uploadMediaToComfy(videoUrls[i], { prefix: `h3vid${i + 1}`, fallbackExt: '.mp4', mime: 'video/mp4' })
    videoNames.push(name)
    map[`__REF_VIDEO_${i + 1}__`] = name
  }
  if (videoNames[0]) map.__REF_VIDEO__ = videoNames[0]
  for (let i = videoNames.length + 1; i <= 3; i++) {
    if (videoNames[0]) map[`__REF_VIDEO_${i}__`] = videoNames[0]
  }

  const audioNames = []
  for (let i = 0; i < audioUrls.length; i++) {
    const name = await uploadMediaToComfy(audioUrls[i], { prefix: `h3aud${i + 1}`, fallbackExt: '.mp3', mime: 'audio/mpeg' })
    audioNames.push(name)
    map[`__REF_AUDIO_${i + 1}__`] = name
  }
  if (audioNames[0]) map.__REF_AUDIO__ = audioNames[0]
  for (let i = audioNames.length + 1; i <= 3; i++) {
    if (audioNames[0]) map[`__REF_AUDIO_${i}__`] = audioNames[0]
  }

  return map
}

async function waitHistory(promptId, timeoutMs = 20 * 60 * 1000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const res = await fetch(`${COMFY_BASE}/history/${promptId}`)
    const hist = await res.json()
    const item = hist?.[promptId]
    if (item?.status?.completed || item?.outputs) return item
    await new Promise(r => setTimeout(r, 3000))
  }
  throw new Error('ComfyUI 等待超时')
}

function firstVideoOutput(historyItem) {
  const outputs = historyItem?.outputs || {}
  for (const node of Object.values(outputs)) {
    const videos = node?.videos || node?.gifs || node?.images || []
    for (const v of videos) {
      if (v?.filename) return v
    }
  }
  return null
}

async function downloadComfyFile(meta) {
  const q = new URLSearchParams({
    filename: meta.filename,
    subfolder: meta.subfolder || '',
    type: meta.type || 'output',
  })
  const res = await fetch(`${COMFY_BASE}/view?${q}`)
  if (!res.ok) throw new Error(`下载成片失败 ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

async function runJob(job) {
  const wfRaw = JSON.parse(fs.readFileSync(WORKFLOW_PATH, 'utf8'))
  const { width, height, duration } = aspectSize(job.aspect_ratio, job.duration)
  const refMap = await buildRefReplaceMap(job)
  const promptGraph = deepReplace(wfRaw, {
    __PROMPT__: job.prompt || '',
    __DURATION__: String(duration),
    __ASPECT__: job.aspect_ratio || '9:16',
    __WIDTH__: String(width),
    __HEIGHT__: String(height),
    ...refMap,
  })
  delete promptGraph._comment
  const submitted = await fetch(`${COMFY_BASE}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: promptGraph, client_id: WORKER_ID }),
  })
  const subJson = await submitted.json()
  if (!submitted.ok || !subJson.prompt_id) {
    throw new Error(`Comfy /prompt 失败: ${JSON.stringify(subJson).slice(0, 400)}`)
  }
  const beat = setInterval(() => {
    api(`/jobs/${job.id}/heartbeat`, { method: 'POST', body: '{}' }).catch(() => {})
  }, 30_000)
  try {
    const hist = await waitHistory(subJson.prompt_id)
    const file = firstVideoOutput(hist)
    if (!file) throw new Error('Comfy 未产出视频文件，请检查工作流输出节点')
    const buf = await downloadComfyFile(file)
    const form = new FormData()
    form.append('video', new Blob([buf], { type: 'video/mp4' }), file.filename || `h3-${job.id}.mp4`)
    await api(`/jobs/${job.id}/complete`, { method: 'POST', body: form, isForm: true })
    console.log(`完成 #${job.id}`)
  } finally {
    clearInterval(beat)
  }
}

async function loop() {
  console.log(`通道12 worker 启动 → ${API_BASE}  Comfy ${COMFY_BASE}`)
  await api('/health')
  while (true) {
    try {
      const data = await api('/jobs/claim', { method: 'POST', body: '{}' })
      const job = data?.job
      if (job?.id) {
        console.log(`领取 #${job.id}`)
        try {
          await runJob(job)
        } catch (err) {
          console.error(`失败 #${job.id}:`, err.message)
          await api(`/jobs/${job.id}/fail`, {
            method: 'POST',
            body: JSON.stringify({ error: err.message || 'ComfyUI 失败' }),
          }).catch(() => {})
        }
      } else {
        await new Promise(r => setTimeout(r, POLL_MS))
      }
    } catch (err) {
      console.error('领取循环出错:', err.message)
      await new Promise(r => setTimeout(r, POLL_MS))
    }
  }
}

loop().catch((err) => {
  console.error(err)
  process.exit(1)
})
