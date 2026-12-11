#!/usr/bin/env node
/**
 * 领取长于 30 秒的拆片任务：本机 rea-video 拆镜头，按不超过 30 秒分组后回传。
 * 不生成成片。
 *
 * 环境变量：
 *   YINGGUANG_API_BASE  默认 https://ai.weikuaiche.cn
 *   REA_VIDEO_BIN       默认 rea-video
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const API_BASE = String(process.env.YINGGUANG_API_BASE || 'https://ai.weikuaiche.cn').replace(/\/+$/, '')
const WORKER_ID = 'lan-rea-video'
const CHEAP_VLM = 'gemini-3.1-flash-lite-preview'
const POLL_MS = Number(process.env.FFMPEG_LAN_POLL_MS || 8000)
const GROUP_MAX = 30

function headers(json = false) {
  const h = {
    'X-Comfy-H3-Worker-Id': WORKER_ID,
    'X-Ffmpeg-Lan-Ops': 'rea-prompts-ready',
  }
  if (json) h['Content-Type'] = 'application/json'
  return h
}

async function api(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(`${API_BASE}/api/v1/ffmpeg-lan${pathname}`, {
    method,
    headers: headers(!!body),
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

function resolveRea() {
  const fromEnv = String(process.env.REA_VIDEO_BIN || '').trim()
  if (fromEnv) return fromEnv
  const check = spawnSync('rea-video', ['--help'], { windowsHide: true })
  if (check.status === 0) return 'rea-video'
  throw new Error('找不到 rea-video。请在这个窗口先执行 rea-video --help')
}

function vlmEnvFile() {
  const fromEnv = String(process.env.REA_VLM_ENV_FILE || '').trim()
  const beside = path.join(path.dirname(fileURLToPath(import.meta.url)), 'rea-video.env')
  const candidates = [fromEnv, beside, path.join(process.cwd(), 'rea-video.env')].filter(Boolean)
  return candidates.find((item) => fs.existsSync(item)) || ''
}

function envFileHas(name) {
  const file = vlmEnvFile()
  if (!file) return false
  return new RegExp(`^\\s*${name}\\s*=\\s*\\S`, 'm').test(fs.readFileSync(file, 'utf8'))
}

function cheapModelList(value) {
  return String(value || '').split(',').map((item) => {
    const name = item.trim()
    return name === 'gemini-3.5-flash' ? CHEAP_VLM : name
  }).filter(Boolean).join(',')
}

function childEnv() {
  const env = { ...process.env }
  if (env.REA_VLM_MODEL) env.REA_VLM_MODEL = cheapModelList(env.REA_VLM_MODEL)
  const custom = Boolean(env.REA_VLM_BASE_URL) || envFileHas('REA_VLM_BASE_URL')
  if (custom && !env.REA_VLM_MEDIA && !envFileHas('REA_VLM_MEDIA')) env.REA_VLM_MEDIA = 'frames'
  return env
}

function cheapEnvFile() {
  const file = vlmEnvFile()
  if (!file) return ''
  const text = fs.readFileSync(file, 'utf8')
  const replaced = text.replace(/^(\s*REA_VLM_MODEL\s*=\s*)([^\r\n#]+)/m, (_, prefix, value) => `${prefix}${cheapModelList(value)}`)
  if (replaced === text) return file
  const dest = path.join(os.tmpdir(), 'rea-video-cheap.env')
  fs.writeFileSync(dest, replaced, 'utf8')
  return dest
}

function reaArgs(args) {
  const file = cheapEnvFile()
  return file ? ['--env-file', file, ...args] : args
}

function vlmHint() {
  const file = vlmEnvFile()
  const model = cheapModelList(process.env.REA_VLM_MODEL || '')
  if (file) return model ? `VLM 配置文件已找到，模型 ${model}` : 'VLM 配置文件已找到'
  if (process.env.REA_VLM_BASE_URL && process.env.REA_VLM_API_KEY && model) return `VLM 模型 ${model}`
  if (process.env.GEMINI_API_KEY) return 'VLM 使用 GEMINI_API_KEY'
  return '这个窗口没看到 VLM 配置。密钥若在文件里，把文件命名为脚本同目录的 rea-video.env'
}

function vlmMissed(summary) {
  return /未开 VLM|not_configured|全部调用失败|等同未开|没找到配置/.test(String(summary || ''))
}

function run(bin, args, cwd) {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, reaArgs(args), { cwd, windowsHide: true, env: childEnv() })
    let out = ''
    let err = ''
    proc.stdout.on('data', (chunk) => { out += chunk.toString() })
    proc.stderr.on('data', (chunk) => { err = (err + chunk.toString()).slice(-4000) })
    proc.on('error', (error) => reject(error))
    proc.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err || out || `exit ${code}`))))
  })
}

async function downloadSource(job, source, dest) {
  const url = source.url || `${API_BASE}/api/v1/ffmpeg-lan/jobs/${job.id}/sources/${source.index}`
  const res = await fetch(url, { headers: source.url ? {} : headers() })
  if (!res.ok) throw new Error(`下载原片失败 ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (!buf.length) throw new Error('原片是空文件')
  fs.writeFileSync(dest, buf)
}

function textField(item, keys) {
  if (!item || typeof item !== 'object') return ''
  for (const key of keys) {
    const value = item[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (value && typeof value === 'object') {
      const nested = value.text || value.zh || value.content || value.line || value.description
      if (typeof nested === 'string' && nested.trim()) return nested.trim()
    }
  }
  return ''
}

function pictureOf(item) {
  const vlm = item?.vlm && typeof item.vlm === 'object' ? item.vlm : {}
  const rep = vlm.replication && typeof vlm.replication === 'object' ? vlm.replication : {}
  const picture = textField(rep, ['video_prompt', 'motion_prompt'])
    || textField(vlm, ['description'])
    || textField(item, ['description_zh', 'description', 'caption', 'summary', 'look', 'action'])
  const shotSize = textField(vlm, ['shot_size'])
  const who = textField(vlm.performance, ['who'])
  return {
    description: picture.slice(0, 500),
    imagePrompt: textField(rep, ['image_prompt']).slice(0, 500),
    who: who.slice(0, 12),
    shotSize,
  }
}

function shotsOf(data) {
  const list = Array.isArray(data?.shots) ? data.shots : []
  return list
    .map((item) => {
      const picture = pictureOf(item)
      return {
        index: Number(item.index) || 0,
        start: Number(item.start),
        end: Number(item.end),
        description: picture.description,
        imagePrompt: picture.imagePrompt,
        who: picture.who,
        shotSize: picture.shotSize,
        said: textField(item, ['said', 'dialogue', 'subtitle', 'line']).slice(0, 80),
      }
    })
    .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end) && item.end > item.start)
    .sort((a, b) => a.start - b.start)
}

function timedLines(list) {
  if (!Array.isArray(list)) return []
  return list.map((item) => ({
    start: Number(item?.start ?? item?.start_sec),
    end: Number(item?.end ?? item?.end_sec),
    text: textField(item, ['text', 'line', 'content', 'said', 'subtitle']).slice(0, 80),
  })).filter((item) => item.text && Number.isFinite(item.start) && item.end > item.start)
}

function cueLines(list) {
  if (!Array.isArray(list)) return []
  return list.map((item) => {
    const rows = Array.isArray(item?.lines) ? item.lines.map((row) => String(row || '').trim()).filter(Boolean) : []
    const text = (rows.join('，') || String(item?.text || '').replace(/\//g, '，')).trim()
    return {
      start: Number(item?.t0 ?? item?.start ?? item?.start_sec),
      end: Number(item?.t1 ?? item?.end ?? item?.end_sec),
      text: text.slice(0, 80),
    }
  }).filter((item) => item.text && Number.isFinite(item.start) && item.end > item.start)
}

function speechLines(data) {
  const pack = data?.packaging || {}
  const burned = cueLines((Array.isArray(pack.text_cues) ? pack.text_cues : []).filter((item) => item?.kind === 'subtitle' && !item?.part_of_picture))
  const subtitles = burned.length ? burned : [
    ...timedLines(pack.subtitles),
    ...timedLines(data?.subtitles),
    ...timedLines(data?.ocr?.lines),
  ]
  const spoken = [
    ...timedLines(data?.speech?.lines),
    ...timedLines(data?.speech?.utterances),
    ...timedLines(data?.audio?.lines),
  ]
  const kept = [...subtitles]
  for (const line of spoken) {
    const covered = subtitles.some((item) => line.start < item.end - 0.05 && line.end > item.start + 0.05)
    if (!covered) kept.push(line)
  }
  return kept.sort((a, b) => a.start - b.start)
}

function asPromptText(value) {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object') {
    return String(value.prompt || value.text || value.content || '').trim()
  }
  return ''
}

function collectPrompts(outDir, breakdown) {
  const found = []
  const filePath = path.join(outDir, 'remake', 'prompts.json')
  if (fs.existsSync(filePath)) {
    try {
      const file = JSON.parse(fs.readFileSync(filePath, 'utf8'))
      if (file && typeof file === 'object' && !Array.isArray(file)) {
        for (const [id, value] of Object.entries(file)) {
          const prompt = asPromptText(value)
          if (prompt) found.push({ id, prompt })
        }
      }
    } catch { /* ignore unreadable prompts file */ }
  }
  const units = breakdown?.production_plan?.units || breakdown?.remake?.units || []
  for (const unit of units) {
    const prompt = asPromptText(unit?.prompt || unit?.draft_prompt || unit?.prompt_draft)
    if (!prompt) continue
    found.push({
      id: String(unit.id || `u${found.length + 1}`),
      prompt,
      shots: Array.isArray(unit.shots) ? unit.shots.map(Number).filter((n) => Number.isFinite(n)) : [],
      start_sec: Number(unit.start ?? unit.start_sec),
      end_sec: Number(unit.end ?? unit.end_sec),
    })
  }
  const byId = new Map()
  for (const item of found) {
    const prev = byId.get(item.id)
    if (!prev || item.prompt.length > prev.prompt.length) byId.set(item.id, item)
  }
  return [...byId.values()]
}

