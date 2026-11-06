/**
 * 第21集全部成片：旧镜头 + 新标准 21-1A～21-4A，命名 21-{id}.mp4
 */
import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'

const ROOT = '/opt/hongguoduanju/data'
const OUT = '/tmp/tailor-ep21-clips'
const ZIP = '/tmp/tailor-ep21-clips.zip'
const MANIFEST = path.join(OUT, 'manifest.txt')

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const rows = db.prepare(`
  SELECT v.id, v.local_path, v.status, v.duration, v.model,
         e.episode_number,
         substr(v.prompt, instr(v.prompt, '[分镜编号]：')+7, 8) code,
         CASE WHEN v.prompt LIKE '%禁止出现两个林辰%' THEN 'new' ELSE 'old' END AS batch
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL
    AND e.episode_number=21
    AND v.status='completed'
    AND COALESCE(v.local_path,'') != ''
  ORDER BY v.id
`).all()
db.close()

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })
try { fs.unlinkSync(ZIP) } catch {}

const lines = ['file\tid\tcode\tbatch\tduration\tmodel\tsize']
const missing = []
let copied = 0

function resolveLocal(p) {
  const rel = String(p || '').replace(/^\/+/, '')
  if (!rel) return ''
  const candidates = [
    path.join(ROOT, rel),
    path.join(ROOT, 'static', rel.replace(/^static\//, '')),
  ]
  return candidates.find((x) => x && fs.existsSync(x)) || ''
}

for (const r of rows) {
  const name = `21-${r.id}.mp4`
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
  lines.push(`${name}\t${r.id}\t${String(r.code || '').trim()}\t${r.batch}\t${r.duration}\t${r.model}\t${size}`)
  console.log('OK', name, r.batch, String(r.code || '').trim(), size)
}

fs.writeFileSync(MANIFEST, lines.join('\n') + '\n', 'utf8')
console.log(`copied=${copied} missing=${missing.length} rows=${rows.length}`)
if (missing.length) {
  console.log('MISSING', JSON.stringify(missing))
  process.exitCode = 1
}
