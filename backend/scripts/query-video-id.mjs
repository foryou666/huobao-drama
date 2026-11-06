import Database from 'better-sqlite3'
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const id = Number(process.argv[2] || 6806)
const r = db.prepare('SELECT id, status, error_msg, task_id, updated_at FROM video_generations WHERE id = ?').get(id)
console.log(JSON.stringify(r, null, 2))
db.close()
