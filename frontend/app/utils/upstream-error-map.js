/** 登录后缓存的启用规则，供用户侧 sanitize 二次对齐 */

let cachedMaps = []

export function setActiveUpstreamErrorMaps(items) {
  cachedMaps = Array.isArray(items) ? items.filter(row => row && row.match_text && row.user_message) : []
}

export function getActiveUpstreamErrorMaps() {
  return cachedMaps
}

export function ruleMatchesUpstreamError(message, rule) {
  const text = String(message || '')
  if (!text) return false
  const needle = String(rule?.match_text || '').trim()
  if (!needle) return false
  const code = String(rule?.error_code || '').trim()
  if (code && !text.toLowerCase().includes(code.toLowerCase())) return false
  const mode = String(rule?.match_mode || 'contains')
  if (mode === 'exact') return text.trim().toLowerCase() === needle.toLowerCase()
  if (mode === 'regex') {
    try {
      return new RegExp(needle, 'i').test(text)
    } catch {
      return false
    }
  }
  return text.toLowerCase().includes(needle.toLowerCase())
}

export function matchUpstreamErrorMap(message, rules = cachedMaps) {
  const text = String(message || '').trim()
  if (!text) return null
  const list = Array.isArray(rules) ? rules : []
  for (const rule of list) {
    if (ruleMatchesUpstreamError(text, rule)) {
      const userMessage = String(rule.user_message || '').trim()
      if (userMessage) return { userMessage, rule }
    }
  }
  return null
}

export async function refreshActiveUpstreamErrorMaps() {
  try {
    const { upstreamErrorMapAPI } = await import('~/composables/useApi')
    const data = await upstreamErrorMapAPI.active()
    setActiveUpstreamErrorMaps(data?.items || [])
  } catch {
    setActiveUpstreamErrorMaps([])
  }
}
