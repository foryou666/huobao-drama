/**
 * 管理员复刻指定任务参数重新生成（走正式 xyq 提交流程 + 新提示词约束）
 * 用法: npx tsx scripts/xyq-regen-from-task.mjs --source-id 6793 [--user-id 1]
 */
import Database from 'better-sqlite3'
import { processXyqWebVideoGeneration } from '../src/services/xyq-web-video.js'
import { prepareXyqVideoPrompt } from '../src/utils/xyq-video-prompt.js'
import { parseVideoContentRefs } from '../src/utils/seedance-content.js'

const dbPath = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const sourceId = Number(process.argv.find((_, i, a) => a[i - 1] === '--source-id') || 6793)
const userIdArg = process.argv.find((_, i, a) => a[i - 1] === '--user-id')
const targetUserId = userIdArg ? Number(userIdArg) : null

const db = new Database(dbPath)
const src = db.prepare(`
  SELECT prompt, model, reference_payload, reference_mode, aspect_ratio, resolution,
         duration, style, drama_id
  FROM video_generations WHERE id = ?
`).get(sourceId)
if (!src) throw new Error(`源任务 #${sourceId} 不存在`)

let userId = targetUserId
if (!userId) {
  const admin = db.prepare(`SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`).get()
  if (!admin) throw new Error('未找到管理员')
  userId = admin.id
}

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
const note = '【管理员复测】沉浸式短片 API 重生成（含台词/镜头数约束）'

const result = db.prepare(`
  INSERT INTO video_generations (
    provider, prompt, model, reference_mode, reference_payload,
    duration, resolution, aspect_ratio, style, drama_id,
    status, user_id, created_at, updated_at
  ) VALUES (
    'xyq_web', ?, ?, ?, ?,
    ?, ?, ?, ?, ?,
    'pending', ?, ?, ?
  )
`).run(
  `${note}\n${String(src.prompt || '').trim()}`,
  src.model || 'xyq-video-seedance-2.0-fast',
  src.reference_mode,
  src.reference_payload,
  src.duration || 15,
  src.resolution || '480p',
  src.aspect_ratio || '9:16',
  src.style,
  src.drama_id ?? null,
  userId,
  now,
  now,
)

const id = Number(result.lastInsertRowid)
const refs = parseVideoContentRefs(src.reference_payload)
const preparedLen = prepareXyqVideoPrompt(String(src.prompt || '').trim(), src.duration || 15, refs).length
db.close()

console.log(JSON.stringify({
  new_id: id,
  user_id: userId,
  source_id: sourceId,
  model: src.model,
  duration: src.duration,
  upstream_prompt_len: preparedLen,
  status: 'pending → submitting…',
}, null, 2))

await processXyqWebVideoGeneration(id)
console.log(`已提交上游，请在 S通道5 查看任务 #${id}（生成中）`)
