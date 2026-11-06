import { Hono } from 'hono'
import { requireAdmin, type AuthVariables } from '../middleware/auth.js'
import { success, badRequest, notFound, serverError } from '../utils/response.js'
import {
  clearLaperWebSession,
  loadLaperWebSession,
  parseLaperAuthTokenInput,
  saveLaperWebSession,
  toPublicLaperSession,
} from '../services/laper-web-session.js'
import {
  LaperApiError,
  deleteLaperProject,
  fetchLaperCredits,
  fetchLaperChatMessages,
  fetchLaperLoroSnapshot,
  fetchLaperProfile,
  fetchLaperSubscription,
  getLaperProjectDetail,
  listLaperChatSessions,
  listLaperProjects,
  createLaperChatSession,
  updateLaperProject,
  validateLaperSessionConfigured,
} from '../services/laper-web-client.js'
import { loadLaperProjectScript } from '../services/laper-script.js'
import { runLaperScriptChat, bindChatSessionId, loadBoundChatSessionId } from '../services/laper-chat.js'
import { exportLaperProject } from '../services/laper-export.js'
import {
  cacheLiveSnapshot,
  clearWorkingSnapshot,
  getLaperDocRuntime,
  rememberProjectMeta,
  scriptPayloadFromRuntime,
} from '../services/laper-doc-runtime.js'
import {
  clearLocalSnapshot,
  getScriptMasterCacheStats,
  getScriptMasterProject,
  hasLocalSnapshot,
  listScriptMasterProjects,
  migrateWorkingSnapshotsFromAppMeta,
} from '../services/laper-local-store.js'
import {
  exportChatArchiveJsonl,
  getChatArchiveStats,
  importRemoteHistoryMessages,
  listChatArchiveSessions,
  readChatArchiveTurns,
} from '../services/laper-chat-archive.js'
import { getAppMeta, setAppMeta } from '../db/index.js'
import { LAPER_PROJECT_CACHE_META_KEY } from '../constants/laper-web.js'

const app = new Hono<{ Variables: AuthVariables }>()

function sseChunk(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

function handleLaperError(c: any, err: unknown) {
  if (err instanceof LaperApiError) {
    if (err.status === 404) return notFound(c, err.message)
    if (err.status >= 400 && err.status < 500) return badRequest(c, err.message)
    return serverError(c, err.message)
  }
  const message = err instanceof Error ? err.message : '编剧大师请求失败'
  return badRequest(c, message)
}

function readProjectCache() {
  const raw = getAppMeta(LAPER_PROJECT_CACHE_META_KEY)
  if (!raw?.trim()) return { synced_at: null as string | null, items: [] as any[] }
  try {
    const parsed = JSON.parse(raw)
    return {
      synced_at: parsed.synced_at ? String(parsed.synced_at) : null,
      items: Array.isArray(parsed.items) ? parsed.items : [],
    }
  } catch {
    return { synced_at: null, items: [] }
  }
}

function writeProjectCache(items: any[]) {
  const payload = {
    synced_at: new Date().toISOString(),
    items,
  }
  setAppMeta(LAPER_PROJECT_CACHE_META_KEY, JSON.stringify(payload))
  // SQLite 只记轻量元数据；正文快照走文件
  for (const item of items) {
    if (item?.id) rememberProjectMeta(item)
  }
  return payload
}

function enrichItemsWithLocalCache(items: any[]) {
  return items.map((item) => {
    const local = item?.id ? getScriptMasterProject(String(item.id)) : null
    const cached = !!(local && (local.snapshot_bytes > 0 || hasLocalSnapshot(String(item.id))))
    return {
      ...item,
      local_cached: cached,
      local_dirty: !!(local?.dirty),
      local_synced_at: local?.local_synced_at || null,
      local_snapshot_bytes: local?.snapshot_bytes || 0,
      episode_count: local?.episode_count || item.episode_count || 0,
    }
  })
}

async function cacheAllProjectSnapshots(items: any[], opts: { concurrency?: number; skipDirty?: boolean } = {}) {
  const concurrency = Math.max(1, Math.min(opts.concurrency || 2, 4))
  const skipDirty = opts.skipDirty !== false
  const results: Array<{ id: string; ok: boolean; bytes?: number; error?: string; skipped?: boolean }> = []
  let cursor = 0

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor
      cursor += 1
      const item = items[idx]
      const id = String(item?.id || '')
      if (!id) continue
      rememberProjectMeta(item)
      const existing = getScriptMasterProject(id)
      if (skipDirty && existing?.dirty) {
        results.push({ id, ok: true, skipped: true, bytes: existing.snapshot_bytes })
        continue
      }
      try {
        const live = await fetchLaperLoroSnapshot(id)
        if (!live?.snapshot) throw new Error('空快照')
        const row = cacheLiveSnapshot(id, String(live.snapshot), {
          title: item.title,
          description: item.description,
          author: item.author,
          type: item.type,
          remote_updated_at: item.updated_at || item.last_opened_at || item.created_at || null,
        })
        results.push({ id, ok: true, bytes: row.snapshot_bytes })
      } catch (err) {
        results.push({
          id,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length || 1) }, () => worker()))
  return {
    total: items.length,
    ok: results.filter((r) => r.ok && !r.skipped).length,
    skipped_dirty: results.filter((r) => r.skipped).length,
    failed: results.filter((r) => !r.ok).length,
    results,
    stats: getScriptMasterCacheStats(),
  }
}

