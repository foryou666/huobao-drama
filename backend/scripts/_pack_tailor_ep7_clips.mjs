/**
 * 第7集全部成片，命名 7-{id}.mp4
 */
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import Database from 'better-sqlite3'

const ROOT = '/opt/hongguoduanju/data'
const OUT = '/tmp/tailor-ep7-clips'
const ZIP = '/tmp/tailor-ep7-clips.zip'
const MANIFEST = path.join(OUT, 'manifest.txt')

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const rows = db.prepare(`
  SELECT v.id, v.user_id, v.local_path, v.status, v.duration, v.model, v.prompt,
         e.episode_number
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL
    AND e.episode_number=7
    AND v.status='completed'
    AND COALESCE(v.local_path,'') != ''
  ORDER BY v.id
`).all()
db.close()

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })
try { fs.unlinkSync(ZIP) } catch {}

const lines = ['file\tid\tuser\tcode\tduration\tmodel\tsize']
const missing = []
let copied = 0

function codeOf(prompt) {
  const m = String(prompt || '').match(/\[分镜编号\]：([0-9]+-[0-9]+[A-Z]?)/)
  return m ? m[1] : ''
}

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
  const name = `7-${r.id}.mp4`
  const dest = path.join(OUT, name)
  const src = resolveLocal(r.local_path)
  const code = codeOf(r.prompt)
  if (!src) {
    missing.push({ name, id: r.id, local_path: r.local_path })
    console.log('MISS', name, r.local_path || '-')
    continue
  }
  fs.copyFileSync(src, dest)
  const size = fs.statSync(dest).size
  copied += 1
  lines.push(`${name}\t${r.id}\t${r.user_id}\t${code}\t${r.duration}\t${r.model}\t${size}`)
  console.log('OK', name, code, 'user', r.user_id, size)
}

fs.writeFileSync(MANIFEST, lines.join('\n') + '\n', 'utf8')
console.log(`copied=${copied} missing=${missing.length} rows=${rows.length}`)
if (missing.length) console.log('MISSING', JSON.stringify(missing))

const zip = spawnSync('python3', ['-c', `
import zipfile, os
out=${JSON.stringify(OUT)}
zip_path=${JSON.stringify(ZIP)}
base=os.path.basename(out)
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as z:
    for name in sorted(os.listdir(out)):
        z.write(os.path.join(out, name), os.path.join(base, name))
print('zipped', zip_path)
`], { stdio: 'inherit' })
if (zip.status !== 0) {
  const tarPath = ZIP.replace(/\.zip$/, '.tgz')
  const tar = spawnSync('tar', ['-czf', tarPath, path.basename(OUT)], { cwd: '/tmp', stdio: 'inherit' })
  if (tar.status !== 0) throw new Error('zip/tar failed')
  console.log('ARCHIVE', tarPath, fs.statSync(tarPath).size)
} else {
  console.log('ARCHIVE', ZIP, fs.statSync(ZIP).size)
}
