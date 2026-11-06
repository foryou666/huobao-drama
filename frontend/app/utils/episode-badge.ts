/** 重生时旧切挂在 >=900 的备用集，不当正片集数展示。 */
export function isBackupEpisodeNumber(value) {
  const n = Number(value)
  return Number.isFinite(n) && n >= 900
}

export function episodeNumberTag(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n >= 900) return '备用'
  return `第${n}集`
}

export function visibleProductionEpisodes(episodes) {
  return (episodes || []).filter((ep) => {
    const n = Number(ep?.episode_number ?? ep?.episodeNumber)
    return Number.isFinite(n) && n > 0 && n < 900
  })
}
