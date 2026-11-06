/**
 * 通道5 生成登录页广告开场（5s / 16:9 / 1080p / Seedance 2.5）
 * 在服务器 backend 目录运行：
 *   node --import tsx scripts/_login_hero_xyq.mjs
 */
import { writeFileSync } from 'fs'
import Database from 'better-sqlite3'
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
  encodeXyqTaskId,
  decodeXyqTaskId,
} from '../src/services/xyq-web-client.js'

const dbPath = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const durationSec = 5
const siteModel = XYQ_VIDEO_MODELS.SEEDANCE_2_5
const outJson = process.env.LOGIN_HERO_JSON || '/tmp/login-hero-xyq.json'

const prompt = [
  '横屏16:9，电影级品牌广告开场，一条连续镜头不要剪辑，时长5秒。',
  '无对白、无字幕、无文字、无水印、无logo、无人物面孔。',
  '摄影机从云海之下超低空向前疾驰，掠过金色晨雾中的层峦山脊，随即陡然拉升冲破翻涌云层直刺太阳。',
  '体积光炸开，尘金粒子飞掠镜头，变形宽银幕光晕，IMAX史诗质感，真实物理渲染，24fps。',
  '结尾暖金逆光吞没画面后轻微稳定，适合循环。禁止室内、禁止卡通、禁止说话。',
].join('')

function loadSessions() {
  const db = new Database(dbPath, { readonly: true })
  const row = db.prepare(`SELECT value FROM app_meta WHERE key = 'xyq_web_session'`).get()
  db.close()
  if (!row?.value) throw new Error('DB 中无 xyq_web_session')
  const store = JSON.parse(row.value)
  const sessions = (store.sessions || []).map((session) => ({
    id: session.id,
    label: session.label || session.id,
    accessKey: String(session.accessKey || session.access_key || '').trim(),
  })).filter((s) => s.accessKey)
  if (!sessions.length) throw new Error('无可用 Access Key')
  const activeId = store.activeId
  sessions.sort((a, b) => Number(a.id === activeId) - Number(b.id === activeId))
  return sessions
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function submitWithSession(session) {
  const valid = await validateXyqSession(session)
  if (!valid) throw new Error('Access Key 无效')
  const videoPartToolParam = buildXyqVideoPartToolParam({
    model: siteModel,
    prompt,
    duration: durationSec,
    aspectRatio: '16:9',
    resolution: '1080p',
    images: [],
    videos: [],
    audios: [],
  })
  return submitXyqRun(session, {
    message: buildXyqSubmitMessage({ prompt, model: siteModel, duration: durationSec }),
    agentName: XYQ_VIDEO_PART_AGENT,
    videoPartToolParam,
  })
}

async function main() {
  const sessions = loadSessions()
  console.log('channel5 keys:', sessions.map((s) => s.label).join(', '))

  let session = null
  let result = null
  const errors = []
  for (const candidate of sessions) {
    try {
      console.log('try', candidate.label)
      result = await submitWithSession(candidate)
      session = candidate
      break
    } catch (err) {
      const msg = String(err.message || err)
      console.log('skip', candidate.label, msg.slice(0, 80))
      errors.push(`${candidate.label}: ${msg.slice(0, 80)}`)
      if (!/积分不足|余额不足|quota|credit/i.test(msg)) {
        // 非积分问题也继续试下一把，避免单号过期卡住
      }
    }
  }
  if (!session || !result) {
    throw new Error(`通道5无可用积分：${errors.join(' | ')}`)
  }

  console.log('using', session.label, 'thread', result.threadId)
  const decoded = decodeXyqTaskId(encodeXyqTaskId(result.threadId, result.runId))
  if (!decoded) throw new Error('taskId decode failed')

  for (let i = 1; i <= 50; i++) {
    await sleep(i === 1 ? 4000 : 6000)
    const poll = await pollXyqRunOnce(session, decoded.threadId, decoded.runId)
    console.log(`poll ${i}: ${poll.status}${poll.videoUrl ? ' has-url' : ''}${poll.error ? ` ${poll.error}` : ''}`)
    if (poll.status === 'completed' && poll.videoUrl) {
      writeFileSync(outJson, JSON.stringify({
        videoUrl: poll.videoUrl,
        threadId: result.threadId,
        runId: result.runId,
      }, null, 2))
      console.log('VIDEO_URL', poll.videoUrl)
      return
    }
    if (poll.status === 'failed' || poll.status === 'canceled' || poll.status === 'requires_action') {
      throw new Error(poll.error || poll.status)
    }
  }
  throw new Error('通道5生成超时')
}

main().catch((err) => {
  console.error(err.message || err)
  process.exit(1)
})
