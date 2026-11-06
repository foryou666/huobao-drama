export function formatUpstreamMoney(value: unknown) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

export function formatUpstreamCost(cost: unknown, unit?: string | null) {
  if (cost == null || cost === '') return '—'
  const n = Number(cost)
  if (!Number.isFinite(n)) return '—'
  const suffix = unit || ''
  if (suffix === '元') return `${formatUpstreamMoney(n)} 元`
  if (suffix === '积分') return `${n} 积分`
  return `${n}${suffix ? ` ${suffix}` : ''}`
}

export function formatUpstreamTime(value: unknown) {
  const raw = String(value || '').trim()
  if (!raw) return '—'
  const d = new Date(raw.includes('T') || raw.includes('Z') || raw.includes('+') ? raw : `${raw.replace(' ', 'T')}Z`)
  if (Number.isNaN(d.getTime())) return raw.slice(0, 19)
  return d.toLocaleString('zh-CN', { hour12: false })
}

export function shortTaskId(value: unknown) {
  const id = String(value || '').trim()
  if (!id) return '—'
  if (id.length <= 18) return id
  return `${id.slice(0, 8)}…${id.slice(-6)}`
}

export function formatOfficialTokens(task: Record<string, unknown> | null | undefined) {
  const n = Number(task?.tokens ?? task?.completion_tokens ?? task?.total_tokens)
  if (!Number.isFinite(n) || n <= 0) return '—'
  return n.toLocaleString('zh-CN')
}

export function formatOfficialTaskDuration(task: Record<string, unknown> | null | undefined) {
  const videoSec = Number(task?.duration_seconds ?? task?.seconds)
  const elapsed = Number(task?.elapsed_seconds)
  const parts: string[] = []
  if (Number.isFinite(videoSec) && videoSec > 0) parts.push(`${Math.round(videoSec)} 秒`)
  if (Number.isFinite(elapsed) && elapsed > 0) {
    const waitLabel = elapsed >= 60
      ? `${Math.floor(elapsed / 60)}分${elapsed % 60}秒`
      : `${elapsed}秒`
    parts.push(parts.length ? `耗时 ${waitLabel}` : waitLabel)
  }
  return parts.length ? parts.join(' · ') : '—'
}

export function formatOfficialTaskCost(task: Record<string, unknown> | null | undefined) {
  const value = task?.estimated_cost ?? task?.cost
  if (value == null || value === '') return '—'
  return formatUpstreamCost(value, String(task?.cost_unit || '元'))
}

export function formatOfficialActualCost(task: Record<string, unknown> | null | undefined) {
  if (task?.actual_cost == null || task?.actual_cost === '') return '—'
  return formatUpstreamCost(task.actual_cost, String(task?.actual_cost_unit || '元'))
}

export function formatOfficialSiteCredits(task: Record<string, unknown> | null | undefined) {
  const net = task?.site_credits
  if (net == null || net === '') return '—'
  const n = Number(net)
  if (!Number.isFinite(n)) return '—'
  if (task?.site_credits_refunded && task?.site_credits_gross != null) {
    return `${n} 积分（原 ${task.site_credits_gross}）`
  }
  return `${n} 积分`
}

export function formatOfficialPnlSigned(value: unknown) {
  if (value == null || value === '') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  const sign = n > 0 ? '+' : ''
  return `${sign}${formatUpstreamMoney(n)}`
}

export function formatOfficialPnlMargin(value: unknown) {
  if (value == null || value === '') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return `${n.toFixed(2)}%`
}

export function formatOfficialPnlOutcome(outcome: unknown) {
  const map: Record<string, string> = {
    profit: '盈利',
    loss: '亏损',
    breakeven: '持平',
    missing_actual_cost: '缺实付',
    missing_revenue: '缺实收',
    not_billable: '未计费',
    unknown: '—',
  }
  return map[String(outcome || '')] || String(outcome || '—')
}

export function officialPnlProfitClass(value: unknown) {
  const n = Number(value)
  if (!Number.isFinite(n) || n === 0) return ''
  return n > 0 ? 'official-pnl-positive' : 'official-pnl-negative'
}

export function taskPlayUrl(task: Record<string, unknown> | null | undefined) {
  const raw = String(task?.play_url || task?.local_path || task?.video_url || '').trim()
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) return raw
  if (raw.startsWith('/')) return raw
  return `/${raw}`
}
