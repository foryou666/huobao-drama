/**
 * 通道11（iblob）上游目录与积分价监控。
 * 在售型号消失或积分价偏离本站基线时走同一套 webhook；不自动下架。
 */
import { getAppMeta, setAppMeta } from '../db/index.js'
import {
  BLOBDRAW_DEFAULT_BASE_URL,
  BLOBDRAW_ENABLED_VIDEO_MODELS,
  BLOBDRAW_MODELS_PATH,
  BLOBDRAW_UPSTREAM_CREDIT_COST,
  BLOBDRAW_UPSTREAM_CREDIT_COST_BY_RESOLUTION,
  BLOBDRAW_VIDEO_MODELS,
  blobdrawVideoModelLabel,
  type BlobdrawVideoModel,
} from '../constants/blobdraw.js'
import { getAdminNotifySettings } from './admin-notify-settings.js'
import { dispatchAdminAlert } from './admin-notifications.js'
import { findBlobdrawVideoConfig } from '../utils/blobdraw-video-options.js'
import { now } from '../utils/response.js'

const CATALOG_KEY = 'blobdraw_upstream_model_catalog_v1'
const PRICE_KEY = 'blobdraw_upstream_price_snapshot_v1'

type CatalogItem = {
  id: number
  name: string
  status: number
  prices: Record<string, number>
}

type CatalogSnapshot = { scanned_at: string; names: string[] }
type PriceSnapshot = { scanned_at: string; prices: Record<string, Record<string, number>> }

export type BlobdrawMonitorRow = {
  model: string
  label: string
  channel: 'blobdraw'
  site_enabled: boolean
  site_known: boolean
  billing: 'flat' | 'unknown'
  live: Record<string, number>
  baseline: Record<string, number>
  previous: Record<string, number>
  watched: boolean
  price_text: string
  baseline_text: string
  changed: boolean
}

