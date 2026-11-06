import Database from 'better-sqlite3'
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const rows = db.prepare(`
  SELECT id, type, amount, action, summary, created_at
  FROM credit_transactions
  WHERE resource_type = 'video_generation' AND resource_id = 6793
  ORDER BY id
`).all()
console.log(JSON.stringify(rows, null, 2))
db.close()
