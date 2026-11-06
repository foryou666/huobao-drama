/**
 * 小云雀 API 最小化冒烟测试（在服务器上运行，读取 DB 中的 Access Key）
 * 用法: node deploy/xyq-smoke-test.mjs [--duration 4] [--model 2.5|2.0-fast]
 */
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
const durationSec = Number(process.argv.find((_, i, a) => a[i - 1] === '--duration') || 4)
const modelFlag = process.argv.find((_, i, a) => a[i - 1] === '--model') || '2.5'
const siteModel = modelFlag === '2.0-fast'
  ? XYQ_VIDEO_MODELS.FAST_VIP
  : XYQ_VIDEO_MODELS.SEEDANCE_2_5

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
    updatedAt: session.updatedAt,
  }
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

async function main() {
  const session = loadActiveSession()
  console.log('=== 小云雀 API 冒烟测试 ===')
  console.log('session:', session.label, session.id.slice(0, 8) + '...')
  console.log('model:', siteModel, 'duration:', durationSec, 's')

  const valid = await validateXyqSession(session)
  console.log('access_key valid:', valid)
  if (!valid) throw new Error('Access Key 无效')

  const prompt = '一只橘猫在 sunny 窗台上打盹，镜头缓慢推近，电影感，无字幕。'
  const videoPartToolParam = buildXyqVideoPartToolParam({
    model: siteModel,
    prompt,
    duration: durationSec,
    aspectRatio: '9:16',
    resolution: '480p',
    images: [],
    videos: [],
    audios: [],
  })
  // 强制测试 4s（绕过本站 normalize 最小 5s 限制，直打上游）
  videoPartToolParam.duration_sec = durationSec

  console.log('\n--- submit_run payload (video_part_tool_param) ---')
  console.log(JSON.stringify({
    agent_name: XYQ_VIDEO_PART_AGENT,
    message: buildXyqSubmitMessage({ prompt, model: siteModel, duration: durationSec }),
    video_part_tool_param: videoPartToolParam,
  }, null, 2))

  const t0 = Date.now()
  const result = await submitXyqRun(session, {
    message: buildXyqSubmitMessage({ prompt, model: siteModel, duration: durationSec }),
    agentName: XYQ_VIDEO_PART_AGENT,
    videoPartToolParam,
  })
  console.log('\n--- submit 成功 ---')
  console.log('thread_id:', result.threadId)
  console.log('run_id:', result.runId)
  console.log('elapsed_ms:', Date.now() - t0)

  const decoded = decodeXyqTaskId(encodeXyqTaskId(result.threadId, result.runId))
  if (!decoded) throw new Error('taskId decode failed')

  console.log('\n--- 轮询 get_thread ---')
  for (let i = 1; i <= 60; i++) {
    await sleep(i === 1 ? 3000 : 8000)
    try {
      const poll = await pollXyqRunOnce(session, decoded.threadId, decoded.runId)
      console.log(`attempt ${i}: status=${poll.status}${poll.error ? ` error=${poll.error}` : ''}${poll.videoUrl ? ` url=${poll.videoUrl.slice(0, 80)}...` : ''}`)
      if (poll.status === 'completed' && poll.videoUrl) {
        console.log('\n=== 测试成功 ===')
        console.log('video_url:', poll.videoUrl)
        return
      }
      if (poll.status === 'failed' || poll.status === 'canceled' || poll.status === 'requires_action') {
        console.log('\n=== 测试失败（上游明确失败）===')
        process.exitCode = 1
        return
      }
    } catch (err) {
      console.log(`attempt ${i}: THROW ${err.message}`)
      if (/服务器繁忙|创作失败|积分不足|invalid|参数|duration/i.test(String(err.message))) {
        console.log('\n=== 测试失败（API 异常/上游拒绝）===')
        process.exitCode = 1
        return
      }
    }
  }
  console.log('\n=== 测试超时（60 次轮询未完成）===')
  process.exitCode = 1
}

main().catch((err) => {
  console.error('FATAL:', err.message || err)
  process.exit(1)
})
