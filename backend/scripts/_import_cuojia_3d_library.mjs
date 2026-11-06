/**
 * 把本地 3D 资产目录统一写入《错嫁有喜》项目实体，并同步到资产库。
 * 用法: npx tsx scripts/_import_cuojia_3d_library.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { v4 as uuid } from 'uuid'
import { eq, and, isNull } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { now } from '../src/utils/response.ts'
import { ensureThumbnail } from '../src/utils/thumbnail.ts'
import { appendCharacterOutfitImage, listCharacterOutfits } from '../src/utils/character-image-variants.ts'
import { syncCharacterAsset, syncSceneAsset, syncPropAsset, syncDramaAssets, upsertLibraryAsset } from '../src/services/asset-library.ts'
import { buildDefaultCharacterImagePrompt } from '../src/utils/character-image-prompt.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '../..')
const STORAGE_ROOT = process.env.STORAGE_PATH || path.join(projectRoot, 'data', 'static')
const SOURCE_ROOT = process.env.CUOJIA_OUT || 'C:\\lingjing\\错嫁有喜\\3d资产'
const TITLE = '错嫁有喜'
const IMAGE_RE = /\.(jpe?g|png|webp)$/i
const TIME_RE = /^(白日|夜|黄昏|傍晚|下午|清晨|雨夜|夜晚)$/

const DEFAULT_OUTFIT = {
  祝小萤: '鹅黄徐家日常',
  许非墨: '青年官员常服',
  徐风清: '知府常服',
}

function slugifyId(name) {
  return String(name || 'item')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\w\u4e00-\u9fff-]/g, '')
    .slice(0, 48) || 'item'
}

function listImages(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir)
    .filter((name) => IMAGE_RE.test(name))
    .map((name) => path.join(dir, name))
    .sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

function stem(file) {
  return path.basename(file, path.extname(file))
}

async function copyToStatic(src, subDir) {
  const dir = path.join(STORAGE_ROOT, subDir)
  fs.mkdirSync(dir, { recursive: true })
  const ext = path.extname(src).toLowerCase() || '.jpg'
  const filename = `${uuid()}${ext}`
  fs.copyFileSync(src, path.join(dir, filename))
  const relative = `static/${subDir}/${filename}`
  await ensureThumbnail(relative).catch(() => {})
  return relative
}

function parseCharacter(file) {
  const name = stem(file).replace(/群像$/, '')
  if (name.includes('·')) {
    const [entity, ...rest] = name.split('·')
    return { entity: entity.trim(), outfit: rest.join('·').trim() || '定妆' }
  }
  return { entity: name.trim(), outfit: '定妆' }
}

function parseScene(file) {
  const name = stem(file).replace(/^\d+集/, '')
  const parts = name.split('·').map((s) => s.trim()).filter(Boolean)
  if (parts.length >= 2 && TIME_RE.test(parts[parts.length - 1])) {
    return { location: parts.slice(0, -1).join('·'), time: parts[parts.length - 1] }
  }
  return { location: name, time: '' }
}

function findDrama() {
  return db.select().from(schema.dramas)
    .where(and(isNull(schema.dramas.deletedAt), eq(schema.dramas.title, TITLE)))
    .all()[0]
}

function ensureCharacter(dramaId, name) {
  const existing = db.select().from(schema.characters)
    .where(and(eq(schema.characters.dramaId, dramaId), isNull(schema.characters.deletedAt)))
    .all()
    .find((c) => c.name === name)
  if (existing) return existing
  const ts = now()
  const res = db.insert(schema.characters).values({
    dramaId,
    name,
    role: '',
    description: '',
    appearance: '',
    personality: '',
    imagePrompt: buildDefaultCharacterImagePrompt({ name }),
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return db.select().from(schema.characters).where(eq(schema.characters.id, Number(res.lastInsertRowid))).all()[0]
}

function ensureScene(dramaId, location, time) {
  const existing = db.select().from(schema.scenes)
    .where(and(eq(schema.scenes.dramaId, dramaId), isNull(schema.scenes.deletedAt)))
    .all()
    .find((s) => s.location === location && (s.time || '日') === (time || '日'))
  if (existing) return existing
  const ts = now()
  const res = db.insert(schema.scenes).values({
    dramaId,
    location,
    time: time || '日',
    prompt: [location, time].filter(Boolean).join(' · '),
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return db.select().from(schema.scenes).where(eq(schema.scenes.id, Number(res.lastInsertRowid))).all()[0]
}

function ensureProp(dramaId, name) {
  const existing = db.select().from(schema.props)
    .where(and(eq(schema.props.dramaId, dramaId), isNull(schema.props.deletedAt)))
    .all()
    .find((p) => p.name === name)
  if (existing) return existing
  const ts = now()
  const res = db.insert(schema.props).values({
    dramaId,
    name,
    type: 'prop',
    description: '',
    prompt: name,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return db.select().from(schema.props).where(eq(schema.props.id, Number(res.lastInsertRowid))).all()[0]
}

function ensureCostumeAsset(dramaId, name, url) {
  const existing = db.select().from(schema.assets)
    .where(and(eq(schema.assets.dramaId, dramaId), eq(schema.assets.type, 'costume'), isNull(schema.assets.deletedAt)))
    .all()
    .find((a) => a.name === name)
  if (existing) {
    if (url && (existing.url || existing.localPath) !== url) {
      db.update(schema.assets)
        .set({ url, localPath: url, thumbnailUrl: null, updatedAt: now() })
        .where(eq(schema.assets.id, existing.id))
        .run()
    }
    return existing.id
  }
  return upsertLibraryAsset({
    dramaId,
    name,
    type: 'costume',
    category: 'costume',
    url,
    localPath: url,
    sourceType: 'manual',
  })
}

const drama = findDrama()
if (!drama) throw new Error('找不到项目《错嫁有喜》')
console.log('drama', drama.id, drama.title)

const stats = { characters: 0, scenes: 0, props: 0, images: 0, outfits: 0, costumes: 0 }
const charFiles = listImages(path.join(SOURCE_ROOT, '人物'))
const grouped = new Map()
for (const file of charFiles) {
  const { entity, outfit } = parseCharacter(file)
  if (!grouped.has(entity)) grouped.set(entity, [])
  grouped.get(entity).push({ file, outfit })
}

for (const [entity, items] of grouped) {
  const char = ensureCharacter(drama.id, entity)
  const existingOutfits = listCharacterOutfits(char.referenceImages)
  const preferred = DEFAULT_OUTFIT[entity]
  const ordered = [...items].sort((a, b) => {
    if (preferred && a.outfit === preferred) return -1
    if (preferred && b.outfit === preferred) return 1
    return 0
  })
  let primary = char.imageUrl || char.localPath || null
  for (const item of ordered) {
    const outfitId = slugifyId(item.outfit)
    const isDefault = !!preferred && item.outfit === preferred
    const existingOutfit = existingOutfits.find((o) => o.label === item.outfit || o.outfit_id === outfitId)
    let relative = existingOutfit?.url || null
    if (!relative) {
      relative = await copyToStatic(item.file, 'characters')
      stats.images += 1
    }
    const costumeId = ensureCostumeAsset(drama.id, `${entity}·${item.outfit}`, relative)
    stats.costumes += 1
    appendCharacterOutfitImage(char.id, {
      outfitId: existingOutfit?.outfit_id || outfitId,
      label: item.outfit,
      url: relative,
      costumeAssetId: costumeId,
      candidateLabel: '定稿',
      setAsDefault: existingOutfit ? false : (isDefault || (!preferred && !primary)),
    })
    if (!existingOutfit) stats.outfits += 1
    if (isDefault || !primary) primary = relative
    console.log(existingOutfit ? '  skip outfit' : '  char', entity, item.outfit)
  }
  if (primary) {
    db.update(schema.characters)
      .set({ imageUrl: primary, localPath: primary, updatedAt: now() })
      .where(eq(schema.characters.id, char.id))
      .run()
  }
  syncCharacterAsset(char.id)
  stats.characters += 1
}

for (const file of listImages(path.join(SOURCE_ROOT, '场景'))) {
  const { location, time } = parseScene(file)
  const scene = ensureScene(drama.id, location, time)
  const hadImage = !!(scene.imageUrl || scene.localPath)
  if (!hadImage) {
    const relative = await copyToStatic(file, 'scenes')
    stats.images += 1
    db.update(schema.scenes)
      .set({ imageUrl: relative, localPath: relative, status: 'completed', updatedAt: now() })
      .where(eq(schema.scenes.id, scene.id))
      .run()
  }
  syncSceneAsset(scene.id)
  stats.scenes += 1
  console.log(hadImage ? '  skip scene' : '  scene', location, time || '')
}

for (const file of listImages(path.join(SOURCE_ROOT, '道具'))) {
  const name = stem(file)
  const prop = ensureProp(drama.id, name)
  const hadImage = !!(prop.imageUrl || prop.localPath)
  if (!hadImage) {
    const relative = await copyToStatic(file, 'props')
    stats.images += 1
    db.update(schema.props)
      .set({ imageUrl: relative, localPath: relative, updatedAt: now() })
      .where(eq(schema.props.id, prop.id))
      .run()
  }
  syncPropAsset(prop.id)
  stats.props += 1
  console.log(hadImage ? '  skip prop' : '  prop', name)
}

const synced = syncDramaAssets(drama.id)
console.log('done', { ...stats, synced, dramaId: drama.id })