function readCatalog(): CatalogSnapshot | null {
  try {
    const raw = getAppMeta(CATALOG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CatalogSnapshot
    if (!Array.isArray(parsed?.names)) return null
    return parsed
  } catch {
    return null
  }
}

function readPrices(): PriceSnapshot | null {
  try {
    const raw = getAppMeta(PRICE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PriceSnapshot
    if (!parsed?.prices || typeof parsed.prices !== 'object') return null
    return parsed
  } catch {
    return null
  }
}

function knownNames(): Set<string> {
  return new Set(Object.values(BLOBDRAW_VIDEO_MODELS).map(name => name.toLowerCase()))
}

function baselineFor(model: BlobdrawVideoModel): Record<string, number> {
  const byRes = BLOBDRAW_UPSTREAM_CREDIT_COST_BY_RESOLUTION[model]
  if (byRes && Object.keys(byRes).length) return { ...byRes }
  const flat = BLOBDRAW_UPSTREAM_CREDIT_COST[model]
  return flat > 0 ? { default: flat } : {}
}

function formatCredits(byRes: Record<string, number>) {
  const keys = Object.keys(byRes || {}).sort()
  if (!keys.length) return '—'
  return keys.map(k => `${k} ${byRes[k]}积分`).join(' / ')
}

function parsePrices(config: any): Record<string, number> {
  const out: Record<string, number> = {}
  const costs = config?.resolution_credit_costs
  if (costs && typeof costs === 'object') {
    for (const [key, value] of Object.entries(costs)) {
      const n = Number(value)
      if (Number.isFinite(n) && n > 0) out[String(key).trim().toLowerCase()] = n
    }
  }
  return out
}

export async function fetchBlobdrawVideoCatalog(): Promise<{
  ok: boolean
  error?: string
  items: CatalogItem[]
}> {
  const config = findBlobdrawVideoConfig()
  const apiKey = String(config?.apiKey || '').trim()
  if (!config || !apiKey || apiKey === '********') {
    return { ok: false, error: '通道11 API Key 未配置', items: [] }
  }
  const base = String(config.baseUrl || BLOBDRAW_DEFAULT_BASE_URL).trim().replace(/\/+$/, '')
  try {
    const res = await fetch(`${base}${BLOBDRAW_MODELS_PATH}`, {
      headers: { Accept: 'application/json', 'X-API-Key': apiKey },
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) return { ok: false, error: `通道11目录 HTTP ${res.status}`, items: [] }
    const json = await res.json().catch(() => null) as any
    const rawItems = Array.isArray(json?.data?.items)
      ? json.data.items
      : Array.isArray(json?.data)
        ? json.data
        : []
    const items: CatalogItem[] = []
    for (const item of rawItems) {
      if (String(item?.type || '').toLowerCase() !== 'video') continue
      const name = String(item?.name || '').trim()
      const id = Number(item?.id)
      if (!name || !Number.isFinite(id)) continue
      items.push({
        id,
        name,
        status: Number(item?.status ?? 1),
        prices: parsePrices(item?.config),
      })
    }
    return { ok: true, items }
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || '拉取通道11目录失败'), items: [] }
  }
}

function findLive(items: CatalogItem[], model: string) {
  const key = model.toLowerCase()
  return items.find(item => item.name.toLowerCase() === key) || null
}

export async function runBlobdrawUpstreamScan(opts?: { skipNotify?: boolean }) {
  const fetched = await fetchBlobdrawVideoCatalog()
  const scanned_at = now()
  if (!fetched.ok) {
    if (!opts?.skipNotify) {
      await dispatchAdminAlert({
        category: 'price_monitor',
        level: 'critical',
        title: '通道11上游扫描失败',
        body: fetched.error || '扫描失败',
        fingerprint: `blobdraw-scan-error|${fetched.error || 'fail'}`,
        cooldownMinutes: 6 * 60,
      })
    }
    return {
      ok: false as const,
      error: fetched.error,
      scanned_at,
      offline: [] as string[],
      online_new: [] as string[],
      re_online: [] as string[],
      price_changes: [] as string[],
    }
  }

  const previous = readCatalog()
  const prevNames = new Set((previous?.names || []).map(name => name.toLowerCase()))
  const liveNames = new Set(fetched.items.filter(item => item.status !== 0).map(item => item.name.toLowerCase()))
  const known = knownNames()

  const offline = BLOBDRAW_ENABLED_VIDEO_MODELS.filter((model) => {
    const live = findLive(fetched.items, model)
    if (!live || live.status === 0) return true
    return false
  })
  const newlyOffline = offline.filter((model) => previous == null || prevNames.has(model.toLowerCase()))

  const online_new = fetched.items
    .filter(item => item.status !== 0 && !known.has(item.name.toLowerCase()))
    .filter(item => previous == null || !prevNames.has(item.name.toLowerCase()))
    .map(item => item.name)

  const re_online = BLOBDRAW_ENABLED_VIDEO_MODELS.filter((model) => {
    if (previous == null) return false
    if (prevNames.has(model.toLowerCase())) return false
    const live = findLive(fetched.items, model)
    return !!live && live.status !== 0
  })

  const prevPrices = readPrices()?.prices || {}
  const priceLines: string[] = []
  const nextPrices: Record<string, Record<string, number>> = {}
  for (const model of BLOBDRAW_ENABLED_VIDEO_MODELS) {
    const live = findLive(fetched.items, model)
    if (!live || live.status === 0 || !Object.keys(live.prices).length) continue
    nextPrices[model] = { ...live.prices }
    const base = baselineFor(model)
    for (const res of Object.keys(base)) {
      const livePrice = live.prices[res]
      const basePrice = base[res]
      if (livePrice == null || basePrice == null || livePrice === basePrice) continue
      const pct = Math.round(((livePrice - basePrice) / basePrice) * 1000) / 10
      priceLines.push(`${blobdrawVideoModelLabel(model)} ${res} ${basePrice}→${livePrice} 积分（相对本站基线 ${pct > 0 ? '+' : ''}${pct}%）`)
    }
  }
  for (const [model, prices] of Object.entries(prevPrices)) {
    if (!nextPrices[model]) nextPrices[model] = prices
  }

  setAppMeta(CATALOG_KEY, JSON.stringify({ scanned_at, names: [...liveNames].sort() } satisfies CatalogSnapshot))
  setAppMeta(PRICE_KEY, JSON.stringify({ scanned_at, prices: nextPrices } satisfies PriceSnapshot))

  if (!opts?.skipNotify) {
    const settings = getAdminNotifySettings()
    if (newlyOffline.length) {
      await dispatchAdminAlert({
        category: 'upstream_model_catalog',
        level: 'critical',
        title: `通道11上游模型不可用 ${newlyOffline.length} 个`,
        body: [
          '以下在售型号已不在通道11上游目录（本站未自动下架，提交会失败）：',
          ...newlyOffline.map(id => `· ${blobdrawVideoModelLabel(id)}`),
        ].join('\n'),
        fingerprint: `blobdraw-offline|${newlyOffline.slice().sort().join(',')}`,
        cooldownMinutes: 6 * 60,
      })
    }
    const newToAlert = settings.notify_new_models !== false ? online_new : []
    if (newToAlert.length) {
      await dispatchAdminAlert({
        category: 'upstream_model_catalog',
        level: 'warning',
        title: `通道11上游新增视频模型 ${newToAlert.length} 个`,
        body: [
          '通道11目录出现本站尚未接入的视频型号：',
          ...newToAlert.slice(0, 30).map(name => `· ${name}`),
          newToAlert.length > 30 ? `…另有 ${newToAlert.length - 30} 个` : '',
        ].filter(Boolean).join('\n'),
        fingerprint: `blobdraw-online-new|${newToAlert.slice().sort().join(',').slice(0, 180)}`,
        cooldownMinutes: 6 * 60,
      })
    }
    if (re_online.length) {
      await dispatchAdminAlert({
        category: 'upstream_model_catalog',
        level: 'info',
        title: `通道11上游模型重新出现 ${re_online.length} 个`,
        body: [
          '以下在售型号重新出现在通道11目录：',
          ...re_online.map(id => `· ${blobdrawVideoModelLabel(id)}`),
        ].join('\n'),
        fingerprint: `blobdraw-reonline|${re_online.slice().sort().join(',')}`,
        cooldownMinutes: 6 * 60,
      })
    }
    if (priceLines.length) {
      await dispatchAdminAlert({
        category: 'price_monitor',
        level: 'warning',
        title: `通道11上游价格异动 ${priceLines.length} 项`,
        body: priceLines.slice(0, 20).join('\n'),
        fingerprint: `blobdraw-price|${priceLines.slice().sort().join(';').slice(0, 180)}`,
        cooldownMinutes: 6 * 60,
      })
    }
  }

  return {
    ok: true as const,
    error: null,
    scanned_at,
    offline: offline.map(String),
    online_new,
    re_online: re_online.map(String),
    price_changes: priceLines,
  }
}

export async function getBlobdrawMonitorRows(): Promise<{
  ok: boolean
  error?: string
  rows: BlobdrawMonitorRow[]
}> {
  const fetched = await fetchBlobdrawVideoCatalog()
  const prev = readPrices()?.prices || {}
  const enabled = new Set<string>(BLOBDRAW_ENABLED_VIDEO_MODELS)
  const names = new Set<string>([
    ...BLOBDRAW_ENABLED_VIDEO_MODELS,
    ...fetched.items.map(item => item.name),
  ])
  const rows: BlobdrawMonitorRow[] = [...names].sort().map((model) => {
    const liveItem = findLive(fetched.items, model)
    const live = liveItem && liveItem.status !== 0 ? liveItem.prices : {}
    const knownModel = (Object.values(BLOBDRAW_VIDEO_MODELS) as string[]).find(name => name.toLowerCase() === model.toLowerCase())
    const baseline = knownModel
      ? baselineFor(knownModel as BlobdrawVideoModel)
      : {}
    let changed = false
    for (const res of Object.keys(baseline)) {
      if (live[res] != null && live[res] !== baseline[res]) changed = true
    }
    const onSale = [...enabled].some(id => id.toLowerCase() === model.toLowerCase())
    return {
      model,
      label: knownModel ? blobdrawVideoModelLabel(knownModel as BlobdrawVideoModel) : model,
      channel: 'blobdraw',
      site_enabled: onSale,
      site_known: !!knownModel,
      billing: 'flat',
      live,
      baseline,
      previous: prev[model] || prev[knownModel || ''] || {},
      watched: false,
      price_text: Object.keys(live).length ? formatCredits(live) : (liveItem ? '在目录但无分档价' : '不在目录'),
      baseline_text: formatCredits(baseline),
      changed,
    }
  })
  return { ok: fetched.ok, error: fetched.error, rows }
}
