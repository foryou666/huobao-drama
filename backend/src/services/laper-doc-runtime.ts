import { LoroDoc } from 'loro-crdt'
import { getAppMeta, setAppMeta } from '../db/index.js'
import { LAPER_WORKING_SNAPSHOT_META_PREFIX } from '../constants/laper-web.js'
import { fetchLaperLoroSnapshot, laperLoroApi } from './laper-web-client.js'
import { parseLaperSnapshotToScript, type LaperProjectScriptPayload } from './laper-script.js'
import { loadLaperWebSession } from './laper-web-session.js'
import {
  SCRIPT_MASTER_RUNTIME_LIMIT,
  clearLocalSnapshot,
  getScriptMasterProject,
  hasLocalSnapshot,
  isLocalSnapshotDirty,
  migrateWorkingSnapshotsFromAppMeta,
  readLocalSnapshotBase64,
  upsertScriptMasterProject,
  writeLocalSnapshotBase64,
} from './laper-local-store.js'

export type LaperDocRuntime = {
  projectId: string
  doc: LoroDoc
  activeEpisodeId: string | null
  dirty: boolean
  source: 'live' | 'working' | 'local'
}

/** LRU: Map insertion order; touch = delete+set */
const runtimeCache = new Map<string, LaperDocRuntime>()
let migratedOnce = false

function ensureMigrated() {
  if (migratedOnce) return
  migratedOnce = true
  try {
    migrateWorkingSnapshotsFromAppMeta(getAppMeta, setAppMeta)
  } catch { /* ignore */ }
}

function workingKey(projectId: string) {
  return `${LAPER_WORKING_SNAPSHOT_META_PREFIX}${projectId}`
}

function bytesToBase64(bytes: Uint8Array) {
  return Buffer.from(bytes).toString('base64')
}

function base64ToBytes(b64: string) {
  return Buffer.from(b64, 'base64')
}

function touchRuntime(projectId: string, runtime: LaperDocRuntime) {
  runtimeCache.delete(projectId)
  runtimeCache.set(projectId, runtime)
  while (runtimeCache.size > SCRIPT_MASTER_RUNTIME_LIMIT) {
    const oldest = runtimeCache.keys().next().value
    if (oldest == null) break
    runtimeCache.delete(oldest)
  }
}

function lightEpisodeIndex(doc: LoroDoc) {
  const json = doc.toJSON() as any
  const episodes = Array.isArray(json?.episodes) ? json.episodes : []
  return {
    active_episode_id: json?.activeEpisodeId ? String(json.activeEpisodeId) : null,
    episodes: episodes.map((ep: any, index: number) => {
      const plate = ep?.plateScript || ep?.plate_script || null
      const children = Array.isArray(plate?.children) ? plate.children : []
      let chars = 0
      for (const node of children) {
        const c = node?.children
        if (typeof c === 'string') chars += c.length
      }
      return {
        id: String(ep?.id || `ep_${index + 1}`),
        title: String(ep?.title || `第${index + 1}集`).trim(),
        order: Number(ep?.order ?? index) || index,
        node_count: children.length,
        char_count: chars,
      }
    }),
  }
}

/** Prefer file store; fall back to legacy app_meta once then migrate. */
export function loadWorkingSnapshotBase64(projectId: string): string | null {
  ensureMigrated()
  if (isLocalSnapshotDirty(projectId)) {
    const fromFile = readLocalSnapshotBase64(projectId)
    if (fromFile) return fromFile
  }
  const raw = getAppMeta(workingKey(projectId))
  if (!raw?.trim()) return null
  try {
    const parsed = JSON.parse(raw)
    const snap = String(parsed.snapshot || '').trim()
    if (!snap) return null
    writeLocalSnapshotBase64(projectId, snap, {
      dirty: true,
      title: parsed.title,
      episode_count: Number(parsed.episode_count) || 0,
    })
    setAppMeta(workingKey(projectId), '')
    return snap
  } catch {
    return null
  }
}