app.get('/session', async (c) => {
  return success(c, toPublicLaperSession(loadLaperWebSession()))
})

app.put('/session', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({}))
  try {
    const parsed = parseLaperAuthTokenInput(body.token_json ?? body.tokenJson ?? body.token ?? body)
    const saved = saveLaperWebSession({
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresAt: parsed.expiresAt,
      tokenType: parsed.tokenType,
      userId: parsed.userId,
      email: parsed.email,
      nickname: null,
      updatedAt: new Date().toISOString(),
    })
    const validated = await validateLaperSessionConfigured().catch(() => null)
    return success(c, {
      ...toPublicLaperSession(loadLaperWebSession() || saved),
      valid: !!validated?.valid,
      profile: validated?.profile || null,
      credits: validated?.credits || null,
      subscription: validated?.subscription || null,
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.post('/session/validate', requireAdmin, async (c) => {
  try {
    const result = await validateLaperSessionConfigured()
    return success(c, {
      ...toPublicLaperSession(loadLaperWebSession()),
      ...result,
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.delete('/session', requireAdmin, async (c) => {
  clearLaperWebSession()
  return success(c, toPublicLaperSession(null))
})

app.get('/account', async (c) => {
  try {
    const [session, profile, credits, subscription] = await Promise.all([
      Promise.resolve(toPublicLaperSession(loadLaperWebSession())),
      fetchLaperProfile(),
      fetchLaperCredits(),
      fetchLaperSubscription(),
    ])
    return success(c, { session, profile, credits, subscription })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.get('/projects', async (c) => {
  const useCache = c.req.query('cache') === '1'
  try {
    if (!loadLaperWebSession()) {
      const cache = readProjectCache()
      return success(c, {
        source: 'cache',
        ...cache,
        items: enrichItemsWithLocalCache(cache.items),
        configured: false,
        cache_stats: getScriptMasterCacheStats(),
      })
    }
    if (useCache) {
      const cache = readProjectCache()
      if (cache.items.length) {
        return success(c, {
          source: 'cache',
          configured: true,
          ...cache,
          items: enrichItemsWithLocalCache(cache.items),
          cache_stats: getScriptMasterCacheStats(),
        })
      }
    }
    const data = await listLaperProjects(1, 100)
    const items = Array.isArray(data?.items) ? data.items : []
    const cache = writeProjectCache(items)
    return success(c, {
      source: 'live',
      configured: true,
      total: data?.total ?? items.length,
      page: data?.page ?? 1,
      page_size: data?.page_size ?? items.length,
      ...cache,
      items: enrichItemsWithLocalCache(cache.items),
      cache_stats: getScriptMasterCacheStats(),
    })
  } catch (err) {
    const cache = readProjectCache()
    if (cache.items.length) {
      return success(c, {
        source: 'cache',
        configured: !!loadLaperWebSession(),
        stale: true,
        error: err instanceof Error ? err.message : '同步失败',
        ...cache,
        items: enrichItemsWithLocalCache(cache.items),
        cache_stats: getScriptMasterCacheStats(),
      })
    }
    return handleLaperError(c, err)
  }
})

app.post('/projects/sync', async (c) => {
  try {
    const data = await listLaperProjects(1, 100)
    const items = Array.isArray(data?.items) ? data.items : []
    const cache = writeProjectCache(items)
    return success(c, {
      source: 'live',
      configured: true,
      total: data?.total ?? items.length,
      ...cache,
      items: enrichItemsWithLocalCache(cache.items),
      cache_stats: getScriptMasterCacheStats(),
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

/** 缓存全部剧本快照到本地文件（不写进 SQLite 大字段） */
app.post('/projects/cache-all', requireAdmin, async (c) => {
  try {
    const migrated = migrateWorkingSnapshotsFromAppMeta(getAppMeta, setAppMeta)
    let items: any[] = []
    if (loadLaperWebSession()) {
      const data = await listLaperProjects(1, 100)
      items = Array.isArray(data?.items) ? data.items : []
      writeProjectCache(items)
    } else {
      items = readProjectCache().items
    }
    if (!items.length) {
      const localRows = listScriptMasterProjects()
      items = localRows.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        author: r.author,
        type: r.type,
        updated_at: r.remote_updated_at,
      }))
    }
    if (!items.length) return badRequest(c, '没有可缓存的项目')
    const result = await cacheAllProjectSnapshots(items, { concurrency: 2, skipDirty: true })
    return success(c, {
      migrated_from_app_meta: migrated,
      ...result,
      items: enrichItemsWithLocalCache(items),
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.get('/cache/stats', async (c) => {
  return success(c, getScriptMasterCacheStats())
})

app.post('/cache/migrate', requireAdmin, async (c) => {
  const migrated = migrateWorkingSnapshotsFromAppMeta(getAppMeta, setAppMeta)
  return success(c, { migrated, stats: getScriptMasterCacheStats() })
})

app.get('/projects/:id', async (c) => {
  const id = c.req.param('id')
  try {
    const detail = await getLaperProjectDetail(id)
    return success(c, detail)
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.get('/projects/:id/script', async (c) => {
  const id = c.req.param('id')
  const forceLive = c.req.query('live') === '1'
  try {
    if (forceLive) {
      clearWorkingSnapshot(id)
      await getLaperDocRuntime(id, { forceLive: true })
    }
    const [detail, script] = await Promise.all([
      getLaperProjectDetail(id),
      loadLaperProjectScript(id),
    ])
    return success(c, {
      project: detail,
      chat_session_id: loadBoundChatSessionId(id),
      ...script,
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.post('/projects/:id/script/reset-working', requireAdmin, async (c) => {
  const id = c.req.param('id')
  try {
    clearWorkingSnapshot(id)
    const runtime = await getLaperDocRuntime(id, { forceLive: true })
    return success(c, {
      reset: true,
      ...scriptPayloadFromRuntime(runtime),
      source: runtime.source,
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

function extractMessageText(content: unknown): string {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const part of content) {
    if (!part || typeof part !== 'object') continue
    const p = part as any
    if (p.type === 'text' && typeof p.text === 'string') {
      parts.push(p.text)
      continue
    }
    if (typeof p.text === 'string' && !p.type) parts.push(p.text)
  }
  return parts.join('\n').trim()
}

function extractMessageActions(content: unknown): Array<{ label: string; ok: boolean }> {
  if (!Array.isArray(content)) return []
  const actions: Array<{ label: string; ok: boolean }> = []
  for (const part of content) {
    if (!part || typeof part !== 'object') continue
    const p = part as any
    if (p.type === 'tool-invocation' && p.toolInvocation) {
      const name = String(p.toolInvocation.toolName || 'tool')
      const writing = /edit_|switch_/.test(name)
      actions.push({
        label: writing ? `改稿：${name}` : name,
        ok: p.toolInvocation.state === 'result' || !!p.toolInvocation.result,
      })
      continue
    }
    if (typeof p.type === 'string' && p.type.startsWith('tool-')) {
      const name = p.type.slice(5) || 'tool'
      const writing = /edit_|switch_/.test(name)
      actions.push({
        label: writing ? `改稿：${name}` : name,
        ok: p.state === 'output-available' || p.state === 'result',
      })
    }
  }
  return actions
}

function normalizeChatMessages(raw: any[]): Array<{
  id: string
  role: string
  content: string
  actions: Array<{ label: string; ok: boolean }>
  created_at: string | null
}> {
  const out: Array<{
    id: string
    role: string
    content: string
    actions: Array<{ label: string; ok: boolean }>
    created_at: string | null
  }> = []
  for (const msg of raw || []) {
    if (!msg || typeof msg !== 'object') continue
    const role = String(msg.role || '')
    if (role !== 'user' && role !== 'assistant') continue
    const content = extractMessageText(msg.content)
    const actions = role === 'assistant' ? extractMessageActions(msg.content) : []
    // skip pure tool-only assistant bubbles with no visible text unless they mutated
    if (!content && !actions.length) continue
    out.push({
      id: String(msg.id || msg.client_id || `${role}-${out.length}`),
      role,
      content: content || (actions.length ? '（已调用工具）' : ''),
      actions,
      created_at: msg.created_at ? String(msg.created_at) : null,
    })
  }
  return out
}

app.get('/projects/:id/chat/sessions', async (c) => {
  const id = c.req.param('id')
  try {
    const data = await listLaperChatSessions(id, 1, 50)
    const items = Array.isArray((data as any)?.items) ? (data as any).items : []
    return success(c, {
      bound_session_id: loadBoundChatSessionId(id),
      total: (data as any)?.total ?? items.length,
      page: (data as any)?.page ?? 1,
      page_size: (data as any)?.page_size ?? items.length,
      items: items.map((item: any) => ({
        id: String(item.id),
        title: String(item.title || '未命名会话'),
        msg_count: Number(item.msg_count) || 0,
        updated_at: item.updated_at ? String(item.updated_at) : null,
        model: item.model ? String(item.model) : '',
      })),
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.post('/projects/:id/chat/sessions', async (c) => {
  const id = c.req.param('id')
  try {
    const created = await createLaperChatSession(id)
    const sessionId = created?.session?.id
    if (sessionId) bindChatSessionId(id, sessionId)
    return success(c, created)
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.put('/projects/:id/chat/sessions/current', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  const sessionId = String(body.session_id || body.sessionId || '').trim()
  if (!sessionId) return badRequest(c, '缺少 session_id')
  bindChatSessionId(id, sessionId)
  return success(c, { project_id: id, session_id: sessionId })
})

app.get('/projects/:id/chat/messages', async (c) => {
  const id = c.req.param('id')
  const sessionId = String(c.req.query('session_id') || c.req.query('sessionId') || '').trim()
    || loadBoundChatSessionId(id)
    || ''
  if (!sessionId) {
    return success(c, {
      session_id: null,
      session: null,
      messages: [],
      has_more: false,
      next_before: null,
    })
  }
  try {
    const data = await fetchLaperChatMessages(sessionId, Number(c.req.query('limit') || 80) || 80, String(c.req.query('before') || ''))
    const raw = Array.isArray((data as any)?.messages) ? (data as any).messages : []
    // 补齐旧会话到本地训练归档（已有 turns 则跳过）
    try {
      importRemoteHistoryMessages({
        projectId: id,
        sessionId,
        messages: raw.map((m: any) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          created_at: m.created_at,
        })),
      })
    } catch (err) {
      console.error('[script-master] import remote history failed', err)
    }
    return success(c, {
      session_id: sessionId,
      session: (data as any)?.session || null,
      messages: normalizeChatMessages(raw),
      has_more: !!(data as any)?.has_more,
      next_before: (data as any)?.next_before || null,
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

/** 本地对话轨迹：训练语料索引 / 导出（JSONL 文件，SQLite 仅索引） */
app.get('/archive/stats', async (c) => {
  return success(c, {
    ...getChatArchiveStats(),
    snapshot_cache: getScriptMasterCacheStats(),
  })
})

app.get('/projects/:id/archive/sessions', async (c) => {
  const id = c.req.param('id')
  return success(c, {
    project_id: id,
    items: listChatArchiveSessions(id),
  })
})

app.get('/projects/:id/archive/turns', async (c) => {
  const id = c.req.param('id')
  const sessionId = String(c.req.query('session_id') || c.req.query('sessionId') || '').trim()
  if (!sessionId) return badRequest(c, '缺少 session_id')
  const limit = Math.min(5000, Math.max(1, Number(c.req.query('limit') || 500) || 500))
  return success(c, {
    project_id: id,
    session_id: sessionId,
    turns: readChatArchiveTurns(id, sessionId, limit),
  })
})

app.get('/archive/export', requireAdmin, async (c) => {
  const projectId = String(c.req.query('project_id') || c.req.query('projectId') || '').trim() || undefined
  const sessionId = String(c.req.query('session_id') || c.req.query('sessionId') || '').trim() || undefined
  const limitPerSession = Math.min(20000, Math.max(1, Number(c.req.query('limit') || 5000) || 5000))
  const exported = exportChatArchiveJsonl({ projectId, sessionId, limitPerSession })
  const download = String(c.req.query('download') || '') === '1'
  if (download) {
    const name = [
      'script-master-chat',
      projectId || 'all',
      sessionId || 'sessions',
      new Date().toISOString().slice(0, 10),
    ].join('_') + '.jsonl'
    return new Response(exported.jsonl, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Content-Disposition': `attachment; filename="${name}"`,
        'X-Archive-Turns': String(exported.turns),
        'X-Archive-Sessions': String(exported.sessions),
      },
    })
  }
  return success(c, exported)
})

app.post('/projects/:id/archive/import-history', requireAdmin, async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  const sessionId = String(body.session_id || body.sessionId || '').trim()
    || loadBoundChatSessionId(id)
    || ''
  if (!sessionId) return badRequest(c, '缺少 session_id')
  try {
    const data = await fetchLaperChatMessages(sessionId, Number(body.limit || 200) || 200, '')
    const raw = Array.isArray((data as any)?.messages) ? (data as any).messages : []
    const result = importRemoteHistoryMessages({
      projectId: id,
      sessionId,
      messages: raw.map((m: any) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        created_at: m.created_at,
      })),
      force: !!body.force,
    })
    return success(c, {
      project_id: id,
      session_id: sessionId,
      ...result,
      stats: getChatArchiveStats(),
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.post('/projects/:id/chat/stream', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  const message = String(body.message || body.text || '').trim()
  if (!message) return badRequest(c, '请输入对话内容')

  const encoder = new TextEncoder()
  return new Response(new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(sseChunk(event, data)))
      }
      try {
        const result = await runLaperScriptChat({
          projectId: id,
          message,
          sessionId: body.session_id || body.sessionId || null,
          episodeId: body.episode_id || body.episodeId || null,
          signal: c.req.raw.signal,
          handlers: {
            onDelta: (text) => send('delta', { text }),
            onTool: (name, phase) => send('tool', { name, phase }),
            onScript: (payload) => send('script', payload),
            onStatus: (status) => send('status', { message: status }),
          },
        })
        send('done', {
          session_id: result.session_id,
          text: result.text,
          tools: result.tools,
          mutated: result.mutated,
          script: result.script,
        })
      } catch (err: any) {
        console.error('[script-master] chat/stream failed', id, err?.message || err)
        send('error', { message: err?.message || '对话失败' })
      } finally {
        controller.close()
      }
    },
  }), {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
})

app.post('/projects/:id/export', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  try {
    const episodeIds = Array.isArray(body.episode_ids)
      ? body.episode_ids.map(String)
      : (Array.isArray(body.episodeIds) ? body.episodeIds.map(String) : null)
    const result = await exportLaperProject({
      projectId: id,
      target: body.target === 'outline' ? 'outline' : 'script',
      style: body.style === 'hollywood' ? 'hollywood' : 'asian',
      format: body.format === 'docx' || body.format === 'fdx' ? body.format : 'txt',
      episodeIds,
      includeSceneNumbers: body.include_scene_numbers !== false && body.includeSceneNumbers !== false,
    })
    const asciiName = result.filename.replace(/[^\x20-\x7E]/g, '_')
    return new Response(new Uint8Array(result.buffer), {
      headers: {
        'Content-Type': result.mime,
        'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(result.filename)}`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.put('/projects/:id', requireAdmin, async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  try {
    const updated = await updateLaperProject({
      project_id: id,
      title: body.title != null ? String(body.title) : undefined,
      description: body.description != null ? String(body.description) : undefined,
      access_mode: body.access_mode != null ? String(body.access_mode) : undefined,
    })
    const cache = readProjectCache()
    const items = cache.items.map((item: any) => (item.id === id ? { ...item, ...updated } : item))
    writeProjectCache(items)
    return success(c, updated)
  } catch (err) {
    return handleLaperError(c, err)
  }
})

app.delete('/projects/:id', requireAdmin, async (c) => {
  const id = c.req.param('id')
  try {
    await deleteLaperProject(id)
    const cache = readProjectCache()
    writeProjectCache(cache.items.filter((item: any) => item.id !== id))
    clearWorkingSnapshot(id)
    clearLocalSnapshot(id)
    return success(c, { id, deleted: true })
  } catch (err) {
    return handleLaperError(c, err)
  }
})

export default app
