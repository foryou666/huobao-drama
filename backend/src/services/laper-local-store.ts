/**
 * 编剧大师本地缓存：
 * - SQLite 只存轻量索引（路径、字节数、时间戳）
 * - 大体积 Loro 快照以 gzip 二进制落在 data/static/script-master/
 * - 不把 base64 快照塞进 app_meta，避免撑爆主库
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { gzipSync, gunzipSync } from 'zlib'
import { sqlite } from '../db/index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_ROOT = process.env.STORAGE_PATH || path.resolve(__dirname, '../../../data/static')
const ROOT_DIR = path.join(STORAGE_ROOT, 'script-master')

/** 内存中最多常驻的 Loro 运行时份数，超出按 LRU 淘汰 */
export const SCRIPT_MASTER_RUNTIME_LIMIT = 3
/** 每个项目最多保留的快照份数：current + 1 个 .bak */
export const SCRIPT_MASTER_SNAPSHOT_KEEP = 2

export type ScriptMasterProjectRow = {
  id: string
  title: string
  description: string
  author: string
  type: string
  remote_updated_at: string | null
  local_synced_at: string | null
  snapshot_relpath: string | null
  snapshot_bytes: number
  episode_count: number
  dirty: number
  chat_session_id: string | null
  created_at: string
  updated_at: string
}

function nowIso() {
  return new Date().toISOString()
}

function projectDir(projectId: string) {
  return path.join(ROOT_DIR, projectId)
}

function snapshotPath(projectId: string) {
  return path.join(projectDir(projectId), 'snapshot.loro.gz')
}

function snapshotBakPath(projectId: string) {
  return path.join(projectDir(projectId), 'snapshot.loro.gz.bak')
}

function indexPath(projectId: string) {
  return path.join(projectDir(projectId), 'index.json')
}

export function toStaticRelPath(projectId: string) {
  return `static/script-master/${projectId}/snapshot.loro.gz`
}

export function ensureProjectDir(projectId: string) {
  fs.mkdirSync(projectDir(projectId), { recursive: true })
}