export function saveWorkingSnapshotBase64(projectId: string, snapshotBase64: string, meta: Record<string, unknown> = {}) {
  ensureMigrated()
  const existing = getScriptMasterProject(projectId)
  writeLocalSnapshotBase64(projectId, snapshotBase64, {
    dirty: true,
    title: typeof meta.title === 'string' ? meta.title : existing?.title,
    episode_count: typeof meta.episode_count === 'number' ? meta.episode_count : existing?.episode_count,
    index: meta.index,
  })
  // clear legacy bloated app_meta if any
  try { setAppMeta(workingKey(projectId), '') } catch { /* ignore */ }
}

export function clearWorkingSnapshot(projectId: string) {
  try { setAppMeta(workingKey(projectId), '') } catch { /* ignore */ }
  // keep project row metadata; drop dirty working file so next load uses live/local clean
  if (isLocalSnapshotDirty(projectId)) {
    clearLocalSnapshot(projectId, { keepRow: true })
  }
  runtimeCache.delete(projectId)
}

function importDoc(snapshotBase64: string) {
  const doc = new LoroDoc()
  doc.import(base64ToBytes(snapshotBase64))
  return doc
}

export function exportDocSnapshotBase64(doc: LoroDoc) {
  const bytes = doc.export({ mode: 'snapshot' })
  return bytesToBase64(bytes)
}

/** Persist a clean (non-dirty) remote snapshot into the file cache. */
export function cacheLiveSnapshot(
  projectId: string,
  snapshotBase64: string,
  meta: {
    title?: string
    description?: string
    author?: string
    type?: string
    remote_updated_at?: string | null
  } = {},
) {
  const doc = importDoc(snapshotBase64)
  const index = lightEpisodeIndex(doc)
  return writeLocalSnapshotBase64(projectId, snapshotBase64, {
    ...meta,
    dirty: false,
    episode_count: index.episodes.length,
    index,
  })
}

export async function getLaperDocRuntime(projectId: string, opts: { preferWorking?: boolean; forceLive?: boolean } = {}): Promise<LaperDocRuntime> {
  ensureMigrated()
  if (!opts.forceLive) {
    const cached = runtimeCache.get(projectId)
    if (cached) {
      touchRuntime(projectId, cached)
      return cached
    }
  }

  let snapshot: string | null = null
  let source: LaperDocRuntime['source'] = 'live'

  if (!opts.forceLive) {
    // 1) dirty working copy
    if (isLocalSnapshotDirty(projectId)) {
      snapshot = readLocalSnapshotBase64(projectId)
      if (snapshot) source = 'working'
    }
    // 2) legacy app_meta working
    if (!snapshot) {
      snapshot = loadWorkingSnapshotBase64(projectId)
      if (snapshot && isLocalSnapshotDirty(projectId)) source = 'working'
    }
    // 3) clean local file cache (offline / avoid re-download)
    if (!snapshot && hasLocalSnapshot(projectId)) {
      snapshot = readLocalSnapshotBase64(projectId)
      if (snapshot) source = 'local'
    }
  }

  if (!snapshot || opts.forceLive) {
    const live = await fetchLaperLoroSnapshot(projectId)
    if (!live?.snapshot) throw new Error('未获取到剧本快照')
    snapshot = String(live.snapshot)
    source = 'live'
    const row = getScriptMasterProject(projectId)
    cacheLiveSnapshot(projectId, snapshot, {
      title: row?.title,
      description: row?.description,
      author: row?.author,
      type: row?.type,
      remote_updated_at: row?.remote_updated_at,
    })
  }

  const doc = importDoc(snapshot)
  const json = doc.toJSON() as any
  const runtime: LaperDocRuntime = {
    projectId,
    doc,
    activeEpisodeId: json?.activeEpisodeId ? String(json.activeEpisodeId) : null,
    dirty: source === 'working',
    source,
  }
  touchRuntime(projectId, runtime)
  return runtime
}

export function listEpisodeMaps(runtime: LaperDocRuntime) {
  const episodes = runtime.doc.getList('episodes')
  const items: Array<{ index: number; map: any; id: string; title: string; order: number }> = []
  for (let i = 0; i < episodes.length; i++) {
    const map = episodes.get(i) as any
    if (!map || typeof map.get !== 'function') continue
    const id = String(map.get('id') || `ep_${i + 1}`)
    const title = String(map.get('title') || `第${i + 1}集`)
    const order = Number(map.get('order') ?? i) || i
    items.push({ index: i, map, id, title, order })
  }
  return items.sort((a, b) => a.order - b.order)
}

