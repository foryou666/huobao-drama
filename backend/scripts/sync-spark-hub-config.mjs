/**
 * Upsert ??10 (spark_hub) video config into DB.
 * Usage: SHANGHAIOPC_AK=ak_xxx node backend/scripts/sync-spark-hub-config.mjs
 */
import Database from 'better-sqlite3'

const DB_PATH = process.env.DB_PATH || new URL('../../data/huobao_drama.db', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const API_KEY = process.env.SHANGHAIOPC_AK || process.env.shanghaiopc_ak || process.env.SPARK_HUB_API_KEY || ''
const BASE_URL = 'https://operation.spark-hub.cn/task-api'
const MODELS = [
  'doubao_seedance_2_fast',
  'doubao_seedance_2_mini',
  'doubao_seedance_2',
  'doubao_seedance_2_5',
]
const now = new Date().toISOString()

if (!API_KEY) {
  console.error('Missing SHANGHAIOPC_AK')
  process.exit(1)
}

const db = new Database(DB_PATH)
const existing = db.prepare(`
  SELECT id, name, api_key, is_active FROM ai_service_configs
  WHERE provider = 'spark_hub' AND service_type = 'video'
  ORDER BY id DESC LIMIT 1
`).get()

if (existing) {
  db.prepare(`
    UPDATE ai_service_configs
    SET name = ?, base_url = ?, api_key = ?, model = ?, is_active = 1,
        priority = ?, updated_at = ?
    WHERE id = ?
  `).run(
    '??10 ? ???? Seedance',
    BASE_URL,
    API_KEY,
    JSON.stringify(MODELS),
    85,
    now,
    existing.id,
  )
  console.log('updated config id=', existing.id)
} else {
  const info = db.prepare(`
    INSERT INTO ai_service_configs (
      name, service_type, provider, base_url, api_key, model,
      priority, is_active, created_at, updated_at
    ) VALUES (?, 'video', 'spark_hub', ?, ?, ?, ?, 1, ?, ?)
  `).run(
    '??10 ? ???? Seedance',
    BASE_URL,
    API_KEY,
    JSON.stringify(MODELS),
    85,
    now,
    now,
  )
  console.log('inserted config id=', info.lastInsertRowid)
}

for (const row of [
  { action: 'video.generate.spark_hub.seedance2_5', cost: 430, label: 'S 2.5???10?' },
  { action: 'video.generate.spark_hub.seedance2', cost: 280, label: 'S 2.0???10?' },
  { action: 'video.generate.spark_hub.seedance2_fast', cost: 230, label: 'S 2.0 Fast???10?' },
  { action: 'video.generate.spark_hub.seedance2_mini', cost: 140, label: 'S 2.0 Mini???10?' },
]) {
  const found = db.prepare(`SELECT action FROM credit_pricing WHERE action = ?`).get(row.action)
  if (found) {
    db.prepare(`UPDATE credit_pricing SET cost = ?, label = ?, updated_at = ? WHERE action = ?`)
      .run(row.cost, row.label, now, row.action)
    console.log('pricing updated', row.action, row.cost)
  } else {
    db.prepare(`
      INSERT INTO credit_pricing (action, label, description, cost, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(row.action, row.label, row.label, row.cost, now)
    console.log('pricing inserted', row.action, row.cost)
  }
}

db.close()
console.log('done')
