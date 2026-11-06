/**
 * 探测 drama45 已完成成片与本地路径，供抽音色
 */
import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const DATA = path.join(APP, 'data')
const db = new Database(path.join(DATA, 'huobao_drama.db'), { readonly: true })

const rows = db.prepare(`
  SELECT id, status, duration, local_path, video_url,
         substr(prompt, instr(prompt, '[分镜编号]'), 60) AS ph
  FROM video_generations
  WHERE drama_id=45 AND status='completed'
    AND (deleted_at IS NULL OR deleted_at='')
    AND prompt LIKE '%座位锁v3%'
  ORDER BY id
`).all()

for (const r of rows) {
  const raw = String(r.local_path || '').replace(/^\/+/, '')
  const abs = raw ? (raw.startsWith('static/') ? path.join(DATA, raw) : path.join(DATA, 'static', raw)) : ''
  const exists = abs && fs.existsSync(abs)
  console.log(JSON.stringify({
    id: r.id, dur: r.duration, ph: r.ph, local: r.local_path,
    exists, size: exists ? fs.statSync(abs).size : 0,
  }, null, 0))
}

const voices = db.prepare(`
  SELECT id, name, url, local_path, duration FROM assets
  WHERE drama_id=45 AND type='voice' AND (deleted_at IS NULL OR deleted_at='')
`).all()
console.log('existing_voices', voices)

const chars = db.prepare(`
  SELECT id, name, voice_sample_url FROM characters
  WHERE drama_id=45 AND (deleted_at IS NULL OR deleted_at='')
    AND name IN ('苏然','周晓','王翠兰','乘务同事')
`).all()
console.log('chars', chars)
db.close()
