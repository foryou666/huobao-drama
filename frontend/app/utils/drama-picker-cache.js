/** 项目下拉缓存：按活跃团队隔离，切团队必须换 key / 清空 */

export function dramaPickerCacheKey(prefix, teamId) {
  const tid = teamId == null || teamId === '' ? 'none' : String(teamId)
  return `${prefix}:team:${tid}`
}

export function clearDramaPickerCaches() {
  if (typeof sessionStorage === 'undefined') return
  const prefixes = [
    'studio-image-dramas-lite-v1',
    'assets-library-dramas-lite-v1',
    'studio-video-dramas-lite-v1',
    'project-list-dramas-v2',
  ]
  try {
    const keys = []
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i)
      if (!key) continue
      if (prefixes.some((p) => key === p || key.startsWith(`${p}:`))) keys.push(key)
    }
    for (const key of keys) sessionStorage.removeItem(key)
  } catch {
    // ignore
  }
}
