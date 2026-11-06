import { getStoredUser } from './auth-token.js'

function storageKey(scope) {
  const userId = getStoredUser()?.id
  if (!userId) return null
  return `hg_studio_prompt_memory:${userId}:${scope || 'video-studio-new'}`
}

/** 默认关闭：刷新后输入框空白。勾选后才记住。 */
export function getStudioPromptMemoryEnabled(scope = 'video-studio-new') {
  const key = storageKey(scope)
  if (!key || typeof localStorage === 'undefined') return false
  return localStorage.getItem(key) === '1'
}

export function setStudioPromptMemoryEnabled(scope, enabled) {
  const key = storageKey(scope)
  if (!key || typeof localStorage === 'undefined') return
  localStorage.setItem(key, enabled ? '1' : '0')
}
