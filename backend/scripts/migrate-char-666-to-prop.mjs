import Database from 'better-sqlite3'

const CHAR_ID = 666
const ASSET_ID = 9044
const DRAMA_ID = 39

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db')

const char = db.prepare('SELECT * FROM characters WHERE id = ? AND deleted_at IS NULL').get(CHAR_ID)
if (!char) {
  console.error('character not found or already deleted:', CHAR_ID)
  process.exit(1)
}

const existingProp = db.prepare(
  'SELECT id FROM props WHERE drama_id = ? AND name = ? AND deleted_at IS NULL',
).get(DRAMA_ID, char.name)

if (existingProp) {
  console.error('prop already exists:', existingProp)
  process.exit(1)
}

const now = new Date().toISOString()

const migrate = db.transaction(() => {
  const insert = db.prepare(`
    INSERT INTO props (drama_id, name, type, description, prompt, image_url, reference_images, local_path, created_at, updated_at, deleted_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
  `)
  const result = insert.run(
    char.drama_id,
    char.name,
    null,
    char.description,
    char.image_prompt,
    char.image_url,
    char.reference_images,
    char.local_path,
    now,
    now,
  )
  const propId = Number(result.lastInsertRowid)

  db.prepare(`
    UPDATE assets
    SET type = 'prop', source_type = 'prop', source_id = ?, updated_at = ?
    WHERE id = ?
  `).run(propId, now, ASSET_ID)

  db.prepare(`
    UPDATE characters
    SET deleted_at = ?, updated_at = ?
    WHERE id = ?
  `).run(now, now, CHAR_ID)

  return propId
})

const propId = migrate()
console.log(JSON.stringify({ ok: true, charId: CHAR_ID, propId, assetId: ASSET_ID }, null, 2))

console.log('verify prop:', JSON.stringify(
  db.prepare('SELECT id, drama_id, name, image_url FROM props WHERE id = ?').get(propId),
  null,
  2,
))
console.log('verify asset:', JSON.stringify(
  db.prepare('SELECT id, type, source_type, source_id, name FROM assets WHERE id = ?').get(ASSET_ID),
  null,
  2,
))
console.log('verify char deleted:', JSON.stringify(
  db.prepare('SELECT id, name, deleted_at FROM characters WHERE id = ?').get(CHAR_ID),
  null,
  2,
))