export function findEpisode(runtime: LaperDocRuntime, episodeId: string) {
  return listEpisodeMaps(runtime).find((ep) => ep.id === episodeId) || null
}

export function getPlateChildren(episodeMap: any): any | null {
  const plate = episodeMap?.get?.('plateScript')
  if (!plate || typeof plate.get !== 'function') return null
  const children = plate.get('children')
  return children || null
}

export function nodeIdOf(node: any): string {
  if (!node || typeof node.get !== 'function') return ''
  const attrs = node.get('attributes')
  if (attrs && typeof attrs.get === 'function') return String(attrs.get('id') || '')
  const json = typeof node.toJSON === 'function' ? node.toJSON() : null
  return String(json?.attributes?.id || '')
}

export function nodeNameOf(node: any): string {
  if (!node || typeof node.get !== 'function') return ''
  return String(node.get('nodeName') || '')
}

export function nodeTextOf(node: any): string {
  if (!node || typeof node.get !== 'function') return ''
  const children = node.get('children')
  if (typeof children === 'string') return children
  if (children && typeof children.toString === 'function' && typeof children !== 'object') {
    return String(children)
  }
  const json = typeof node.toJSON === 'function' ? node.toJSON() : null
  if (typeof json?.children === 'string') return json.children
  if (Array.isArray(json?.children)) {
    return json.children.map((item: any) => {
      if (typeof item === 'string') return item
      if (item && typeof item.text === 'string') return item.text
      return ''
    }).join('')
  }
  return ''
}

export function setNodeText(node: any, text: string) {
  if (!node || typeof node.set !== 'function') throw new Error('节点不可写')
  node.set('children', String(text ?? ''))
}

export function serializeNode(node: any, index: number) {
  return {
    index,
    id: nodeIdOf(node),
    type: nodeNameOf(node),
    text: nodeTextOf(node),
  }
}

export function commitRuntime(runtime: LaperDocRuntime, meta: Record<string, unknown> = {}) {
  runtime.doc.commit()
  const snapshot = exportDocSnapshotBase64(runtime.doc)
  const index = lightEpisodeIndex(runtime.doc)
  saveWorkingSnapshotBase64(runtime.projectId, snapshot, {
    ...meta,
    episode_count: index.episodes.length,
    index,
  })
  runtime.dirty = true
  runtime.source = 'working'
  touchRuntime(runtime.projectId, runtime)
  return snapshot
}

export function scriptPayloadFromRuntime(runtime: LaperDocRuntime): LaperProjectScriptPayload {
  const snapshot = exportDocSnapshotBase64(runtime.doc)
  const parsed = parseLaperSnapshotToScript(runtime.projectId, snapshot)
  return {
    ...parsed,
    episodes: parsed.episodes.map(({ nodes: _nodes, ...ep }) => ep),
  }
}

export function scriptPayloadWithNodesFromRuntime(runtime: LaperDocRuntime): LaperProjectScriptPayload {
  const snapshot = exportDocSnapshotBase64(runtime.doc)
  return parseLaperSnapshotToScript(runtime.projectId, snapshot)
}

/** Best-effort: save a named history version on Laper so edits are recoverable there. */
export async function pushLaperHistoryVersion(projectId: string, snapshotBase64: string, name?: string) {
  const session = loadLaperWebSession()
  const authorId = session?.userId || ''
  const authorName = session?.nickname || session?.email?.split('@')[0] || 'huobao'
  try {
    return await laperLoroApi('api/v1/loro/history/save', {
      project_id: projectId,
      name: name || `编剧大师 ${new Date().toLocaleString('zh-CN', { hour12: false })}`,
      description: '由红果「编剧大师」AI 对话写入',
      author_id: authorId,
      author_name: authorName,
      frontiers: [],
      snapshot: snapshotBase64,
      version_vector: {},
    })
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export function rememberProjectMeta(item: {
  id: string
  title?: string
  description?: string
  author?: string
  type?: string
  updated_at?: string
  created_at?: string
  last_opened_at?: string
}) {
  upsertScriptMasterProject({
    id: item.id,
    title: item.title || '',
    description: item.description || '',
    author: item.author || '',
    type: item.type || 'script',
    remote_updated_at: item.updated_at || item.last_opened_at || item.created_at || null,
  })
}
