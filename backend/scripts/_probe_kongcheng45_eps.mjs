import Database from 'better-sqlite3'
import path from 'path'
const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const db = new Database(path.join(APP, 'data/huobao_drama.db'), { readonly: true })
console.log(JSON.stringify(db.prepare(`
  SELECT id, episode_number, title FROM episodes
  WHERE drama_id=45 AND (deleted_at IS NULL OR deleted_at='')
  ORDER BY episode_number
`).all(), null, 2))
db.close()
