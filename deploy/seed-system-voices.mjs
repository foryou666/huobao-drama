/**
 * 将线上已有优质音色复制为全局系统音色（source_type=system, drama_id=NULL）
 * 幂等：同名系统音色已存在则跳过；并把已有全局音色标为 system。
 *
 *   node deploy/seed-system-voices.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const deployDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '.')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir, stdio: 'inherit', env: process.env, shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
  })
}

await run([
  'exec',
  `python3 - <<'PY'
import os, sqlite3, shutil, uuid
from datetime import datetime, timezone

ROOT = '/opt/hongguoduanju/data'
DB = os.path.join(ROOT, 'huobao_drama.db')
now = datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')

# 从现有项目音色复制为系统内置（不改原资产）
SEEDS = [
  {'from_id': 3710,  'name': '系统旁白', 'description': '系统内置 · 通用旁白'},
  {'from_id': 3610,  'name': '系统解说', 'description': '系统内置 · 解说男声'},
  {'from_id': 14427, 'name': '沉稳男声', 'description': '系统内置 · 沉稳男声'},
  {'from_id': 14426, 'name': '温柔女声', 'description': '系统内置 · 温柔女声'},
  {'from_id': 13333, 'name': '清亮女声', 'description': '系统内置 · 清亮女声'},
  {'from_id': 13270, 'name': '青年男声', 'description': '系统内置 · 青年男声'},
  {'from_id': 13941, 'name': '成熟女声', 'description': '系统内置 · 成熟女声'},
  {'from_id': 14032, 'name': '磁性男声', 'description': '系统内置 · 磁性男声'},
]

c = sqlite3.connect(DB)
c.row_factory = sqlite3.Row

# 1) 已有全局音色标为 system，便于新用户直接选
promoted = c.execute("""
UPDATE assets
SET source_type='system',
    description=COALESCE(NULLIF(description,''), '平台共享音色'),
    updated_at=?
WHERE type='voice' AND deleted_at IS NULL AND drama_id IS NULL
  AND (source_type IS NULL OR source_type != 'system')
""", (now,)).rowcount
print(f'promoted_existing_global={promoted}')

def abs_path(rel):
    rel = (rel or '').lstrip('/')
    if not rel: return None
    if not rel.startswith('static/'):
        rel = 'static/' + rel
    return os.path.join(ROOT, rel)

created = 0
skipped = 0
for seed in SEEDS:
    exist = c.execute("""
      SELECT id FROM assets
      WHERE type='voice' AND deleted_at IS NULL AND drama_id IS NULL
        AND source_type='system' AND name=?
      LIMIT 1
    """, (seed['name'],)).fetchone()
    if exist:
        print(f"skip name={seed['name']} id={exist['id']}")
        skipped += 1
        continue
    src = c.execute("""
      SELECT id, name, local_path, url, duration, file_size, mime_type, format
      FROM assets WHERE id=? AND type='voice' AND deleted_at IS NULL
    """, (seed['from_id'],)).fetchone()
    if not src:
        print(f"MISSING source id={seed['from_id']} for {seed['name']}")
        continue
    src_rel = src['local_path'] or src['url']
    src_abs = abs_path(src_rel)
    if not src_abs or not os.path.isfile(src_abs):
        print(f"MISSING file id={seed['from_id']} path={src_rel}")
        continue
    new_name = f"{uuid.uuid4()}.mp3"
    dest_rel = f"static/assets/{new_name}"
    dest_abs = os.path.join(ROOT, dest_rel)
    os.makedirs(os.path.dirname(dest_abs), exist_ok=True)
    shutil.copy2(src_abs, dest_abs)
    size = os.path.getsize(dest_abs)
    c.execute("""
      INSERT INTO assets (
        drama_id, episode_id, storyboard_id, storyboard_num,
        name, description, type, category,
        url, thumbnail_url, local_path,
        file_size, mime_type, width, height, duration, format,
        image_gen_id, video_gen_id, is_favorite, view_count,
        created_at, updated_at, deleted_at, source_type, source_id
      ) VALUES (
        NULL, NULL, NULL, NULL,
        ?, ?, 'voice', 'voice',
        ?, NULL, ?,
        ?, ?, NULL, NULL, ?, ?,
        NULL, NULL, 0, 0,
        ?, ?, NULL, 'system', ?
      )
    """, (
      seed['name'], seed['description'],
      dest_rel, dest_rel,
      size, src['mime_type'] or 'audio/mpeg',
      src['duration'], src['format'] or 'mp3',
      now, now, seed['from_id'],
    ))
    new_id = c.execute('SELECT last_insert_rowid()').fetchone()[0]
    print(f"created id={new_id} name={seed['name']} from={seed['from_id']} file={dest_rel}")
    created += 1

c.commit()
rows = c.execute("""
  SELECT id, name, duration, source_type, source_id, local_path
  FROM assets
  WHERE type='voice' AND deleted_at IS NULL AND drama_id IS NULL AND source_type='system'
  ORDER BY id
""").fetchall()
print(f'done created={created} skipped={skipped} system_total={len(rows)}')
for r in rows:
    print(dict(r))
c.close()
PY`,
])
