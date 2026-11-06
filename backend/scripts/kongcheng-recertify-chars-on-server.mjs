/**
 * 《请别叫醒我》全部角色立绘换图后，强制重提通道10人像认证
 * 线上：npx tsx scripts/kongcheng-recertify-chars-on-server.mjs
 * 仅部分：KONGCHENG_CHAR_ONLY=苏然,周晓
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const API = process.env.KONGCHENG_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 45
const ONLY = new Set(
  String(process.env.KONGCHENG_CHAR_ONLY || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean),
)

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

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')
const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})
console.log('admin', JSON.stringify({ id: admin.id, username: admin.username, credits: admin.credits_balance }))

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function req(pathname, { method = 'GET', body, token: t } = {}) {
  const resp = await fetch(`${API}${pathname}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(t ? { Authorization: `Bearer ${t}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await resp.text()
  let json
  try { json = text ? JSON.parse(text) : {} } catch { json = { raw: text } }
  if (!resp.ok) {
    throw new Error(`${method} ${pathname} HTTP ${resp.status}: ${json?.error || json?.message || text.slice(0, 300)}`)
  }
  return json?.data ?? json
}

const rows = db.prepare(`
  SELECT id, name, image_url, local_path, spark_hub_asset_status, spark_hub_asset_id
  FROM characters
  WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='')
  ORDER BY
    CASE name WHEN '苏然' THEN 0 WHEN '周晓' THEN 1 ELSE 2 END,
    id
`).all(DRAMA_ID)

const chars = rows.filter((r) => {
  if (ONLY.size && !ONLY.has(r.name)) return false
  const img = String(r.image_url || r.local_path || '').trim()
  return !!img
})

console.log('recertify', chars.length, 'chars:', chars.map((c) => c.name).join(', '))

const results = []
for (const c of chars) {
  const img = String(c.image_url || c.local_path || '')
  console.log('--- certify', c.name, 'id', c.id, 'img', img, 'prev', c.spark_hub_asset_status, c.spark_hub_asset_id)
  try {
    const result = await req(`/portraits/characters/${c.id}/sync-asset`, {
      method: 'POST',
      token,
      body: { provider: 'spark_hub', force: true },
    })
    let status = String(result.spark_hub_asset_status || result.status || '').toLowerCase()
    let assetId = result.spark_hub_asset_id || result.asset_id || null
    console.log('certify_result', c.name, status, assetId, 'skipped', result.skipped)
    for (let i = 0; i < 60 && (status === 'processing' || status === 'pending'); i++) {
      await sleep(4000)
      const st = await req(`/portraits/characters/${c.id}/asset-status?provider=spark_hub`, { token })
      status = String(st.spark_hub_asset_status || st.status || '').toLowerCase()
      assetId = st.spark_hub_asset_id || st.asset_id || assetId
      console.log('certify_poll', c.name, status, assetId)
      if (status === 'active' || status === 'failed') break
    }
    results.push({ name: c.name, id: c.id, status, assetId })
    if (status !== 'active') console.error('FAIL', c.name, status)
    else console.log('OK', c.name, assetId)
  } catch (err) {
    console.error('ERROR', c.name, String(err?.message || err))
    results.push({ name: c.name, id: c.id, status: 'error', error: String(err?.message || err) })
  }
}

const ok = results.filter((r) => r.status === 'active').length
const bad = results.filter((r) => r.status !== 'active')
console.log(JSON.stringify({ ok, total: results.length, bad, results }, null, 2))
if (bad.length) process.exitCode = 1
db.close()