function attachPrompts(groups, prompts) {
  return groups.map((group) => {
    const matched = prompts.filter((item) => {
      if (item.shots?.length) return item.shots.some((n) => group.shots.includes(n))
      if (Number.isFinite(item.start_sec) && Number.isFinite(item.end_sec)) {
        return item.start_sec < group.end_sec - 0.05 && item.end_sec > group.start_sec + 0.05
      }
      return false
    })
    const prompt = matched.map((item) => item.prompt).filter(Boolean).join('\n\n').slice(0, 4000)
    return { ...group, prompt }
  })
}

function bindGroupPrompts(groups, prompts) {
  const bound = attachPrompts(groups, prompts)
  if (bound.some((group) => group.prompt)) return bound
  const ordered = prompts.filter((item) => item.prompt)
  if (ordered.length !== bound.length) return bound
  return bound.map((group, index) => ({ ...group, prompt: ordered[index].prompt.slice(0, 4000) }))
}

const SITE_GRAMMAR = '谁说话切谁；对白=单人近景/特写（完整头+双肩）；禁止双人中景同框对谈；正反打前景最多虚化对方肩，对方脸禁止入画；硬切禁止叠化/淡入淡出；默认 50/65/85mm，重点句 100mm；禁止 24/28/35mm 空镜炫技；轴线不越轴；每个镜头有台词或 0.4 秒内接台词；禁止风景空镜、禁止对着无人空景播台词；对白必须张嘴且口型对准正在说的那句；禁止嘴部特写，焦点锁眼睛或整张脸；语速偏快，一句说完立刻硬切；台词逐字照写，不得删改同义替换。'

