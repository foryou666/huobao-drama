/**
 * 把神级裁缝本批成片复制为「集数-任务id.mp4」并打 zip。
 * 覆盖第4集样片 + 剩余集（id 8451–8507）。
 */
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import Database from 'better-sqlite3'

const ROOT = '/opt/hongguoduanju/data'
const OUT = '/tmp/tailor-named-clips'
const ZIP = '/tmp/tailor-named-clips.zip'
const MANIFEST = path.join(OUT, 'manifest.txt')

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const rows = db.prepare(`
  SELECT v.id, v.local_path, v.minio_url, v.video_url, v.status, e.episode_number,
         substr(v.prompt, instr(v.prompt, '[分镜编号]：')+7, 8) code
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL
    AND v.id BETWEEN 8451 AND 8507
    AND v.status='completed'
  ORDER BY e.episode_number, v.id
`).all()
db.close()

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })
try { fs.unlinkSync(ZIP) } catch {}

const lines = ['episode-id.mp4\tepisode\tid\tcode\tsource\tsize']
const missing = []
let copied = 0

function resolveLocal(p) {
  const rel = String(p || '').replace(/^\/+/, '')
  if (!rel) return ''
  const candidates = [
    path.join(ROOT, rel),
    path.join(ROOT, 'static', rel.replace(/^static\//, '')),
    rel.startsWith('/') ? rel : '',
  ]
  return candidates.find((x) => x && fs.existsSync(x)) || ''
}

for (const r of rows) {
  const name = `${r.episode_number}-${r.id}.mp4`
  const dest = path.join(OUT, name)
  const src = resolveLocal(r.local_path)
  if (!src) {
    missing.push({ name, id: r.id, local_path: r.local_path })
    console.log('MISS', name, r.local_path || '-')
    continue
  }
  fs.copyFileSync(src, dest)
  const size = fs.statSync(dest).size
  copied += 1
  lines.push(`${name}\t${r.episode_number}\t${r.id}\t${String(r.code || '').trim()}\t${src}\t${size}`)
  console.log('OK', name, size)
}

fs.writeFileSync(MANIFEST, lines.join('\n') + '\n', 'utf8')
console.log(`copied=${copied} missing=${missing.length} rows=${rows.length}`)
if (missing.length) {
  console.log('MISSING', JSON.stringify(missing))
  process.exitCode = 1
}

const zip = spawnSync('zip', ['-r', '-9', ZIP, path.basename(OUT)], { cwd: '/tmp', stdio: 'inherit' })
if (zip.status !== 0) {
  const tar = spawnSync('tar', ['-czf', ZIP.replace(/\.zip$/, '.tgz'), path.basename(OUT)], { cwd: '/tmp', stdio: 'inherit' })
  if (tar.status !== 0) throw new Error('zip/tar failed')
  console.log('ARCHIVE', ZIP.replace(/\.zip$/, '.tgz'), fs.statSync(ZIP.replace(/\.zip$/, '.tgz')).size)
} else {
  console.log('ARCHIVE', ZIP, fs.statSync(ZIP).size)
}
