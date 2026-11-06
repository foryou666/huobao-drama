import { getStoredUser } from './auth-token.js'

function storageKey(scope, dramaId) {
  const userId = getStoredUser()?.id
  const drama = String(dramaId || '').trim()
  if (!userId || !drama) return null
  return `hg_studio_episode:${userId}:${scope || 'video'}:${drama}`
}

export function getLastStudioEpisodeNumber(scope, dramaId) {
  const key = storageKey(scope, dramaId)
  if (!key || typeof localStorage === 'undefined') return null
  const raw = String(localStorage.getItem(key) || '').trim()
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null
}

export function setLastStudioEpisodeNumber(scope, dramaId, episodeNumber) {
  const key = storageKey(scope, dramaId)
  if (!key || typeof localStorage === 'undefined') return
  const n = Number(episodeNumber)
  if (Number.isFinite(n) && n > 0) {
    localStorage.setItem(key, String(Math.floor(n)))
  } else {
    localStorage.removeItem(key)
  }
}

export function resolveStudioEpisodeNumber({
  scope = 'video',
  dramaId = '',
  episodes = [],
  current = null,
  fallback = null,
} = {}) {
  const list = Array.isArray(episodes) ? episodes : []
  if (!list.length) return fallback
  const cur = Number(current)
  if (Number.isFinite(cur) && cur > 0 && list.some(ep => Number(ep.episode_number ?? ep.episodeNumber) === Math.floor(cur))) {
    return Math.floor(cur)
  }
  const saved = getLastStudioEpisodeNumber(scope, dramaId)
  if (saved != null && list.some(ep => Number(ep.episode_number ?? ep.episodeNumber) === saved)) {
    return saved
  }
  const first = Number(list[0]?.episode_number ?? list[0]?.episodeNumber)
  return Number.isFinite(first) && first > 0 ? first : fallback
}

export function findEpisodeByNumber(episodes, episodeNumber) {
  const n = Number(episodeNumber)
  if (!Number.isFinite(n) || n <= 0) return null
  return (episodes || []).find(ep => Number(ep.episode_number ?? ep.episodeNumber) === Math.floor(n)) || null
}

export function findEpisodeById(episodes, episodeId) {
  const id = Number(episodeId)
  if (!Number.isFinite(id) || id <= 0) return null
  return (episodes || []).find(ep => Number(ep.id) === id) || null
}

/** 只接受当前项目分集列表里的集，避免沿用上一个项目的 episode_id */
export function pickEpisodeForDrama(episodes, { episodeId, episodeNumber } = {}) {
  const byId = findEpisodeById(episodes, episodeId)
  if (byId) return byId
  return findEpisodeByNumber(episodes, episodeNumber)
}
