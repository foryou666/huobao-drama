/**
 * 将短剧「某一集」导出为无限画布 graph（VueFlow nodes/edges）。
 * 仅导出当前集资产池 + 本集分镜；角色/场景图连到对应镜头的分镜图与成片。
 */
import { eq, isNull, and } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { listDramaPool } from './canvas-boards.js'
import { loadDramaById, assertDramaTeamAccess } from './team-access.js'
import { resolveDisplayMediaUrl } from '../utils/media-display-url.js'
import { buildReferenceCandidates } from '../utils/video-content-refs.js'
import { linkSceneToEpisode } from '../utils/episode-entity-links.js'
import { resolveActiveSceneId } from '../utils/scene-redirect.js'
import type { AuthUser } from '../middleware/auth.js'
import type { Context } from 'hono'

const COL_GAP = 300
const BASE_ROW_GAP = 360
/** 最左侧：角色 / 场景资产池（竖排小图） */
const POOL_X = 40
const POOL_TILE_W = 112
const POOL_TILE_H = 132
const POOL_GAP = 14
/** 每镜参考缩略图（角色/场景旁的本镜引用） */
const REF_TILE_W = 112
const REF_TILE_H = 132
const REF_GAP = 12
const REF_COLS = 2
/** 镜头流水线起点（资产池右侧，整体横向展开） */
const SHOT_ORIGIN_X = POOL_X + POOL_TILE_W + 56
const SHOT_REF_X = SHOT_ORIGIN_X
const SHOT_TEXT_X = SHOT_REF_X + REF_COLS * (REF_TILE_W + REF_GAP) + 36
const SHOT_FRAME_X = SHOT_TEXT_X + COL_GAP
const SHOT_VIDEO_X = SHOT_FRAME_X + COL_GAP

function pushCompactImageNode(
  nodes: any[],
  opts: {
    id: string
    x: number
    y: number
    title: string
    url: string
    prompt: string
    dramaRef: Record<string, unknown>
    now: number
  },
) {
  nodes.push({
    id: opts.id,
    type: 'imageNode',
    position: { x: opts.x, y: opts.y },
    style: { width: `${POOL_TILE_W}px` },
    dimensions: { width: POOL_TILE_W, height: POOL_TILE_H },
    data: {
      title: opts.title,
      compact: true,
      status: opts.url ? 'success' : 'idle',
      createdAt: opts.now,
      updatedAt: opts.now,
      payload: imagePayload(opts.url, opts.prompt),
      dramaRef: opts.dramaRef,
    },
  })
}

function mediaUrl(raw: string | null | undefined): string {
  return resolveDisplayMediaUrl(raw) || ''
}

function makeId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function textPayload(prompt: string) {
  return {
    prompt,
    modelName: '',
    endpointIndex: 0,
    params: {},
    resultType: 'text',
    result: null,
    parsedResults: [],
    error: '',
  }
}

function imagePayload(url: string, prompt: string) {
  return {
    prompt: prompt || '',
    modelName: '',
    endpointIndex: 0,
    params: {},
    assetId: '',
    url: url || '',
    name: '',
    resultType: 'image',
    result: url || null,
    parsedResults: url ? [url] : [],
    error: '',
  }
}

function videoPayload(url: string, prompt: string) {
  return {
    prompt: prompt || '',
    modelName: '',
    endpointIndex: 0,
    params: {},
    url: url || '',
    taskId: '',
    metadata: null,
    resultType: 'video',
    result: url || null,
    parsedResults: url ? [url] : [],
    error: '',
  }
}

function shotPrompt(sb: typeof schema.storyboards.$inferSelect): string {
  const parts = [
    sb.title ? `【${sb.title}】` : '',
    sb.description,
    sb.action ? `动作：${sb.action}` : '',
    sb.dialogue ? `对白：${sb.dialogue}` : '',
    sb.imagePrompt ? `生图提示词：${sb.imagePrompt}` : '',
    sb.videoPrompt ? `生视频提示词：${sb.videoPrompt}` : '',
  ]
  return parts.filter(Boolean).join('\n').trim()
}

