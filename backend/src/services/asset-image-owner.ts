import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { isSystemVoiceAsset } from './asset-list.js'
import { listCharacterImages } from '../utils/character-image-variants.js'
import { listSceneImages } from '../utils/scene-image-variants.js'
import { listPropImages } from '../utils/prop-image-variants.js'

export function normalizeAssetImageOwnerPath(raw?: string | null): string {
  const text = String(raw || '').trim().split('?')[0].split('#')[0]
  return text.replace(/^\/+/, '')
}

/** 记下第一位把这张图放进资产库的人。已有记录时不改归属。 */
export function recordAssetImageOwner(rawPath?: string | null, userId?: number | null) {
  const path = normalizeAssetImageOwnerPath(rawPath)
  const uid = Number(userId)
  if (!path || !Number.isFinite(uid) || uid <= 0) return
  const [existing] = db.select({ path: schema.assetImageOwners.path })
    .from(schema.assetImageOwners)
    .where(eq(schema.assetImageOwners.path, path))
    .all()
  if (existing) return
  db.insert(schema.assetImageOwners).values({
    path,
    userId: uid,
    createdAt: now(),
  }).run()
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** 路径 -> 添加人。没有登记时，用生成这张图的扣费用户补上。 */
export function loadAssetImageOwnerIds(rawPaths: string[]): Map<string, number> {
  const paths = [...new Set(rawPaths.map(normalizeAssetImageOwnerPath).filter(Boolean))]
  const map = new Map<string, number>()
  if (!paths.length) return map

  for (const part of chunk(paths, 300)) {
    const rows = db.select({
      path: schema.assetImageOwners.path,
      userId: schema.assetImageOwners.userId,
    }).from(schema.assetImageOwners)
      .where(inArray(schema.assetImageOwners.path, part))
      .all()
    for (const row of rows) map.set(row.path, row.userId)
  }

  const missing = paths.filter(path => !map.has(path))
  for (const part of chunk(missing, 200)) {
    const variants = part.flatMap(path => [path, `/${path}`])
    const gens = db.select({
      localPath: schema.imageGenerations.localPath,
      imageUrl: schema.imageGenerations.imageUrl,
      creditTransactionId: schema.imageGenerations.creditTransactionId,
    }).from(schema.imageGenerations)
      .where(or(
        inArray(schema.imageGenerations.localPath, variants),
        inArray(schema.imageGenerations.imageUrl, variants),
      ))
      .all()
    const txIds = [...new Set(gens.map(row => Number(row.creditTransactionId)).filter(id => id > 0))]
    if (!txIds.length) continue
    const txs = db.select({
      id: schema.creditTransactions.id,
      userId: schema.creditTransactions.userId,
    }).from(schema.creditTransactions)
      .where(inArray(schema.creditTransactions.id, txIds))
      .all()
    const userByTx = new Map(txs.map(row => [row.id, row.userId]))
    for (const gen of gens) {
      const uid = gen.creditTransactionId ? userByTx.get(gen.creditTransactionId) : null
      if (!uid) continue
      for (const key of [gen.localPath, gen.imageUrl]) {
        const path = normalizeAssetImageOwnerPath(key)
        if (path && part.includes(path) && !map.has(path)) map.set(path, uid)
      }
    }
  }
  return map
}

export function userOwnsAssetImage(userId: number, rawPath?: string | null): boolean {
  const path = normalizeAssetImageOwnerPath(rawPath)
  if (!path || !userId) return false
  return loadAssetImageOwnerIds([path]).get(path) === userId
}

function collectAssetImagePaths(item: Record<string, any>): string[] {
  const paths: string[] = []
  const push = (value: unknown) => {
    const path = normalizeAssetImageOwnerPath(value == null ? '' : String(value))
    if (path) paths.push(path)
  }
  push(item.url)
  push(item.localPath)
  for (const media of [item.characterMedia, item.sceneMedia, item.propMedia]) {
    if (!media || typeof media !== 'object') continue
    push(media.primary_url)
    for (const img of media.preview_images || []) push(img?.url)
    for (const view of media.view_previews || []) push(view?.url)
    for (const outfit of media.outfit_previews || []) {
      push(outfit?.url)
      for (const candidate of outfit?.candidates || []) push(candidate?.url)
    }
  }
  return paths
}

function linkedEntityImagePaths(row: {
  type?: string | null
  sourceType?: string | null
  sourceId?: number | null
}): string[] {
  const sourceId = Number(row.sourceId)
  if (!sourceId) return []
  if (row.sourceType === 'character' || row.type === 'character') {
    const [char] = db.select({
      imageUrl: schema.characters.imageUrl,
      localPath: schema.characters.localPath,
      referenceImages: schema.characters.referenceImages,
    }).from(schema.characters).where(eq(schema.characters.id, sourceId)).all()
    if (!char) return []
    return listCharacterImages(char).map(item => item.url)
  }
  if (row.sourceType === 'scene' || row.type === 'scene') {
    const [scene] = db.select({
      imageUrl: schema.scenes.imageUrl,
      localPath: schema.scenes.localPath,
      referenceImages: schema.scenes.referenceImages,
    }).from(schema.scenes).where(eq(schema.scenes.id, sourceId)).all()
    if (!scene) return []
    return listSceneImages(scene).map(item => item.url)
  }
  if (row.sourceType === 'prop' || row.type === 'prop' || row.type === 'costume') {
    const [prop] = db.select({
      imageUrl: schema.props.imageUrl,
      localPath: schema.props.localPath,
      referenceImages: schema.props.referenceImages,
    }).from(schema.props).where(eq(schema.props.id, sourceId)).all()
    if (!prop) return []
    return listPropImages(prop).map(item => item.url)
  }
  return []
}

/** 整条资产是这个人加的：创建记录是他，或上面每张图都是他加的。 */
export function userOwnsWholeAsset(userId: number, row: {
  createdBy?: number | null
  type?: string | null
  sourceType?: string | null
  sourceId?: number | null
  url?: string | null
  localPath?: string | null
}): boolean {
  if (!userId) return false
  if (Number(row.createdBy) === userId) return true
  if (row.type === 'voice') return false
  const paths = [...new Set([
    normalizeAssetImageOwnerPath(row.url),
    normalizeAssetImageOwnerPath(row.localPath),
    ...linkedEntityImagePaths(row).map(normalizeAssetImageOwnerPath),
  ].filter(Boolean))]
  if (!paths.length) return false
  const owners = loadAssetImageOwnerIds(paths)
  return paths.every(path => owners.get(path) === userId)
}

let creatorsBackfilled = false

/** 把已经能对上添加人的旧资产补上 created_by。每个进程只跑一次。 */
export function ensureAssetCreatorsBackfilled() {
  if (creatorsBackfilled) return
  creatorsBackfilled = true
  const logs = db.select({
    resourceId: schema.activityLogs.resourceId,
    userId: schema.activityLogs.userId,
  }).from(schema.activityLogs)
    .where(and(
      eq(schema.activityLogs.resourceType, 'asset'),
      eq(schema.activityLogs.action, 'asset.create'),
    ))
    .orderBy(asc(schema.activityLogs.id))
    .all()
  const creatorByAsset = new Map<number, number>()
  for (const log of logs) {
    const assetId = Number(log.resourceId)
    if (assetId > 0 && !creatorByAsset.has(assetId)) creatorByAsset.set(assetId, log.userId)
  }
  if (creatorByAsset.size) {
    for (const ids of chunk([...creatorByAsset.keys()], 300)) {
      const pending = db.select({ id: schema.assets.id })
        .from(schema.assets)
        .where(and(isNull(schema.assets.createdBy), inArray(schema.assets.id, ids)))
        .all()
      for (const row of pending) {
        const userId = creatorByAsset.get(row.id)
        if (!userId) continue
        db.update(schema.assets).set({ createdBy: userId }).where(eq(schema.assets.id, row.id)).run()
      }
    }
  }

  const manuals = db.select({
    id: schema.assets.id,
    url: schema.assets.url,
    localPath: schema.assets.localPath,
  }).from(schema.assets)
    .where(and(
      isNull(schema.assets.createdBy),
      isNull(schema.assets.deletedAt),
      inArray(schema.assets.sourceType, ['manual', 'reference_upload']),
    ))
    .all()
  const pathToId = new Map<string, number>()
  for (const row of manuals) {
    for (const key of [row.localPath, row.url]) {
      const path = normalizeAssetImageOwnerPath(key)
      if (path && !pathToId.has(path)) pathToId.set(path, row.id)
    }
  }
  if (!pathToId.size) return
  const owners = loadAssetImageOwnerIds([...pathToId.keys()])
  const assigned = new Set<number>()
  for (const [path, assetId] of pathToId) {
    if (assigned.has(assetId)) continue
    const userId = owners.get(path)
    if (!userId) continue
    db.update(schema.assets).set({ createdBy: userId }).where(and(
      eq(schema.assets.id, assetId),
      isNull(schema.assets.createdBy),
    )).run()
    assigned.add(assetId)
  }
}

/** 给资产列表标上当前用户可以删除的图片路径，以及能不能删整条资产。 */
export function annotateAssetImageDeleteFlags(items: Record<string, any>[], user: { id: number, role?: string | null }) {
  const paths = [...new Set(items.flatMap(collectAssetImagePaths))]
  const owners = user.role === 'admin' ? null : loadAssetImageOwnerIds(paths)
  for (const item of items) {
    const itemPaths = [...new Set(collectAssetImagePaths(item))]
    item.deletableImagePaths = user.role === 'admin'
      ? itemPaths
      : itemPaths.filter(path => owners?.get(path) === user.id)
    const ownsAllImages = item.type !== 'voice'
      && itemPaths.length > 0
      && itemPaths.every(path => owners?.get(path) === user.id)
    item.canDeleteAsset = user.role === 'admin'
      || (
        !isSystemVoiceAsset(item)
        && (
          Number(item.createdBy) === user.id
          || ownsAllImages
          || !!item.dramaId
        )
      )
  }
}
