import { getStoredUser } from './auth-token.js'

export const STUDIO_IMAGE_RESOLUTION_OPTIONS = ['1k', '2k']
/** 含 Image 2.6 Sunburst 可选的 4K，用于记忆上次选择 */
export const STUDIO_IMAGE_RESOLUTION_STORAGE_OPTIONS = ['1k', '2k', '4k', '1.5k']
export const STUDIO_IMAGE_RESOLUTION_DEFAULT = '1k'

export const STUDIO_IMAGE_RESOLUTION_CREDIT_FALLBACK = {
  '1k': 15,
  '2k': 15,
  '4k': 30,
}

function storageKey() {
  const userId = getStoredUser()?.id
  if (!userId) return null
  return `hg_studio_image_resolution:${userId}`
}

export function getLastStudioImageResolution() {
  const key = storageKey()
  if (!key || typeof localStorage === 'undefined') return ''
  return String(localStorage.getItem(key) || '').trim().toLowerCase()
}

export function setLastStudioImageResolution(resolution) {
  const key = storageKey()
  if (!key || typeof localStorage === 'undefined') return
  const value = String(resolution || '').trim().toLowerCase()
  if (value && STUDIO_IMAGE_RESOLUTION_STORAGE_OPTIONS.includes(value)) {
    localStorage.setItem(key, value)
  } else {
    localStorage.removeItem(key)
  }
}

export function resolveStudioImageResolution(allowed = STUDIO_IMAGE_RESOLUTION_OPTIONS) {
  const list = (Array.isArray(allowed) ? allowed : STUDIO_IMAGE_RESOLUTION_OPTIONS)
    .map(item => String(item || '').trim().toLowerCase())
    .filter(Boolean)
  const options = list.length ? list : [...STUDIO_IMAGE_RESOLUTION_OPTIONS]
  const saved = getLastStudioImageResolution()
  if (saved && options.includes(saved)) return saved
  if (options.includes(STUDIO_IMAGE_RESOLUTION_DEFAULT)) return STUDIO_IMAGE_RESOLUTION_DEFAULT
  return options[0]
}

export function resolutionFromImageItem(item) {
  const fromQuality = String(item?.quality || item?.resolution || '').trim().toLowerCase()
  if (STUDIO_IMAGE_RESOLUTION_STORAGE_OPTIONS.includes(fromQuality)) return fromQuality
  return resolveStudioImageResolution()
}
