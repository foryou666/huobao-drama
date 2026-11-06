import Database from 'better-sqlite3'
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const users = db.prepare(`
  SELECT id, username, display_name, credits_balance
  FROM users WHERE display_name LIKE '%杨过%' OR username IN ('admin','yangguo')
`).all()
console.log('users', JSON.stringify(users, null, 2))
const vids = db.prepare(`
  SELECT id, user_id, status FROM video_generations WHERE id BETWEEN 8451 AND 8457 ORDER BY id
`).all()
console.log('ep4 vids', vids)
db.close()