function parseReaShots(prompt) {
  const body = String(prompt || '')
    .split(/\n(?:结尾|【全程不变】)/)[0]
    .replace(/[–—－〜~]/g, '-')
  const found = []
  const push = (start, end, text) => {
    const line = String(text || '').trim()
    if (!line) return
    found.push({
      start: Number.isFinite(start) ? start : null,
      end: Number.isFinite(end) ? end : null,
      body: line,
    })
  }
  const patterns = [
    /(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*秒\s*[（(]\s*镜头\s*\d+\s*[）)]\s*[：:]\s*([^\n]+)/g,
    /镜头\s*\d+\s*[（(]\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*秒?\s*[）)]\s*[：:]\s*([^\n]+)/g,
    /(?:^|\n)\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*秒\s*[：:]\s*([^\n]+)/g,
  ]
  for (const re of patterns) {
    let match
    while ((match = re.exec(body))) push(Number(match[1]), Number(match[2]), match[3])
    if (found.length) return found.sort((a, b) => a.start - b.start)
  }
  const bare = /(?:^|\n)\s*镜头\s*\d+\s*[：:]\s*([^\n]+)/g
  let match
  while ((match = bare.exec(body))) push(null, null, match[1])
  return found
}

function subjectOf(body) {
  const cleaned = String(body || '')
    .replace(/大特写|特写|近景|中景|全景|远景/g, '')
    .replace(/镜头[^，。]*/g, '')
    .replace(/固定镜头|手持[^，。]*|仰拍|俯拍/g, '')
    .replace(/^[，。、\s]+/, '')
  const piece = cleaned.split(/[，。]/).map((item) => item.trim()).find(Boolean) || '说话人'
  return piece.slice(0, 14)
}

function sizeOf(body, hasLine) {
  if (hasLine && /大特写|特写/.test(body)) return { size: '特写', mm: '100mm' }
  if (hasLine) return { size: '近景', mm: '85mm' }
  if (/全景|远景/.test(body)) return { size: '全景', mm: '50mm' }
  if (/中景/.test(body)) return { size: '中景', mm: '50mm' }
  if (/特写/.test(body)) return { size: '特写', mm: '85mm' }
  return { size: '近景', mm: '65mm' }
}

function actionOf(body) {
  let text = String(body || '')
    .replace(/大特写|特写|近景|中景|全景|远景/g, '')
    .replace(/镜头[^，。]*/g, '')
    .replace(/固定镜头|手持微晃|仰拍|俯拍/g, '')
    .replace(/[^，。；]*AI\s*生成[^，。；]*/g, '')
    .replace(/[^，。；]*漂浮[^，。；]*/g, '')
    .replace(/[^，。；]*不连贯[^，。；]*/g, '')
    .replace(/[^，。；]*缺乏真实[^，。；]*/g, '')
    .replace(/[，。；]{2,}/g, '，')
    .replace(/^[，。；\s]+|[，。；\s]+$/g, '')
  if (text.length > 180) {
    const head = text.slice(0, 180)
    const mark = Math.max(head.lastIndexOf('。'), head.lastIndexOf('；'), head.lastIndexOf('，'))
    text = (mark > 40 ? head.slice(0, mark) : head).replace(/[，。；\s]+$/g, '')
  }
  return text || '按原片动作'
}

function assignSaid(shots, lines) {
  const buckets = new Map(shots.map((shot, index) => [shot.index || index + 1, []]))
  for (const line of lines) {
    let bestKey = 0
    let bestOverlap = 0
    shots.forEach((shot, index) => {
      const overlap = Math.min(line.end, shot.end) - Math.max(line.start, shot.start)
      if (overlap > bestOverlap) {
        bestOverlap = overlap
        bestKey = shot.index || index + 1
      }
    })
    if (!bestKey || bestOverlap <= 0.05) continue
    const list = buckets.get(bestKey)
    if (list && !list.includes(line.text)) list.push(line.text)
  }
  return buckets
}

function saidFor(group, shot, shots, saidMap) {
  const start = group.start_sec + shot.start
  const end = group.start_sec + shot.end
  let bestKey = 0
  let bestOverlap = 0
  shots.forEach((src, index) => {
    const overlap = Math.min(src.end, end) - Math.max(src.start, start)
    if (overlap > bestOverlap) {
      bestOverlap = overlap
      bestKey = src.index || index + 1
    }
  })
  return bestKey ? (saidMap.get(bestKey) || []) : []
}

function shotsInGroup(group, shots) {
  return group.shots.map((globalIndex) => (
    shots.find((item, index) => (item.index || index + 1) === globalIndex)
  )).filter(Boolean)
}

function matchLocal(locals, group, shot, index) {
  if (Number.isFinite(shot.start) && Number.isFinite(shot.end)) {
    const start = group.start_sec + shot.start
    const end = group.start_sec + shot.end
    let best = null
    let bestOverlap = 0
    for (const src of locals) {
      const overlap = Math.min(src.end, end) - Math.max(src.start, start)
      if (overlap > bestOverlap) {
        bestOverlap = overlap
        best = src
      }
    }
    if (best) return best
  }
  return locals[index] || null
}

function withPicture(shot, src) {
  const seen = String(src?.description || '').trim()
  const line = String(shot.body || '').trim()
  return {
    ...shot,
    body: seen || line || src?.said || '按原片动作',
    who: src?.who || '',
    shotSize: src?.shotSize || '',
  }
}

function timedShots(parsed, group, shots) {
  const locals = shotsInGroup(group, shots)
  const timed = parsed.map((shot, index) => {
    const src = matchLocal(locals, group, shot, index)
    let next = shot
    if (!(Number.isFinite(shot.start) && Number.isFinite(shot.end) && shot.end > shot.start)) {
      if (!src) return null
      next = {
        ...shot,
        start: Math.max(0, src.start - group.start_sec),
        end: Math.max(0, src.end - group.start_sec),
      }
    }
    return withPicture(next, src)
  }).filter((shot) => shot && shot.end > shot.start)
  if (timed.length) return timed
  return locals.map((shot) => withPicture({
    start: Math.max(0, shot.start - group.start_sec),
    end: Math.max(0, shot.end - group.start_sec),
    body: '',
  }, shot)).filter((shot) => shot.end > shot.start)
}

function polishGroups(groups, shots, saidMap) {
  return groups.map((group, groupIndex) => {
    const fromText = parseReaShots(group.prompt)
    const parsed = timedShots(fromText, group, shots)
    const raw = fromText.length ? '' : String(group.prompt || '').slice(0, 800)
    const blocks = []
    const flow = []
    parsed.forEach((shot, index) => {
      const saidLines = saidFor(group, shot, shots, saidMap)
      const who = shot.who || subjectOf(shot.body)
      const { size, mm } = sizeOf(`${shot.shotSize || ''} ${shot.body}`, saidLines.length > 0)
      const action = actionOf(shot.body)
      blocks.push([
        `【镜头${index + 1}·${who.slice(0, 8)} / ${size}】`,
        `【${mm}｜正面，完整头加双肩｜硬切｜${saidLines.length ? '立刻张嘴，' : ''}${action}｜焦点锁眼睛】`,
        saidLines.length ? saidLines.map((text) => `${who}（开口）：“${text}”`).join('\n') : `${who}：本镜无对白，闭嘴，0.4秒内接下一句。`,
      ].join('\n'))
      flow.push(`镜头${index + 1}`)
    })
    const overview = (String(group.prompt || '').match(/(?:一句话概述：|【概述】)\s*([^\n]+)/) || [])[1] || '按原片这场'
    const prompt = [
      `[分镜编号]：复刻-${groupIndex + 1}｜${overview.slice(0, 18)}`,
      `时长：约 ${group.duration_sec}s｜镜头数：${parsed.length || group.shots.length} 个｜画幅：16:9 横屏`,
      '',
      '[场景空间]',
      '以原片这场的地点为准。第一帧进入情节，禁止开场纯风景。',
      '',
      '[人物站位与轴线]',
      '谁说话，机位就切到谁的正面。轴线不越轴。对方的脸不入画，最多虚化肩。',
      '',
      '[人物、动作与台词]',
      blocks.join('\n\n') || '没有解析出镜头，不能出片。',
      '',
      '[镜头语言]',
      flow.length ? `${flow.join(' → ')}，一句说完立刻硬切。` : '硬切。',
      '',
      '[视觉特效/UI]',
      '无 UI、无字幕、无水印。台词只出声，不烧字。BGM 不得压过人声。',
      '',
      '[光影氛围]',
      '跟原片同一场的光。克制写实。',
      '',
      '[风格]',
      `台词驱动，正反打硬切。${SITE_GRAMMAR}`,
      '参考这一条原片的动作和场景。不要写成视频1、视频2。',
    ].join('\n').slice(0, 4000)
    return { ...group, prompt, raw }
  })
}

function groupShots(shots) {
  const groups = []
  let current = null
  for (const shot of shots) {
    const tooLong = current && shot.end - current.start_sec > GROUP_MAX + 0.05
    if (!current || tooLong) {
      current = { index: groups.length, start_sec: shot.start, end_sec: shot.end, duration_sec: 0, shots: [] }
      groups.push(current)
    }
    current.end_sec = shot.end
    current.duration_sec = Math.round((current.end_sec - current.start_sec) * 100) / 100
    current.shots.push(shot.index || current.shots.length + 1)
  }
  return groups
}

function sourceKeepPath(source) {
  const key = String(source?.key || source?.url || source || 'source')
  const name = path.basename(key).replace(/[^a-zA-Z0-9._-]/g, '_') || 'source'
  return path.join(os.tmpdir(), 'rea-video-keep', name, 'breakdown.json')
}

async function uploadBreakdown(job, filePath) {
  const form = new FormData()
  form.append('breakdown', new Blob([fs.readFileSync(filePath)]), 'breakdown.json')
  const res = await fetch(`${API_BASE}/api/v1/ffmpeg-lan/jobs/${job.id}/breakdown`, {
    method: 'POST',
    headers: headers(false),
    body: form,
  })
  const text = await res.text()
  let data = null
  try { data = JSON.parse(text) } catch { /* ignore */ }
  if (!res.ok || (data && data.code && data.code !== 200)) {
    throw new Error(data?.message || text.slice(0, 300) || `HTTP ${res.status}`)
  }
  return String(data?.data?.path || data?.path || '')
}

async function runJob(job) {
  const sources = Array.isArray(job.inputs) && job.inputs.length ? job.inputs : job.sources
  if (!sources?.length) throw new Error('任务没有原片')
  const bin = resolveRea()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `rea-video-${job.id}-`))
  const beat = setInterval(() => {
    api(`/jobs/${job.id}/heartbeat`, { method: 'POST', body: '{}' }).catch(() => {})
  }, 20_000)
  try {
    const kept = sourceKeepPath(sources[0])
    const outDir = path.join(dir, 'out')
    const breakdownPath = path.join(outDir, 'breakdown.json')
    fs.mkdirSync(outDir, { recursive: true })
    const reused = fs.existsSync(kept)
    if (reused) {
      console.log(`使用已保存的拆片结果 #${job.id}，不再识别`)
      fs.copyFileSync(kept, breakdownPath)
    } else {
      const input = path.join(dir, 'source.mp4')
      await downloadSource(job, sources[0], input)
      console.log(`拆片 #${job.id} …`)
      try {
        await run(bin, [
          'decompose', input, '-o', outDir,
          '--vlm', '--no-moments', '--lang', 'zh',
        ], dir)
      } catch (err) {
        if (!/asr|sherpa|speech|speaker/i.test(err.message)) throw err
        console.error('语音识别不可用，改为只读字幕：', err.message)
        fs.rmSync(outDir, { recursive: true, force: true })
        await run(bin, [
          'decompose', input, '-o', outDir,
          '--vlm', '--no-asr', '--no-speakers', '--no-moments', '--lang', 'zh',
        ], dir)
      }
      if (!fs.existsSync(breakdownPath)) throw new Error('没有产出 breakdown.json')
    }
    const breakdown = JSON.parse(fs.readFileSync(breakdownPath, 'utf8'))
    const shots = shotsOf(breakdown)
    if (!shots.length) throw new Error('没有拆出镜头')
    let summary = ''
    try { summary = await run(bin, ['summary', breakdownPath], dir) } catch { summary = '' }
    if (!reused && (!shots.some((shot) => shot.description) || vlmMissed(summary))) {
      throw new Error('视觉模型没有看画面。确认这个窗口能读到 APIMart 或 Gemini 配置后，重新打开脚本')
    }
    if (!reused) {
      fs.mkdirSync(path.dirname(kept), { recursive: true })
      fs.copyFileSync(breakdownPath, kept)
    }
    const breakdownRemote = await uploadBreakdown(job, breakdownPath)
    if (!breakdownRemote) throw new Error('拆片原文没有传回')
    console.log(`拆片原文已留下 ${breakdownRemote}`)
    const pack = buildRemakePack(breakdown, summary)
    if (!pack.groups.length || pack.groups.some((group) => !/【镜头1·/.test(group.prompt))) throw new Error('没有拆出可写的镜头')
    await api(`/jobs/${job.id}/result`, {
      method: 'POST',
      body: JSON.stringify({
        summary: pack.summary,
        shot_count: shots.length,
        breakdown_path: breakdownRemote,
        assets: pack.assets,
        groups: pack.groups,
        prompts: pack.prompts,
      }),
    })
    console.log(`完成 #${job.id}，${shots.length} 镜，${groups.length} 组，原文 ${breakdownRemote}`)
  } finally {
    clearInterval(beat)
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

async function loop() {
  console.log(`rea-video worker 启动 → ${API_BASE}`)
  console.log(vlmHint())
  resolveRea()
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
            body: JSON.stringify({ error: err.message || '拆片失败' }),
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

function roleOf(shot) {
  const blob = `${shot.imagePrompt}\n${shot.description}\n${shot.who}`
  if (/安全帽/.test(blob) && /工装|龙袍/.test(blob)) return '电工'
  if (/龙椅/.test(blob) && /龙袍|皇帝/.test(blob) && !/安全帽/.test(blob)) return '皇帝'
  if (/女/.test(shot.who) || /年轻女性|粉色刺绣/.test(shot.imagePrompt)) return '粉衣女子'
  if (/绿/.test(shot.imagePrompt) && /官/.test(shot.imagePrompt)) return '绿袍官员'
  if (/红/.test(shot.imagePrompt) && /官/.test(blob)) return '红袍官员'
  if (/一群|文武百官/.test(shot.imagePrompt)) return '殿前官员'
  return String(shot.who || '人物').replace(/群演|角色/g, '').slice(0, 6) || '人物'
}

function subtitleCues(breakdown) {
  const pack = breakdown?.packaging || {}
  const burned = cueLines((Array.isArray(pack.text_cues) ? pack.text_cues : []).filter((item) => item?.kind === 'subtitle' && !item?.part_of_picture))
  return burned.length >= 5 ? burned : speechLines(breakdown)
}

function dropEcho(lines) {
  const kept = []
  for (const line of lines) {
    const bare = line.text.replace(/[，。！？\s]/g, '')
    if (bare.length <= 1) continue
    const prev = kept[kept.length - 1]
    if (prev) {
      const other = prev.text.replace(/[，。！？\s]/g, '')
      let diff = Math.abs(bare.length - other.length)
      const n = Math.max(bare.length, other.length)
      for (let i = 0; i < Math.min(bare.length, other.length); i++) if (bare[i] !== other[i]) diff++
      if (n >= 4 && diff <= 1) continue
    }
    kept.push(line)
  }
  return kept
}

function cleanAction(text, hasLine) {
  let s = String(text || '')
    .replace(/镜头(?:固定|轻微推近|缓慢推进|缓慢拉远|缓慢向前推进|缓慢向后拉|继续缓慢推进|缓慢推近|运动)/g, '')
    .replace(/中景镜头|近景镜头|固定机位|平滑的/g, '')
    .replace(/AI生成[^，。]*|8k分辨率|高分辨率|高清晰度|高画质|电影质感|电影级布光|影视剧拍摄风格|影视剧风格|写实风格|写实摄影|写实拍摄风格|无形变|高饱和度|模拟古装剧拍摄效果|具有电影感/g, '')
    .replace(/说出“[^”]*”/g, '')
    .replace(/对着镜头|面对镜头/g, '向前')
    .replace(/正用手指指向镜头前方/g, '伸手指向前方')
    .replace(/口型配合台词|口型配合说话/g, '')
    .replace(/身穿|身着|头戴|佩戴|戴着/g, '')
    .replace(/龙袍戴安全帽|龙袍|安全帽|工程帽|冠冕|乌纱帽/g, '')
    .replace(/明黄色龙袍|华丽的黄色龙袍|精致的黄色龙袍|黄色龙袍|红色明代官服|红色官服|绿色官服|深蓝色官服|深蓝色工装|明代官服|白色塑料工程安全帽|白色工程安全帽|白色安全帽|金色冠冕|金色皇冠|乌纱帽|黑色官帽|黑色幞头/g, '')
    .replace(/两侧跪拜的群臣[^，。]*|一群[^，。]*官员[^，。]*/g, '身后的人只留虚化的肩')
    .replace(/[，。]{2,}/g, '，')
    .replace(/\s+/g, '')
  if (!hasLine) s = s.replace(/张嘴说话|大声喊叫|开口说话|嘴部开合|嘴部微动|先是惊讶地/g, '')
  const parts = s.split('，').map((part) => part.trim()).filter((part) => part.length > 1 && !/^(中景|近景|全景|一群|对着|他|她|老者|男子|一名|其中一人)$/.test(part) && !/身穿|身着|戴着|一群|其中一人/.test(part))
  s = parts.join('，').replace(/。+$/g, '')
  if (s.length > 72) {
    const head = s.slice(0, 72)
    const mark = head.lastIndexOf('，')
    s = (mark > 18 ? head.slice(0, mark) : head).replace(/[，]+$/g, '')
  }
  return s || (hasLine ? '看着对方把这句说完' : '做完这个动作')
}

function assetLook(name, samples) {
  const blob = samples.join('\n')
  if (name === '皇帝') return '中年男性，明黄色龙袍，金色冠冕，端坐在金色龙椅上。背景是金銮殿的龙纹屏风和红柱，暖金光，皮肤真实，无字幕，无水印。'
  if (name === '电工') return '年轻男子，白色工程安全帽始终戴着。登基前穿深蓝色工装；登基后改穿明黄色龙袍，安全帽不摘。金銮殿内，皮肤真实，无字幕，无水印。'
  if (name === '红袍官员') return '身材偏胖的中年官员，红色明代官服，胸口仙鹤补子，黑色乌纱帽。站在金銮殿红柱前，皮肤真实，无字幕，无水印。'
  if (name === '粉衣女子') return '年轻女子，高髻，金色发簪，粉色刺绣古装。金銮殿金色龙纹墙前，柔光，皮肤真实，无字幕，无水印。'
  if (name === '绿袍官员') return '中年官员，绿色明代官服，黑色乌纱帽。金銮殿红柱前，皮肤真实，无字幕，无水印。'
  if (name === '殿前官员') return '中年官员，明代官服，黑色乌纱帽。金銮殿红柱前的单人近景，皮肤真实，无字幕，无水印。'
  const picked = samples.sort((a, b) => b.length - a.length)[0] || blob
  return `${picked.replace(/8k分辨率|高分辨率|高清晰度|电影质感/g, '').slice(0, 180)}无字幕，无水印。`
}

function sceneOf(shots) {
  const blob = shots.map((shot) => `${shot.imagePrompt}\n${shot.description}`).join('\n')
  if (/龙椅|金銮|宫殿|朝堂/.test(blob)) {
    return {
      name: '金銮殿',
      image_prompt: '中国古代金銮殿内景。红柱，金色龙纹屏风，台阶上方一张金色龙椅，两侧留出站人的空地。暖金光，地面和纵深都看得见。没有人物，无字幕，无水印。',
    }
  }
  const place = (blob.match(/背景(?:是|为)[^，。]{4,24}/) || [])[0] || '能看见墙、地面和纵深的真实场地'
  return {
    name: '这场的场地',
    image_prompt: `${place}。没有人物，无字幕，无水印。`,
  }
}

function buildRemakePack(breakdown, summaryText) {
  const shots = shotsOf(breakdown).map((shot) => ({ ...shot, imagePrompt: shot.imagePrompt || '' }))
  const cues = dropEcho(subtitleCues(breakdown).filter((line) => line.text))
  const said = new Map(shots.map((shot) => [shot.index, []]))
  for (const line of cues) {
    let best = 0
    let bestOverlap = 0
    for (const shot of shots) {
      const overlap = Math.min(line.end, shot.end) - Math.max(line.start, shot.start)
      if (overlap > bestOverlap) {
        bestOverlap = overlap
        best = shot.index
      }
    }
    const list = said.get(best)
    if (list && bestOverlap > 0.05 && !list.includes(line.text)) list.push(line.text)
  }
  const units = []
  for (const shot of shots) {
    const lines = said.get(shot.index) || []
    if (!lines.length && !/抱拳|挥手|捂嘴|作揖/.test(shot.description)) continue
    if (lines.length <= 1) {
      units.push({ ...shot, lines })
      continue
    }
    const span = (shot.end - shot.start) / lines.length
    lines.forEach((text, index) => {
      units.push({
        ...shot,
        start: shot.start + span * index,
        end: shot.start + span * (index + 1),
        lines: [text],
      })
    })
  }
  const named = units.map((unit) => ({ ...unit, name: roleOf(unit) }))
  const byName = new Map()
  for (const unit of named) {
    const list = byName.get(unit.name) || []
    list.push(unit.imagePrompt || unit.description)
    byName.set(unit.name, list)
  }
  const scene = sceneOf(shots)
  const characters = [...byName.entries()].map(([name, samples]) => ({
    name,
    image_prompt: assetLook(name, samples),
    shots: named.filter((unit) => unit.name === name).map((unit) => unit.index),
  }))
  const bounds = []
  let cursor = named[0]?.start || 0
  const last = named[named.length - 1]?.end || cursor
  while (cursor < last - 0.05) {
    bounds.push(cursor)
    cursor += GROUP_MAX
  }
  bounds.push(last)
  const groups = []
  for (let g = 0; g < bounds.length - 1; g++) {
    const items = named.filter((unit) => unit.start >= bounds[g] - 0.05 && unit.start < bounds[g + 1] - 0.05)
    if (!items.length) continue
    const names = [...new Set(items.map((item) => item.name))]
    const blocks = items.map((unit, index) => {
      const lines = unit.lines || []
      const action = cleanAction(unit.description, lines.length > 0)
      const mouth = lines.length ? '立刻张嘴，' : '嘴闭上，'
      const quotes = lines.length
        ? lines.map((text) => `${unit.name}（开口）：“${text}”`).join('\n')
        : `${unit.name}不说话，做完这个动作。`
      return [
        `【镜头${index + 1}·${unit.name} / 近景】`,
        `【85mm｜正面，完整头加双肩｜硬切｜${mouth}${action}｜焦点锁眼睛】`,
        `用${unit.name}的参考图。`,
        quotes,
      ].join('\n')
    })
    const prompt = [
      `[分镜编号]：复刻-${groups.length + 1}｜${scene.name}`,
      `时长：约 ${Math.round((bounds[g + 1] - bounds[g]) * 100) / 100}s｜镜头数：${items.length} 个｜画幅：16:9 横屏`,
      `图1是${scene.name}。人物参考图：${names.map((name, index) => `图${index + 2}${name}`).join('，')}。图1必须是场景，人物站在这场里面，不要换脸，不要换衣服。`,
      '',
      '[场景空间]',
      scene.name === '金銮殿'
        ? '金銮殿内。红柱、金色龙纹屏风、台阶上的龙椅、地上的砖都看得见。人物站在殿里。'
        : `${scene.name}。能看见墙、地面和纵深。人物站在这场里面。`,
      '',
      '[人物站位与轴线]',
      '谁说话，机位就切到谁的正面。轴线不越轴。对方的脸不入画，最多虚化肩。',
      '',
      '[人物、动作与台词]',
      blocks.join('\n\n'),
      '',
      '[镜头语言]',
      `${items.map((_, index) => `镜头${index + 1}`).join(' → ')}，一句说完立刻硬切。`,
      '',
      '[视觉特效/UI]',
      '无 UI、无字幕、无水印。台词只出声，不烧字。BGM 不得压过人声。',
      '',
      '[光影氛围]',
      scene.name === '金銮殿' ? '殿内暖金光。' : '跟这一场同一套光。',
      '',
      '[风格]',
      '台词驱动，正反打硬切。谁说话切谁；对白用单人近景，完整头加双肩；禁止双人中景同框对谈；硬切，禁止叠化。',
    ].join('\n')
    groups.push({
      index: groups.length,
      start_sec: Math.round(bounds[g] * 100) / 100,
      end_sec: Math.round(bounds[g + 1] * 100) / 100,
      duration_sec: Math.round((bounds[g + 1] - bounds[g]) * 100) / 100,
      shots: items.map((item) => item.index),
      prompt,
    })
  }
  return {
    summary: `${String(summaryText || '').slice(0, 1500)}\n由拆片结果直接写成出片稿：先是角色和场景的出图提示词，再是分段。没有重新识别。`.slice(0, 4000),
    assets: { scene, characters },
    groups,
    prompts: groups.map((group) => ({ id: `G${group.index + 1}`, prompt: group.prompt, shots: group.shots })),
  }
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isDirect && process.argv[2] === '--pack') {
  const breakdown = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
  const pack = buildRemakePack(breakdown, '')
  fs.writeFileSync(process.argv[4], JSON.stringify(pack))
  console.log(`groups ${pack.groups.length} characters ${pack.assets.characters.length} scene ${pack.assets.scene.name}`)
} else if (isDirect) {
  loop().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
