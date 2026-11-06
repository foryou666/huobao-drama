/**
 * 列出线上 drama45 角色/道具/场景名
 */
import Database from 'better-sqlite3'
import path from 'path'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const db = new Database(path.join(APP, 'data/huobao_drama.db'), { readonly: true })
const chars = db.prepare(`SELECT id,name FROM characters WHERE drama_id=45 AND (deleted_at IS NULL OR deleted_at='') ORDER BY id`).all()
const props = db.prepare(`SELECT id,name FROM props WHERE drama_id=45 AND (deleted_at IS NULL OR deleted_at='') ORDER BY id`).all()
const scenes = db.prepare(`SELECT id,location,time FROM scenes WHERE drama_id=45 AND (deleted_at IS NULL OR deleted_at='') ORDER BY id`).all()
console.log('CHARS', chars.map((c) => c.name).join(' | '))
console.log('PROPS', props.map((p) => p.name).join(' | '))
console.log('SCENES', scenes.map((s) => `${s.location}·${s.time}`).join(' | '))
db.close()
