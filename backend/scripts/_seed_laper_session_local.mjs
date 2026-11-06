import fs from 'node:fs'
import sqlite3 from 'better-sqlite3'
import path from 'node:path'

const root = path.resolve('c:/Users/zzyun/Projects/huobao-drama')
const dbPath = path.join(root, 'data/drama_generator.db')
const token = JSON.parse(fs.readFileSync(`${process.env.TEMP}/laper-auth-token.json`, 'utf8'))

const db = sqlite3(dbPath)
db.exec(`CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT)`)
const session = {
  accessToken: token.access_token,
  refreshToken: token.refresh_token,
  expiresAt: token.expires_at,
  tokenType: token.token_type || 'bearer',
  userId: token.user?.id || null,
  email: token.user?.email || null,
  nickname: null,
  updatedAt: new Date().toISOString(),
}
db.prepare(`INSERT INTO app_meta(key,value) VALUES(?,?)
  ON CONFLICT(key) DO UPDATE SET value=excluded.value`).run('laper_web_session', JSON.stringify(session))
console.log('seeded local laper session', session.email)
db.close()
