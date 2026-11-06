/**
 * 把第9集三维短剧立绘提交通道10人像认证，过审后视频才能走 asset://。
 * node deploy/run-cuojia-ep9-cert.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 44
const CHAR_IDS = { xfm: 912, lvmei: 907, sui: 916 }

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
const admin = db.prepare("SELECT id, username, display_name, role FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
const token = await signUserToken({
  id: admin.id, username: admin.username,
  displayName: admin.display_name || admin.username, role: 'admin',
})

async function req(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body != null ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text } }
  if (!res.ok || json?.success === false || (json.code && json.code >= 400)) {
    throw new Error(json.message || json.error || `${res.status} ${text.slice(0, 400)}`)
  }
  return json.data ?? json
}

function parseOutfits(raw) {
  if (!raw) return []
  try {
    const j = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (Array.isArray(j)) return j
    if (Array.isArray(j?.outfits)) return j.outfits
    if (Array.isArray(j?.groups)) return j.groups
    return []
  } catch {
    return []
  }
}

function find3dOutfit(charRow) {
  const outfits = parseOutfits(charRow.reference_images)
  const hit = outfits.find((o) => {
    const label = String(o.label || o.group_label || o.name || '')
    const id = String(o.outfit_id || o.id || '')
    return label.includes('三维短剧') || id.includes('三维短剧')
  })
  if (!hit) return { outfits, hit: null, candidate: null }
  const candidates = hit.candidates || []
  const cand = candidates.find((c) => String(c.url || '').includes('137b1acd')
    || String(c.url || '').includes('85ce8121')
    || String(c.url || '').includes('5faba679'))
    || candidates[candidates.length - 1]
    || null
  return { outfits, hit, candidate: cand }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const result = { items: {} }

for (const [key, id] of Object.entries(CHAR_IDS)) {
  const row = db.prepare('SELECT id,name,reference_images,spark_hub_asset_id,spark_hub_asset_status FROM characters WHERE id=?').get(id)
  const found = find3dOutfit(row)
  console.log(key, row.name, 'outfits', found.outfits.map((o) => ({
    id: o.outfit_id || o.id,
    label: o.label,
    spark: o.spark_hub_asset_status,
    url: (o.url || '').slice(-40),
    cands: (o.candidates || []).length,
  })))
  if (!found.hit) throw new Error(key + ' missing 三维短剧 outfit')
  const outfitId = found.hit.outfit_id || found.hit.id
  const candidateId = found.candidate?.id || null
  console.log('  certify', outfitId, 'candidate', candidateId, found.candidate?.url || found.hit.url)
  const synced = await req(`/portraits/characters/${id}/sync-asset`, {
    method: 'POST',
    body: { provider: 'spark_hub', outfit_id: outfitId, candidate_id: candidateId, force: true },
  })
  console.log('  synced', JSON.stringify({
    status: synced.spark_hub_asset_status || synced.status,
    asset_id: synced.spark_hub_asset_id || synced.asset_id,
    asset_uri: synced.asset_uri,
    skipped: synced.skipped,
  }))
  let status = String(synced.spark_hub_asset_status || synced.status || '')
  let assetId = synced.spark_hub_asset_id || synced.asset_id
  for (let i = 0; i < 40 && !['active', 'failed'].includes(status.toLowerCase()); i++) {
    await sleep(5000)
    const st = await req(`/portraits/characters/${id}/asset-status?provider=spark_hub&outfit_id=${encodeURIComponent(outfitId)}${candidateId ? '&candidate_id=' + encodeURIComponent(candidateId) : ''}`)
    status = String(st.spark_hub_asset_status || st.status || '')
    assetId = st.spark_hub_asset_id || st.asset_id || assetId
    console.log('  poll', key, status, assetId, st.failed_reason || '')
    if (['active', 'failed'].includes(status.toLowerCase())) break
  }
  if (status.toLowerCase() !== 'active') throw new Error(key + ' spark cert failed: ' + status)
  result.items[key] = { id, outfitId, candidateId, assetId, status }
}

fs.writeFileSync(path.join(APP, 'data/tmp/cuojia-ep9-cert.json'), JSON.stringify({ ok: true, ...result }, null, 2))
console.log('DONE cert', JSON.stringify(result.items))
