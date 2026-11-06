/**
 * 补下载 9009：即梦已完成但 local_path 空（下载被重启打断，临时链过期）。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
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

const ID = 9009
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const before = db.prepare('SELECT id,status,local_path,substr(video_url,1,80) vu FROM video_generations WHERE id=?').get(ID)
console.log('before', before)

const { refreshVideoFromProvider } = await import(pathToFileURL(path.join(APP, 'backend/src/services/video-generation.ts')).href)
const row = await refreshVideoFromProvider(ID)
console.log('after', {
  id: row?.id,
  status: row?.status,
  local_path: row?.localPath,
  video_url: String(row?.videoUrl || '').slice(0, 80),
  error: row?.errorMsg,
})

const lp = String(row?.localPath || '').replace(/^\/+/, '')
if (lp.startsWith('static/')) {
  const abs = path.join(APP, 'data', lp)
  console.log('file', fs.existsSync(abs) ? fs.statSync(abs).size : 'MISSING', abs)
} else {
  throw new Error('9009 still has no local_path')
}
