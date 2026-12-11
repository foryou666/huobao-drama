export function yuan(cents) {
  const value = Number(cents || 0) / 100
  return value.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

export function labelOf(list, id) {
  return (list || []).find((item) => item.id === id)?.label || id || '—'
}

export function sharePercent(bps) {
  return `${(Number(bps || 0) / 100).toFixed(Number(bps || 0) % 100 ? 2 : 0)}%`
}

/** 卡片大字：有预估额显示金额，分成项目显示比例；示意单可带 showcase_price */
export function headline(project) {
  if (project.showcase_price) {
    return {
      label: project.showcase_price.label || '项目报价',
      value: project.showcase_price.value,
      unit: project.showcase_price.unit || '',
    }
  }
  if (project.mode === 'share') {
    return {
      label: project.share_basis === 'revenue' ? '流水分成' : '利润分成',
      value: sharePercent(project.share_bps),
      unit: '归承制方',
    }
  }
  return { label: '预计项目额', value: `¥${yuan(project.estimate_cents)}`, unit: '/ 项目' }
}

export function priceLine(project) {
  if (project.mode === 'guarantee') {
    return `保底 ¥${yuan(project.unit_price_cents)} / ${project.price_unit === 'minute' ? '分钟' : '集'}`
  }
  if (project.mode === 'per_episode') return `每集 ¥${yuan(project.unit_price_cents)}，验收一集结一集`
  if (project.mode === 'one_off') return `总价 ¥${yuan(project.total_price_cents)}，交付后一次结清`
  return `${project.share_basis === 'revenue' ? '流水' : '利润'}分成 ${sharePercent(project.share_bps)}，按月入账`
}

export function durationLabel(seconds) {
  const s = Number(seconds || 0)
  if (s < 60) return `${s} 秒`
  const m = Math.floor(s / 60)
  const rest = s % 60
  return rest ? `${m} 分 ${rest} 秒` : `${m} 分钟`
}

export function scaleLabel(project) {
  return `${project.total_episodes} 集 × ${durationLabel(project.episode_seconds)}`
}

export function deadlineLabel(project) {
  if (project.status !== 'open') return ''
  if (!project.apply_deadline) return '长期招募'
  if (project.deadline_passed) return '报名已截止'
  const end = Date.parse(`${project.apply_deadline}T23:59:59+08:00`)
  const hours = Math.floor((end - Date.now()) / 3600000)
  if (hours < 48) return `${Math.max(hours, 1)} 小时后截止`
  return `${Math.floor(hours / 24)} 天后截止`
}

export function formatTime(value) {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 16)
}

export function formatDate(value) {
  if (!value) return '—'
  return String(value).slice(0, 10)
}

export function readVideoDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    const done = (value) => {
      URL.revokeObjectURL(url)
      resolve(value)
    }
    video.onloadedmetadata = () => done(Number.isFinite(video.duration) ? Math.round(video.duration) : 0)
    video.onerror = () => done(0)
    video.src = url
  })
}
