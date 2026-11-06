/**
 * 探测线上 drama45 ep1 视频任务
 */
import Database from 'better-sqlite3'
import path from 'path'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const db = new Database(path.join(APP, 'data/huobao_drama.db'), { readonly: true })

console.log('cols', db.prepare('PRAGMA table_info(video_generations)').all().map((c) => c.name).join(','))

const ids = [8532, 8533, 9642]
for (const id of ids) {
  const r = db.prepare('SELECT * FROM video_generations WHERE id=?').get(id)
  if (!r) {
    console.log(id, 'NOT FOUND')
    continue
  }
  const head = String(r.prompt || '').slice(0, 700).replace(/\n/g, ' | ')
  console.log('===', id, r.status, r.provider, r.model, r.resolution, r.aspect_ratio, `${r.duration}s`, '===')
  console.log('drama', r.drama_id, 'keys', Object.keys(r).filter((k) => /episode|shot|code/i.test(k)).map((k) => `${k}=${r[k]}`).join(' '))
  console.log('prompt_head:', head)
  console.log('prompt_len', String(r.prompt || '').length)
  console.log('url', r.video_url || r.local_path || r.result_url || '')
  console.log('err', r.error_msg || r.error_message || '')
  console.log('created', r.created_at, 'updated', r.updated_at)
}

console.log('\n--- prompt match 1-1A/B/C for drama45 ---')
for (const code of ['1-1A', '1-1B', '1-1C']) {
  const rows = db.prepare(`
    SELECT id, status, provider, model, resolution, duration, created_at,
           substr(prompt, instr(prompt, '[分镜编号]'), 80) AS ph
    FROM video_generations
    WHERE drama_id=45 AND (deleted_at IS NULL OR deleted_at='')
      AND prompt LIKE ?
    ORDER BY id DESC LIMIT 5
  `).all(`%${code}｜%`)
  console.log(code, JSON.stringify(rows, null, 2))
}

db.close()