function pushEdge(
  edges: any[],
  source: string,
  target: string,
  mapping: string = 'left',
) {
  if (!source || !target || source === target) return
  edges.push({
    id: `e_${source}_${target}`,
    source,
    target,
    type: 'canvas',
    data: { mapping },
  })
}

export function buildInfiniteCanvasGraphFromEpisode(episodeId: number) {
  const [ep] = db.select().from(schema.episodes)
    .where(and(eq(schema.episodes.id, episodeId), isNull(schema.episodes.deletedAt)))
    .all()
  if (!ep) return null

  const drama = loadDramaById(ep.dramaId)
  if (!drama || drama.deletedAt) return null

  const storyboards = db.select().from(schema.storyboards)
    .where(and(
      eq(schema.storyboards.episodeId, episodeId),
      isNull(schema.storyboards.deletedAt),
    ))
    .all()
    .sort((a, b) => (a.storyboardNumber || 0) - (b.storyboardNumber || 0))

  // 分镜上的 scene_id 补进 episode_scenes，避免池里缺场景图
  for (const sb of storyboards) {
    const resolved = resolveActiveSceneId(drama.id, sb.sceneId)
    if (resolved != null && resolved !== sb.sceneId) {
      db.update(schema.storyboards)
        .set({ sceneId: resolved, updatedAt: new Date().toISOString() })
        .where(eq(schema.storyboards.id, sb.id))
        .run()
      sb.sceneId = resolved
    }
    if (sb.sceneId != null) linkSceneToEpisode(episodeId, sb.sceneId)
  }

  const pool = listDramaPool(drama.id, episodeId)

  const now = Date.now()
  const nodes: any[] = []
  const edges: any[] = []

  const charRows = db.select().from(schema.characters)
    .where(and(eq(schema.characters.dramaId, drama.id), isNull(schema.characters.deletedAt)))
    .all()
  const charDesc = new Map(charRows.map(r => [r.id, String(r.description || r.imagePrompt || '').trim()]))
  const sceneRows = db.select().from(schema.scenes)
    .where(and(eq(schema.scenes.dramaId, drama.id), isNull(schema.scenes.deletedAt)))
    .all()
  const sceneById = new Map(sceneRows.map(r => [r.id, r]))
  const scenePrompt = new Map(sceneRows.map(r => [r.id, String(r.prompt || '').trim()]))

  /** 左侧竖排资产池；镜头流水线在其右侧横向展开 */
  const poolCharNodeId = new Map<number, string>()
  const poolSceneNodeId = new Map<number, string>()
  let poolCursorY = 80

  pool.characters.forEach((ch) => {
    const url = mediaUrl(ch.image_url)
    const prompt = charDesc.get(ch.id) || ch.name || ''
    const id = makeId('img')
    poolCharNodeId.set(ch.id, id)
    pushCompactImageNode(nodes, {
      id,
      x: POOL_X,
      y: poolCursorY,
      title: ch.name || `角色#${ch.id}`,
      url,
      prompt,
      dramaRef: { kind: 'character', id: ch.id, dramaId: drama.id, episodeId },
      now,
    })
    poolCursorY += POOL_TILE_H + POOL_GAP
  })

  // 场景池：优先 listDramaPool；若仍缺，用分镜 scene_id 兜底补节点
  const scenePoolItems: Array<{ id: number, name: string, image_url: string | null }> = [...pool.scenes]
  const haveScene = new Set(scenePoolItems.map((s) => s.id))
  for (const sb of storyboards) {
    if (sb.sceneId == null || haveScene.has(sb.sceneId)) continue
    const row = sceneById.get(sb.sceneId)
    if (!row) continue
    scenePoolItems.push({
      id: row.id,
      name: [row.location, row.time].filter(Boolean).join(' · ') || `场景 #${row.id}`,
      image_url: row.imageUrl,
    })
    haveScene.add(row.id)
  }

  if (pool.characters.length && scenePoolItems.length) {
    poolCursorY += 8
  }

  scenePoolItems.forEach((sc) => {
    const url = mediaUrl(sc.image_url)
    const prompt = scenePrompt.get(sc.id) || sc.name || ''
    const id = makeId('img')
    poolSceneNodeId.set(sc.id, id)
    pushCompactImageNode(nodes, {
      id,
      x: POOL_X,
      y: poolCursorY,
      title: sc.name || `场景#${sc.id}`,
      url,
      prompt,
      dramaRef: { kind: 'scene', id: sc.id, dramaId: drama.id, episodeId },
      now,
    })
    poolCursorY += POOL_TILE_H + POOL_GAP
  })

  // 镜头与左侧资产池顶对齐，整页以横向流水线为主
  let shotCursorY = 80

  storyboards.forEach((sb) => {
    const y = shotCursorY
    const prompt = shotPrompt(sb)
    const candidates = buildReferenceCandidates(sb, drama.id)

    // 本镜参考图：缩小后按 2 列网格整齐排列（不再纵向摞叠）
    const refItems = candidates.filter((c) => {
      if (!String(c.url || '').trim()) return false
      return c.source === 'character' || c.source === 'scene' || c.source === 'prop' || c.source === 'reference'
    })
    const refRows = Math.max(1, Math.ceil(refItems.length / REF_COLS))
    const refBlockH = refItems.length
      ? refRows * (REF_TILE_H + REF_GAP) - REF_GAP
      : 0
    const rowGap = Math.max(BASE_ROW_GAP, refBlockH + 80)
    shotCursorY += rowGap

    const refNodeIds: string[] = []
    refItems.forEach((c, ri) => {
      const url = mediaUrl(c.url)
      if (!url) return
      const id = makeId('img')
      refNodeIds.push(id)
      const col = ri % REF_COLS
      const row = Math.floor(ri / REF_COLS)
      const title = c.source === 'character'
        ? c.label
        : c.source === 'scene'
          ? `场景·${c.label}`
          : c.source === 'prop'
            ? `道具·${c.label}`
            : c.label
      nodes.push({
        id,
        type: 'imageNode',
        position: {
          x: SHOT_REF_X + col * (REF_TILE_W + REF_GAP),
          y: y + row * (REF_TILE_H + REF_GAP),
        },
        style: { width: `${REF_TILE_W}px` },
        dimensions: { width: REF_TILE_W, height: REF_TILE_H },
        data: {
          title,
          compact: true,
          status: 'success',
          createdAt: now,
          updatedAt: now,
          payload: imagePayload(url, c.label || prompt),
          dramaRef: c.charId
            ? { kind: 'character', id: c.charId, dramaId: drama.id, episodeId }
            : c.sceneId
              ? { kind: 'scene', id: c.sceneId, dramaId: drama.id, episodeId }
              : { kind: 'storyboard_ref', id: sb.id, dramaId: drama.id, episodeId },
        },
      })
    })

    const textId = makeId('text')
    nodes.push({
      id: textId,
      type: 'textNode',
      position: { x: SHOT_TEXT_X, y },
      data: {
        title: `镜头 ${sb.storyboardNumber}${sb.title ? ` · ${sb.title}` : ''}`,
        status: 'idle',
        createdAt: now,
        updatedAt: now,
        payload: textPayload(prompt),
        dramaRef: { kind: 'storyboard', id: sb.id, dramaId: drama.id, episodeId },
      },
    })

    const frame = sb.composedImage || sb.firstFrameImage || sb.lastFrameImage || sb.blockingImage
    const video = sb.composedVideoUrl || sb.videoUrl
    let frameId = ''
    let videoId = ''

    if (frame) {
      frameId = makeId('img')
      const url = mediaUrl(frame)
      nodes.push({
        id: frameId,
        type: 'imageNode',
        position: { x: SHOT_FRAME_X, y },
        data: {
          title: `分镜图 · 镜头 ${sb.storyboardNumber}`,
          status: url ? 'success' : 'idle',
          createdAt: now,
          updatedAt: now,
          payload: imagePayload(url, prompt),
          dramaRef: { kind: 'storyboard_image', id: sb.id, dramaId: drama.id, episodeId },
        },
      })
      pushEdge(edges, textId, frameId)
    }

    if (video) {
      videoId = makeId('vid')
      const url = mediaUrl(video)
      nodes.push({
        id: videoId,
        type: 'videoNode',
        position: { x: frame ? SHOT_VIDEO_X : SHOT_FRAME_X, y },
        data: {
          title: `视频 · 镜头 ${sb.storyboardNumber}`,
          status: url ? 'success' : 'idle',
          createdAt: now,
          updatedAt: now,
          payload: videoPayload(url, prompt),
          dramaRef: { kind: 'storyboard_video', id: sb.id, dramaId: drama.id, episodeId },
        },
      })
      if (frameId) pushEdge(edges, frameId, videoId)
      else pushEdge(edges, textId, videoId)
    }

    // 本镜参考 → 文案 / 分镜图 / 成片（优先挂到分镜图或成片，体现「资产生片」）
    const primaryTarget = frameId || videoId || textId
    for (const refId of refNodeIds) {
      pushEdge(edges, refId, primaryTarget)
    }

    // 顶栏资产池同角色/场景也连到本镜成片，方便从总览看到「谁用在哪一镜」
    const linkedCharIds = candidates.filter((c) => c.source === 'character' && c.charId).map((c) => c.charId!)
    const linkedSceneIds = candidates.filter((c) => c.source === 'scene' && c.sceneId).map((c) => c.sceneId!)
    const visualTarget = frameId || videoId
    if (visualTarget) {
      for (const cid of linkedCharIds) {
        const poolId = poolCharNodeId.get(cid)
        if (poolId) pushEdge(edges, poolId, visualTarget)
      }
      for (const sid of new Set([
        ...linkedSceneIds,
        ...(sb.sceneId ? [sb.sceneId] : []),
      ])) {
        const poolId = poolSceneNodeId.get(sid)
        if (poolId) pushEdge(edges, poolId, visualTarget)
      }
    }
  })

  const name = `${drama.title} · 第${ep.episodeNumber}集`
  return {
    name,
    drama_id: drama.id,
    drama_title: drama.title,
    episode_id: ep.id,
    episode_number: ep.episodeNumber,
    episode_title: ep.title,
    stats: {
      characters: pool.characters.length,
      scenes: scenePoolItems.length,
      storyboards: storyboards.length,
      nodes: nodes.length,
      edges: edges.length,
    },
    graph: {
      nodes,
      edges,
      viewport: { x: 20, y: 20, zoom: 0.48 },
      meta: {
        importedFrom: 'episode',
        dramaId: drama.id,
        episodeId: ep.id,
        importedAt: new Date().toISOString(),
      },
    },
  }
}

export function exportEpisodeForInfiniteCanvas(
  c: Context,
  user: AuthUser,
  episodeId: number,
) {
  const [ep] = db.select().from(schema.episodes)
    .where(and(eq(schema.episodes.id, episodeId), isNull(schema.episodes.deletedAt)))
    .all()
  if (!ep) return { error: 'not_found' as const, message: '分集不存在' }
  const drama = loadDramaById(ep.dramaId)
  if (!drama || drama.deletedAt) return { error: 'not_found' as const, message: '项目不存在' }
  const denied = assertDramaTeamAccess(c, drama)
  if (denied) return { error: 'forbidden' as const, response: denied }
  const payload = buildInfiniteCanvasGraphFromEpisode(episodeId)
  if (!payload) return { error: 'not_found' as const, message: '无法导出画布' }
  return { error: null as const, payload, userId: user.id }
}
