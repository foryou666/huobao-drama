/** 剧本助手本地缓存：按用户隔离会话列表与消息（禁止 userId=0 读写，避免未登录态串缓存） */

function validUserId(userId) {
  const id = Number(userId)
  return Number.isFinite(id) && id > 0 ? id : 0
}

function storageKey(userId, suffix) {
  const id = validUserId(userId)
  if (!id) return null
  return `sa-cache:u${id}:${suffix}`
}

export function readSaActiveThreadId(userId) {
  const key = storageKey(userId, 'active-thread')
  if (!key) return null
  try {
    const raw = localStorage.getItem(key)
    const id = Number(raw)
    return Number.isFinite(id) && id > 0 ? id : null
  } catch {
    return null
  }
}

export function writeSaActiveThreadId(userId, threadId) {
  const key = storageKey(userId, 'active-thread')
  if (!key) return
  try {
    if (threadId == null) localStorage.removeItem(key)
    else localStorage.setItem(key, String(threadId))
  } catch {
    // ignore
  }
}

export function readSaThreadsCache(userId) {
  const key = storageKey(userId, 'threads')
  if (!key) return null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed?.items) ? parsed.items : null
  } catch {
    return null
  }
}

export function writeSaThreadsCache(userId, items) {
  const key = storageKey(userId, 'threads')
  if (!key) return
  try {
    localStorage.setItem(key, JSON.stringify({
      items: Array.isArray(items) ? items : [],
      savedAt: Date.now(),
    }))
  } catch {
    // ignore
  }
}

export function readSaMessagesCache(userId, threadId) {
  if (!threadId) return null
  const key = storageKey(userId, `messages:${threadId}`)
  if (!key) return null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed?.items)) return null
    return parsed
  } catch {
    return null
  }
}

export function writeSaMessagesCache(userId, threadId, payload) {
  if (!threadId) return
  const key = storageKey(userId, `messages:${threadId}`)
  if (!key) return
  try {
    localStorage.setItem(key, JSON.stringify({
      thread_id: threadId,
      title: payload?.title || '对话',
      items: Array.isArray(payload?.items) ? payload.items : [],
      savedAt: Date.now(),
    }))
  } catch {
    // ignore
  }
}

export function removeSaMessagesCache(userId, threadId) {
  const key = storageKey(userId, `messages:${threadId}`)
  if (!key) return
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore
  }
}
