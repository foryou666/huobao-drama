import { dramaAPI } from '~/composables/useApi'
import { prefetchLedgerMedia, seedMediaUrlCacheFromLedgerItems } from '~/utils/media-url.js'
import { dramaPickerCacheKey } from '~/utils/drama-picker-cache.js'
import { getActiveTeamId } from '~/utils/team-context'

export const VIDEO_DRAMA_CACHE_KEY = 'studio-video-dramas-lite-v1'

export function buildVideoLedgerCacheKey(prefix, parts = []) {
  const teamPart = `team:${getActiveTeamId() ?? 'none'}`
  return `${prefix}:${teamPart}:${parts.map(p => String(p ?? '')).join(':')}`
}

export function restoreVideoLedgerCache(key) {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed.items)) return null
    return parsed
  } catch {
    return null
  }
}

export function persistVideoLedgerCache(key, { items, stats, pagination }) {
  try {
    sessionStorage.setItem(key, JSON.stringify({
      items,
      stats,
      pagination,
      savedAt: Date.now(),
    }))
  } catch {
    // ignore quota / private mode
  }
}

export async function loadDramaEpisodesLite(dramaId) {
  const id = Number(dramaId)
  if (!Number.isFinite(id) || id <= 0) return []
  const data = await dramaAPI.get(id, { workbench: true })
  return (data?.episodes || [])
    .map(ep => ({
      id: ep.id,
      episode_number: Number(ep.episode_number ?? ep.episodeNumber),
      title: ep.title || '',
    }))
    .filter(ep => Number.isFinite(ep.episode_number))
    .sort((a, b) => a.episode_number - b.episode_number)
}

export async function loadVideoDramasLite(dramasRef) {
  const cacheKey = dramaPickerCacheKey(VIDEO_DRAMA_CACHE_KEY, getActiveTeamId())
  try {
    const raw = sessionStorage.getItem(cacheKey)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed.items) && parsed.items.length) {
        dramasRef.value = parsed.items
      }
    }
  } catch {
    // ignore
  }
  try {
    const res = await dramaAPI.listLite({ pageSize: 200 })
    dramasRef.value = res?.items ?? (Array.isArray(res) ? res : [])
    sessionStorage.setItem(cacheKey, JSON.stringify({
      items: dramasRef.value,
      savedAt: Date.now(),
    }))
  } catch {
    // keep cached dramas
  }
}

export function finalizeVideoLedgerItems(nextItems) {
  seedMediaUrlCacheFromLedgerItems(nextItems)
  prefetchLedgerMedia(nextItems)
}

export const STUDIO_SUBMIT_GRACE_SEC = 15

export function isInSubmitGrace(item) {
  const raw = item?.submit_after_at || item?.submitAfterAt
  if (!raw) return false
  const ts = Date.parse(raw)
  return Number.isFinite(ts) && ts > Date.now()
}

/** 犹豫期内或未提交上游时可取消 */
export function canCancelStudioVideo(item) {
  if (!item?.id) return false
  if (isInSubmitGrace(item)) return true
  const status = String(item?.status || '')
  if (status === 'pending' || status === 'queued') return true
  if ((status === 'processing' || status === 'running') && !(item?.task_id || item?.taskId)) return true
  return false
}

export function prependVideoLedgerItem(itemsRef, item) {
  if (!item?.id || !itemsRef) return
  if (itemsRef.value.some(row => row.id === item.id)) return
  itemsRef.value = [item, ...itemsRef.value]
}

export function needsVideoLocalRepair(item) {
  if (!item || item.status !== 'completed') return false
  return !String(item.local_path || item.localPath || '').trim()
}

export async function repairVideoLocalIfNeeded(item, { refresh, normalizeItem = row => row } = {}) {
  if (!needsVideoLocalRepair(item) || typeof refresh !== 'function') return null
  try {
    const row = await refresh(item.id)
    if (!row) return null
    return normalizeItem(row)
  } catch {
    return null
  }
}
