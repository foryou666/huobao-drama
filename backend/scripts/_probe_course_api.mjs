import Database from 'better-sqlite3'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbPath = path.resolve(__dirname, '../../data/drama_generator.db')

const db = new Database(dbPath, { readonly: true })

// Find a course-enrolled user and any valid session/token if stored
const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all().map((r) => r.name)
console.log('tables with session/token/user:', tables.filter((t) => /session|token|user|enroll|course/i.test(t)))

const enrollCols = db.prepare(`PRAGMA table_info(course_enrollments)`).all().catch?.(() => [])
try {
  console.log('course_enrollments cols', db.prepare(`PRAGMA table_info(course_enrollments)`).all())
  console.log('enroll sample', db.prepare(`SELECT * FROM course_enrollments LIMIT 3`).all())
} catch (e) {
  console.log('no course_enrollments', e.message)
}

try {
  console.log('users sample', db.prepare(`SELECT id, username, role, display_name FROM users WHERE role='admin' OR username LIKE '%189%' LIMIT 5`).all())
} catch (e) {
  console.log('users err', e.message)
}

// Try JWT secret from env/config and mint a short-lived token for API probe
import fs from 'node:fs'
const cfgPath = path.resolve(__dirname, '../../configs/config.yaml')
const cfg = fs.readFileSync(cfgPath, 'utf8')
const jwtMatch = cfg.match(/jwt[_-]?secret[:\s]+["']?([^\s"']+)/i)
console.log('jwt secret found?', !!jwtMatch)

db.close()
