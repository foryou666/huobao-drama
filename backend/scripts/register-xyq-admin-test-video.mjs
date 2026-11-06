/**
 * 将沉浸式短片 API 重载荷测试成功视频登记到管理员名下
 * 用法: npx tsx scripts/register-xyq-admin-test-video.mjs
 */
import Database from 'better-sqlite3'

const dbPath = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const VIDEO_URL = process.env.VIDEO_URL || 'https://v11-xyq-video.jianying.com/57e2f0e21aff5874bdafd36d59eb814d/6b7c6ccc/video/n/everphoto-jianying-assets/f930d4210a67450ab93daf7bf21b8f75/?a=795647&ch=0&cr=0&dr=0&cd=0%7C0%7C0%7C0&br=2011&bt=2011&cs=0&ds=6&ft=TLtriUeR_yygZmo0P6E86gkVQ9w6x&mime_type=video_mp4&qs=13&rc=M284bztvOmhrZDczNDlmM0BpM284bztvOmhrZDczNDlmM0ByMmBhYWFmcTRhLS1kNC9zYSNyMmBhYWFmcTRhLS1kNC9zcw%3D%3D&btag=80000e00010000&dy_q=1787764413&l=202608270109425128587C1B89F3ABD254&download=true'
const TASK_ID = process.env.TASK_ID || 'skill_92c7c87b-b940-4030-83c7-c5b8e46ac667|skill_8adb8b16-b97a-4217-bb22-0283bfb28c5d'
const SOURCE_TASK_ID = Number(process.env.SOURCE_TASK_ID || 6793)

const db = new Database(dbPath)
const admin = db.prepare(`SELECT id, username, display_name FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`).get()
if (!admin) throw new Error('未找到管理员账号')

const src = db.prepare(`
  SELECT prompt, reference_payload, reference_mode, aspect_ratio, resolution, style
  FROM video_generations WHERE id = ?
`).get(SOURCE_TASK_ID)
if (!src) throw new Error(`源任务 #${SOURCE_TASK_ID} 不存在`)

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
const note = '【管理员】沉浸式短片 API 重载荷测试成片（9图+3音 Fast2.0 15s）；问题：成片无台词，已记录用于对比修复。'

const result = db.prepare(`
  INSERT INTO video_generations (
    provider, prompt, model, reference_mode, reference_payload,
    duration, resolution, aspect_ratio, style,
    video_url, status, task_id, user_id,
    created_at, updated_at, completed_at
  ) VALUES (
    'xyq_web', ?, 'xyq-video-seedance-2.0-fast', ?, ?,
    15, ?, ?, ?,
    ?, 'completed', ?, ?,
    ?, ?, ?
  )
`).run(
  `${note}\n${String(src.prompt || '').trim()}`,
  src.reference_mode,
  src.reference_payload,
  src.resolution || '480p',
  src.aspect_ratio || '9:16',
  src.style,
  VIDEO_URL,
  TASK_ID,
  admin.id,
  now,
  now,
  now,
)

console.log(JSON.stringify({
  id: result.lastInsertRowid,
  user_id: admin.id,
  username: admin.username,
  display_name: admin.display_name,
  video_url: VIDEO_URL.slice(0, 80) + '...',
  task_id: TASK_ID,
}, null, 2))

db.close()