export function upsertScriptMasterProject(row: Partial<ScriptMasterProjectRow> & { id: string }) {
  const existing = getScriptMasterProject(row.id)
  const ts = nowIso()
  if (!existing) {
    sqlite.prepare(`
      INSERT INTO script_master_projects (
        id, title, description, author, type,
        remote_updated_at, local_synced_at, snapshot_relpath, snapshot_bytes,
        episode_count, dirty, chat_session_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      row.id,
      row.title || '',
      row.description || '',
      row.author || '',
      row.type || 'script',
      row.remote_updated_at || null,
      row.local_synced_at || null,
      row.snapshot_relpath || null,
      row.snapshot_bytes || 0,
      row.episode_count || 0,
      row.dirty ? 1 : 0,
      row.chat_session_id || null,
      ts,
      ts,
    )
    return getScriptMasterProject(row.id)!
  }
  sqlite.prepare(`
    UPDATE script_master_projects SET
      title = ?,
      description = ?,
      author = ?,
      type = ?,
      remote_updated_at = ?,
      local_synced_at = ?,
      snapshot_relpath = ?,
      snapshot_bytes = ?,
      episode_count = ?,
      dirty = ?,
      chat_session_id = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    row.title ?? existing.title,
    row.description ?? existing.description,
    row.author ?? existing.author,
    row.type ?? existing.type,
    row.remote_updated_at !== undefined ? row.remote_updated_at : existing.remote_updated_at,
    row.local_synced_at !== undefined ? row.local_synced_at : existing.local_synced_at,
    row.snapshot_relpath !== undefined ? row.snapshot_relpath : existing.snapshot_relpath,
    row.snapshot_bytes !== undefined ? row.snapshot_bytes : existing.snapshot_bytes,
    row.episode_count !== undefined ? row.episode_count : existing.episode_count,
    row.dirty !== undefined ? (Number(row.dirty) ? 1 : 0) : existing.dirty,
    row.chat_session_id !== undefined ? row.chat_session_id : existing.chat_session_id,
    ts,
    row.id,
  )
  return getScriptMasterProject(row.id)!
}

export function getScriptMasterProject(id: string): ScriptMasterProjectRow | null {
  return (sqlite.prepare('SELECT * FROM script_master_projects WHERE id = ?').get(id) as ScriptMasterProjectRow | undefined) || null
}

export function listScriptMasterProjects(): ScriptMasterProjectRow[] {
  return sqlite.prepare('SELECT * FROM script_master_projects ORDER BY COALESCE(remote_updated_at, updated_at) DESC').all() as ScriptMasterProjectRow[]
}

export function setScriptMasterChatSession(projectId: string, sessionId: string | null) {
  upsertScriptMasterProject({ id: projectId, chat_session_id: sessionId })
}

/** 写入快照：gzip 二进制文件；SQLite 只记路径与大小 */
export function writeLocalSnapshot(
  projectId: string,
  snapshotBytes: Buffer | Uint8Array,
  meta: {
    title?: string
    description?: string
    author?: string
    type?: string
    remote_updated_at?: string | null
    episode_count?: number
    dirty?: boolean
    index?: unknown
    chat_session_id?: string | null
  } = {},
) {
  ensureProjectDir(projectId)
  const raw = Buffer.from(snapshotBytes)
  const gz = gzipSync(raw, { level: 6 })
  const dest = snapshotPath(projectId)
  // 保留一份 bak，便于回滚；再多就不留，控制磁盘
  if (fs.existsSync(dest)) {
    try {
      fs.copyFileSync(dest, snapshotBakPath(projectId))
    } catch { /* ignore */ }
  }
  fs.writeFileSync(dest, gz)
  if (meta.index != null) {
    // 轻量索引：仅分集标题/字数摘要，禁止塞整集正文
    fs.writeFileSync(indexPath(projectId), JSON.stringify(meta.index))
  }
  return upsertScriptMasterProject({
    id: projectId,
    title: meta.title,
    description: meta.description,
    author: meta.author,
    type: meta.type,
    remote_updated_at: meta.remote_updated_at,
    local_synced_at: nowIso(),
    snapshot_relpath: toStaticRelPath(projectId),
    snapshot_bytes: gz.length,
    episode_count: meta.episode_count || 0,
    dirty: meta.dirty ? 1 : 0,
    chat_session_id: meta.chat_session_id,
  })
}

export function writeLocalSnapshotBase64(projectId: string, snapshotBase64: string, meta: Parameters<typeof writeLocalSnapshot>[2] = {}) {
  return writeLocalSnapshot(projectId, Buffer.from(snapshotBase64, 'base64'), meta)
}

export function readLocalSnapshotBytes(projectId: string): Buffer | null {
  const file = snapshotPath(projectId)
  if (!fs.existsSync(file)) return null
  try {
    const gz = fs.readFileSync(file)
    return gunzipSync(gz)
  } catch {
    return null
  }
}

export function readLocalSnapshotBase64(projectId: string): string | null {
  const bytes = readLocalSnapshotBytes(projectId)
  return bytes ? bytes.toString('base64') : null
}

export function hasLocalSnapshot(projectId: string) {
  return fs.existsSync(snapshotPath(projectId))
}

export function isLocalSnapshotDirty(projectId: string) {
  const row = getScriptMasterProject(projectId)
  return !!(row && row.dirty && hasLocalSnapshot(projectId))
}

export function clearLocalSnapshot(projectId: string, opts: { keepRow?: boolean } = {}) {
  for (const p of [snapshotPath(projectId), snapshotBakPath(projectId), indexPath(projectId)]) {
    try { if (fs.existsSync(p)) fs.unlinkSync(p) } catch { /* ignore */ }
  }
  if (!opts.keepRow) {
    sqlite.prepare('DELETE FROM script_master_projects WHERE id = ?').run(projectId)
  } else {
    upsertScriptMasterProject({
      id: projectId,
      snapshot_relpath: null,
      snapshot_bytes: 0,
      dirty: 0,
      local_synced_at: null,
    })
  }
}

export function getScriptMasterCacheStats() {
  const rows = listScriptMasterProjects()
  let fileBytes = 0
  let fileCount = 0
  if (fs.existsSync(ROOT_DIR)) {
    const walk = (dir: string) => {
      for (const name of fs.readdirSync(dir)) {
        const p = path.join(dir, name)
        const st = fs.statSync(p)
        if (st.isDirectory()) walk(p)
        else {
          fileBytes += st.size
          fileCount += 1
        }
      }
    }
    walk(ROOT_DIR)
  }
  return {
    project_count: rows.length,
    cached_snapshot_count: rows.filter((r) => r.snapshot_bytes > 0 || hasLocalSnapshot(r.id)).length,
    dirty_count: rows.filter((r) => r.dirty).length,
    db_index_rows: rows.length,
    files_count: fileCount,
    files_bytes: fileBytes,
    files_bytes_human: formatBytes(fileBytes),
    root: 'static/script-master',
    policy: {
      snapshot_keep: SCRIPT_MASTER_SNAPSHOT_KEEP,
      runtime_memory_limit: SCRIPT_MASTER_RUNTIME_LIMIT,
      store: 'files+gzip; sqlite metadata only',
    },
  }
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

/** 把历史塞在 app_meta 里的 base64 working snapshot 迁到文件 */
export function migrateWorkingSnapshotsFromAppMeta(
  getAppMeta: (k: string) => string | null,
  setAppMeta: (k: string, v: string) => void,
) {
  const prefix = 'laper_working_snapshot:'
  const ids = new Set<string>()
  for (const row of listScriptMasterProjects()) ids.add(row.id)
  try {
    const cacheRaw = getAppMeta('laper_project_cache')
    if (cacheRaw) {
      const parsed = JSON.parse(cacheRaw)
      for (const item of parsed?.items || []) {
        if (item?.id) ids.add(String(item.id))
      }
    }
  } catch { /* ignore */ }

  let migrated = 0
  for (const id of ids) {
    const raw = getAppMeta(`${prefix}${id}`)
    if (!raw?.trim()) continue
    try {
      const parsed = JSON.parse(raw)
      const snap = String(parsed.snapshot || '').trim()
      if (!snap) {
        setAppMeta(`${prefix}${id}`, '')
        continue
      }
      if (!hasLocalSnapshot(id)) {
        writeLocalSnapshotBase64(id, snap, {
          dirty: true,
          title: parsed.title,
          episode_count: Number(parsed.episode_count) || 0,
        })
        migrated += 1
      }
      setAppMeta(`${prefix}${id}`, '')
    } catch { /* ignore */ }
  }
  return migrated
}
