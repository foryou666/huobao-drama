import { getAppMeta, setAppMeta } from '../db/index.js'
import {
  LINGLU_MODEL_CATALOG_META_KEY,
  LINGLU_PUBLIC_PRICING_URL,
  LINGLU_PRICE_ALERT_COOLDOWN_META_KEY,
  LINGLU_PRICE_SNAPSHOT_META_KEY,
} from '../constants/admin-notify.js'
import {
  LINGLU_ENABLED_VIDEO_MODELS,
  LINGLU_MODEL_SPECS,
  LINGLU_RETIRED_VIDEO_MODELS,
  LINGLU_SHELVED_VIDEO_MODELS,
  LINGLU_VIDEO_MODEL_ALIASES,
  isLingluVideoModel,
  lingluVideoModelLabel,
  normalizeLingluVideoModel,
  type LingluBillingUnit,
  type LingluVideoModel,
} from '../constants/linglu.js'
import { getAdminNotifySettings } from './admin-notify-settings.js'
import { dispatchAdminAlert } from './admin-notifications.js'
import { getSpecialOfferPolicy, saveSpecialOfferPolicy } from './special-offer-settings.js'
import {
  getLingluCostOverrideMap,
  mergeLingluCostOverrides,
  readLingluCostOverrides,
} from '../utils/linglu-cost-overrides.js'
import { now } from '../utils/response.js'
import { getBlobdrawMonitorRows, runBlobdrawUpstreamScan } from './blobdraw-price-monitor.js'

export type LivePricePoint = {
  model: string
  label: string
  billing: LingluBillingUnit | 'unknown'
  /** 分辨率 → 上游人民币（按条=条价；按秒=秒价） */
  by_resolution: Record<string, number>
}

export type PriceChangeItem = {
  model: string
  label: string
  resolution: string
  billing: LingluBillingUnit | 'unknown'
  baseline: number | null
  previous: number | null
  live: number | null
  kind: 'up' | 'down' | 'missing' | 'new' | 'scan_error'
  change_percent: number | null
  detail: string
}

export type PriceBoardRow = {
  model: string
  label: string
  channel?: 'linglu' | 'blobdraw'
  site_enabled: boolean
  site_known: boolean
  billing: LingluBillingUnit | 'unknown'
  live: Record<string, number>
  baseline: Record<string, number>
  previous: Record<string, number>
  watched: boolean
  price_text: string
  baseline_text: string
  changed: boolean
}

export type PriceScanResult = {
  scanned_at: string
  ok: boolean
  error?: string
  live: LivePricePoint[]
  changes: PriceChangeItem[]
  alerted: boolean
  alert_skipped_cooldown?: boolean
  catalog?: {
    video_models: string[]
    offline: string[]
    online_new: string[]
    re_online: string[]
  }
}

type CatalogSnapshot = {
  scanned_at: string
  video_models: string[]
}

function readCatalogSnapshot(): CatalogSnapshot | null {
  try {
    const raw = getAppMeta(LINGLU_MODEL_CATALOG_META_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CatalogSnapshot
    if (!parsed || !Array.isArray(parsed.video_models)) return null
    return parsed
  } catch {
    return null
  }
}

function writeCatalogSnapshot(videoModels: string[]): CatalogSnapshot {
  const snap: CatalogSnapshot = { scanned_at: now(), video_models: [...videoModels].sort() }
  setAppMeta(LINGLU_MODEL_CATALOG_META_KEY, JSON.stringify(snap))
  return snap
}

function knownSiteModelIds(): Set<string> {
  const set = new Set<string>()
  for (const id of Object.keys(LINGLU_MODEL_SPECS)) set.add(id)
  for (const id of LINGLU_ENABLED_VIDEO_MODELS) set.add(id)
  for (const id of LINGLU_RETIRED_VIDEO_MODELS) set.add(id)
  for (const [alias, target] of Object.entries(LINGLU_VIDEO_MODEL_ALIASES)) {
    set.add(alias)
    set.add(target)
  }
  return set
}

function isVideoishPublicModel(item: any): boolean {
  const model = String(item?.model || item?.name || item?.id || '').trim()
  if (!model) return false
  const caps = Array.isArray(item?.capabilities)
    ? item.capabilities.map((x: any) => String(x || '').toLowerCase())
    : []
  if (caps.some((c: string) => c.includes('video') || c.includes('media'))) return true
  return /seedance|magi|minimax|wan|hailuo|kling|veo|sora|video|runway|luma/i.test(model)
}

/** 拉取公开目录中的全部视频相关 model id */
export async function fetchLingluPublicVideoModelIds(): Promise<{ ok: boolean; models: string[]; error?: string; rawCount?: number }> {
  try {
    const res = await fetch(LINGLU_PUBLIC_PRICING_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) return { ok: false, models: [], error: `公开目录 HTTP ${res.status}` }
    const json = await res.json().catch(() => null) as any
    const items = Array.isArray(json?.data?.items)
      ? json.data.items
      : Array.isArray(json?.items)
        ? json.items
        : []
    const models = [...new Set(
      items
        .filter(isVideoishPublicModel)
        .map((it: any) => String(it?.model || it?.name || it?.id || '').trim())
        .filter(Boolean),
    )].sort()
    if (!models.length) return { ok: false, models: [], error: '公开目录未解析到视频模型', rawCount: items.length }
    return { ok: true, models, rawCount: items.length }
  } catch (err: any) {
    return { ok: false, models: [], error: String(err?.message || err) }
  }
}

function liveHasModel(liveIds: Set<string>, model: LingluVideoModel): boolean {
  if (liveIds.has(model)) return true
  for (const [alias, target] of Object.entries(LINGLU_VIDEO_MODEL_ALIASES)) {
    if (target === model && liveIds.has(alias)) return true
  }
  // 部分按条型号上游只挂无后缀名
  const bare = model.replace(/-per-video$/, '')
  if (bare !== model && liveIds.has(bare)) return true
  return false
}

function takeOfflineFromSpecialOffer(offline: LingluVideoModel[]) {
  if (!offline.length) return [] as LingluVideoModel[]
  const policy = getSpecialOfferPolicy()
  const remove = new Set(offline)
  const next = policy.models.filter(id => !remove.has(id))
  if (next.length === policy.models.length) return [] as LingluVideoModel[]
  saveSpecialOfferPolicy({ ...policy, models: next })
  return offline.filter(id => policy.models.includes(id))
}

export async function syncLingluModelCatalog(opts?: {
  skipNotify?: boolean
}): Promise<{
  ok: boolean
  error?: string
  video_models: string[]
  offline: string[]
  online_new: string[]
  re_online: string[]
}> {
  const catalog = await fetchLingluPublicVideoModelIds()
  if (!catalog.ok) {
    return {
      ok: false,
      error: catalog.error,
      video_models: [],
      offline: [],
      online_new: [],
      re_online: [],
    }
  }

  const liveIds = new Set(catalog.models)
  const previous = readCatalogSnapshot()
  const prevIds = new Set(previous?.video_models || [])
  const known = knownSiteModelIds()

  const offlineEnabled = LINGLU_ENABLED_VIDEO_MODELS.filter(id => !liveHasModel(liveIds, id))
  const removedFromOffer = takeOfflineFromSpecialOffer(offlineEnabled)

  // 首次扫描也要报「本站未接入」的新视频型号；之后只报相对上次目录新增的
  const online_new = catalog.models.filter((id) => {
    if (known.has(id)) return false
    if (previous == null) return true
    return !prevIds.has(id)
  })
  const re_online = LINGLU_RETIRED_VIDEO_MODELS
    .filter(id => liveHasModel(liveIds, id))
    .filter(id => previous == null || !liveHasModel(prevIds, id))
    .map(String)

  // 本站在售型号本次不在目录：首次扫描也告警并下架
  const newlyOffline = offlineEnabled.filter(id => previous == null || liveHasModel(prevIds, id))

  writeCatalogSnapshot(catalog.models)

  if (!opts?.skipNotify) {
    const settings = getAdminNotifySettings()
    const watchedSet = new Set(settings.watched_models || [])
    if (newlyOffline.length || removedFromOffer.length) {
      const ids = [...new Set([...newlyOffline, ...removedFromOffer])]
      await dispatchAdminAlert({
        category: 'upstream_model_catalog',
        level: 'critical',
        title: `上游模型下线 ${ids.length} 个`,
        body: [
          `已从活动通道下架：${ids.map(id => lingluVideoModelLabel(id)).join('、')}`,
          `型号：${ids.join(', ')}`,
        ].join('\n'),
        fingerprint: `linglu-offline|${ids.slice().sort().join(',')}`,
        cooldownMinutes: 6 * 60,
      })
    }
    // 新型号：默认汇总通知；若关闭 notify_new_models，则仅通知已勾选关注的
    const newToAlert = settings.notify_new_models !== false
      ? online_new
      : online_new.filter(id => watchedSet.has(id))
    if (newToAlert.length) {
      await dispatchAdminAlert({
        category: 'upstream_model_catalog',
        level: 'warning',
        title: `上游新增视频模型 ${newToAlert.length} 个`,
        body: [
          '公开价目出现本站尚未接入的视频型号（可在「通知通道 → 上游价目」勾选是否持续关注）：',
          ...newToAlert.slice(0, 30).map(id => `· ${id}`),
          newToAlert.length > 30 ? `…另有 ${newToAlert.length - 30} 个` : '',
        ].filter(Boolean).join('\n'),
        fingerprint: `linglu-online-new|${newToAlert.slice().sort().join(',').slice(0, 180)}`,
        cooldownMinutes: 6 * 60,
      })
    }
    if (re_online.length) {
      await dispatchAdminAlert({
        category: 'upstream_model_catalog',
        level: 'info',
        title: `上游模型重新上线 ${re_online.length} 个`,
        body: [
          '以下已下架型号又出现在公开价目（未自动重新上架）：',
          ...re_online.map(id => `· ${isLingluVideoModel(id) ? lingluVideoModelLabel(id) : id} (${id})`),
        ].join('\n'),
        fingerprint: `linglu-reonline|${re_online.slice().sort().join(',')}`,
        cooldownMinutes: 6 * 60,
      })
    }
  }

  return {
    ok: true,
    video_models: catalog.models,
    offline: offlineEnabled.map(String),
    online_new,
    re_online,
  }
}

type Snapshot = {
  scanned_at: string
  prices: Record<string, Record<string, number>>
}

function readSnapshot(): Snapshot | null {
  try {
    const raw = getAppMeta(LINGLU_PRICE_SNAPSHOT_META_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Snapshot
    if (!parsed || typeof parsed !== 'object') return null
    return parsed
  } catch {
    return null
  }
}

function writeSnapshot(live: LivePricePoint[]) {
  const prices: Record<string, Record<string, number>> = {}
  for (const item of live) prices[item.model] = { ...item.by_resolution }
  const snap: Snapshot = { scanned_at: now(), prices }
  setAppMeta(LINGLU_PRICE_SNAPSHOT_META_KEY, JSON.stringify(snap))
  return snap
}

function baselinePrices(model: string): Record<string, number> {
  const override = getLingluCostOverrideMap(model)
  if (!isLingluVideoModel(model)) {
    return override && Object.keys(override).length ? { ...override } : {}
  }
  const id = normalizeLingluVideoModel(model)
  const spec = LINGLU_MODEL_SPECS[id]
  // minimax-h3按条本站一口价写在 upstream 字段里，监控用真实上游 1.5
  if (id === 'minimax-h3-per-video') {
    return { '480p': 1.5, '768p': 1.5, '1080p': 1.5 }
  }
  // 暂停售卖：只对比仍在价目里的分辨率，避免已消失的档位（如 480p）反复报「价缺失」
  if ((LINGLU_SHELVED_VIDEO_MODELS as readonly string[]).includes(id)) {
    const src = override && Object.keys(override).length ? override : spec.upstreamYuanByResolution
    const out: Record<string, number> = {}
    for (const res of Object.keys(spec.upstreamYuanByResolution)) {
      const v = src[res] ?? src.default ?? spec.upstreamYuanByResolution[res]
      if (typeof v === 'number' && v > 0) out[res] = v
    }
    return Object.keys(out).length ? out : { ...spec.upstreamYuanByResolution }
  }
  if (override && Object.keys(override).length) return { ...override }
  return { ...spec.upstreamYuanByResolution }
}

function formatPriceMap(byRes: Record<string, number>) {
  const keys = Object.keys(byRes || {}).sort()
  if (!keys.length) return '—'
  return keys.map(k => `${k} ${byRes[k]}`).join(' / ')
}

function roundYuan(n: number) {
  return Math.round(n * 10000) / 10000
}

function changePercent(from: number, to: number) {
  if (!(from > 0)) return null
  return Math.round(((to - from) / from) * 1000) / 10
}

function inferBilling(modelId: string, rules: any[]): LingluBillingUnit | 'unknown' {
  if (isLingluVideoModel(modelId)) return LINGLU_MODEL_SPECS[normalizeLingluVideoModel(modelId)].billing
  const modes = rules.map(r => String(r?.billing_mode || ''))
  if (modes.some(m => m === 'per_second')) return 'per_second'
  if (modes.some(m => m === 'per_request')) return 'flat'
  return 'unknown'
}

function parseRulesToByRes(rules: any[], expectMode?: string): Record<string, number> {
  const byRes: Record<string, number> = {}
  for (const rule of rules) {
    const mode = String(rule?.billing_mode || '')
    if (expectMode && mode && mode !== expectMode) continue
    const price = Number(rule?.unit_price)
    if (!Number.isFinite(price) || price <= 0) continue
    const resFromCond = String(rule?.conditions?.resolution || '').trim().toLowerCase()
    const resChoices = Array.isArray(rule?.choices?.resolution)
      ? rule.choices.resolution.map((x: any) => String(x || '').trim().toLowerCase()).filter(Boolean)
      : []
    const resolutions = resFromCond
      ? [resFromCond]
      : (resChoices.length ? resChoices : ['default'])
    for (const res of resolutions) {
      if (byRes[res] == null || price < byRes[res]) byRes[res] = roundYuan(price)
    }
  }
  return byRes
}

/** 从灵鹿公开价目接口解析 discount 档单价；watched 为空则解析全部视频型号 */
export function parseLingluPublicPricing(
  payload: any,
  watched?: readonly string[] | null,
): LivePricePoint[] {
  const items = Array.isArray(payload?.data?.items)
    ? payload.data.items
    : Array.isArray(payload?.items)
      ? payload.items
      : []
  const want = watched?.length ? new Set(watched) : null
  const out: LivePricePoint[] = []

  for (const item of items) {
    if (!isVideoishPublicModel(item)) continue
    const modelId = String(item?.model || item?.name || '').trim()
    if (!modelId) continue
    if (want && !want.has(modelId)) continue
    const offers = Array.isArray(item?.offers) ? item.offers : []
    const discount = offers.find((o: any) => String(o?.offer_id || '') === 'discount') || offers[0]
    const rules = discount?.pricing?.definition?.rules
    if (!Array.isArray(rules) || !rules.length) continue

    const billing = inferBilling(modelId, rules)
    const expectMode = billing === 'per_second'
      ? 'per_second'
      : billing === 'flat'
        ? 'per_request'
        : undefined
    const byRes = parseRulesToByRes(rules, expectMode)
    if (!Object.keys(byRes).length) continue
    out.push({
      model: modelId,
      label: isLingluVideoModel(modelId) ? lingluVideoModelLabel(modelId) : modelId,
      billing,
      by_resolution: byRes,
    })
  }
  return out
}

async function fetchLivePrices(watched?: readonly string[] | null): Promise<{
  ok: boolean
  live: LivePricePoint[]
  error?: string
  payload?: any
}> {
  try {
    const res = await fetch(LINGLU_PUBLIC_PRICING_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) {
      return { ok: false, live: [], error: `公开价目 HTTP ${res.status}` }
    }
    const json = await res.json()
    const live = parseLingluPublicPricing(json, watched)
    if (!live.length) {
      return { ok: false, live: [], error: '公开价目未解析到监控型号', payload: json }
    }
    return { ok: true, live, payload: json }
  } catch (err: any) {
    return { ok: false, live: [], error: String(err?.message || err || '拉取公开价目失败') }
  }
}

/** 上游有时只给 default 一口价：展开到本站基线分辨率，便于对比 */
function expandLivePrices(
  liveByRes: Record<string, number>,
  base: Record<string, number>,
  prev: Record<string, number>,
): Record<string, number> {
  const out = { ...liveByRes }
  const fallback = out.default
  if (fallback == null || !Number.isFinite(fallback)) return out
  for (const res of new Set([...Object.keys(base), ...Object.keys(prev)])) {
    if (out[res] == null) out[res] = fallback
  }
  return out
}

function detectChanges(
  live: LivePricePoint[],
  watched: readonly string[],
  thresholdPercent: number,
  previous: Snapshot | null,
): PriceChangeItem[] {
  const changes: PriceChangeItem[] = []
  const liveMap = new Map(live.map(item => [item.model, item]))

  for (const model of watched) {
    const label = isLingluVideoModel(model) ? lingluVideoModelLabel(model) : model
    const billing = isLingluVideoModel(model)
      ? LINGLU_MODEL_SPECS[normalizeLingluVideoModel(model)].billing
      : 'unknown'
    const point = liveMap.get(model)
    if (!point) {
      changes.push({
        model,
        label,
        resolution: '-',
        billing,
        baseline: null,
        previous: null,
        live: null,
        kind: 'missing',
        change_percent: null,
        detail: `${label} 未出现在上游公开价目（discount）中`,
      })
      continue
    }

    const base = baselinePrices(model)
    const prev = previous?.prices?.[model] || {}
    const liveByRes = expandLivePrices(point.by_resolution, base, prev)
    const resolutions = new Set([
      ...Object.keys(base),
      ...Object.keys(liveByRes).filter(k => k !== 'default'),
      ...Object.keys(prev).filter(k => k !== 'default'),
    ])
    if (!resolutions.size && liveByRes.default != null) resolutions.add('default')

    for (const res of resolutions) {
      const livePrice = liveByRes[res] ?? liveByRes.default
      const basePrice = base[res] ?? (res === 'default' ? Object.values(base)[0] : undefined)
      const prevPrice = prev[res] ?? prev.default

      if (livePrice == null && basePrice != null) {
        changes.push({
          model,
          label,
          resolution: res,
          billing: point.billing,
          baseline: basePrice,
          previous: prevPrice ?? null,
          live: null,
          kind: 'missing',
          change_percent: null,
          detail: `${label} ${res} 上游价缺失（本站基线 ${basePrice}）`,
        })
        continue
      }
      if (livePrice == null) continue

      if (basePrice == null) {
        // 无基线时：若有上次快照则对比上次；否则记为新增分辨率
        if (prevPrice != null && Number.isFinite(prevPrice)) {
          const pctVsPrev = changePercent(prevPrice, livePrice)
          if (pctVsPrev != null && Math.abs(pctVsPrev) >= thresholdPercent) {
            changes.push({
              model,
              label,
              resolution: res,
              billing: point.billing,
              baseline: null,
              previous: prevPrice,
              live: livePrice,
              kind: pctVsPrev > 0 ? 'up' : 'down',
              change_percent: pctVsPrev,
              detail: `${label} ${res} ${prevPrice}→${livePrice}（相对上次扫描 ${pctVsPrev > 0 ? '+' : ''}${pctVsPrev}%）`,
            })
          }
        } else {
          changes.push({
            model,
            label,
            resolution: res,
            billing: point.billing,
            baseline: null,
            previous: null,
            live: livePrice,
            kind: 'new',
            change_percent: null,
            detail: `${label} 新增 ${res} 上游价 ${livePrice}`,
          })
        }
        continue
      }

      const pctVsBase = changePercent(basePrice, livePrice)
      if (pctVsBase != null && Math.abs(pctVsBase) >= thresholdPercent) {
        changes.push({
          model,
          label,
          resolution: res,
          billing: point.billing,
          baseline: basePrice,
          previous: prevPrice ?? null,
          live: livePrice,
          kind: pctVsBase > 0 ? 'up' : 'down',
          change_percent: pctVsBase,
          detail: `${label} ${res} ${basePrice}→${livePrice}（相对本站基线 ${pctVsBase > 0 ? '+' : ''}${pctVsBase}%）`,
        })
        continue
      }

      if (prevPrice != null && Number.isFinite(prevPrice)) {
        const pctVsPrev = changePercent(prevPrice, livePrice)
        if (pctVsPrev != null && Math.abs(pctVsPrev) >= thresholdPercent) {
          changes.push({
            model,
            label,
            resolution: res,
            billing: point.billing,
            baseline: basePrice,
            previous: prevPrice,
            live: livePrice,
            kind: pctVsPrev > 0 ? 'up' : 'down',
            change_percent: pctVsPrev,
            detail: `${label} ${res} ${prevPrice}→${livePrice}（相对上次扫描 ${pctVsPrev > 0 ? '+' : ''}${pctVsPrev}%）`,
          })
        }
      }
    }
  }

  return changes
}

function fingerprint(changes: PriceChangeItem[]) {
  return changes
    .map(c => `${c.model}|${c.resolution}|${c.kind}|${c.live ?? 'x'}|${c.baseline ?? 'x'}`)
    .sort()
    .join(';')
}

function inCooldown(fp: string, hours: number): boolean {
  try {
    const raw = getAppMeta(LINGLU_PRICE_ALERT_COOLDOWN_META_KEY)
    if (!raw) return false
    const parsed = JSON.parse(raw) as { fingerprint?: string; at?: string }
    if (parsed.fingerprint !== fp || !parsed.at) return false
    const ageMs = Date.now() - new Date(parsed.at).getTime()
    return ageMs >= 0 && ageMs < hours * 3600 * 1000
  } catch {
    return false
  }
}

function markCooldown(fp: string) {
  setAppMeta(LINGLU_PRICE_ALERT_COOLDOWN_META_KEY, JSON.stringify({ fingerprint: fp, at: now() }))
}

function formatAlertBody(changes: PriceChangeItem[]) {
  const lines = changes.slice(0, 20).map(c => `• ${c.detail}`)
  if (changes.length > 20) lines.push(`…另有 ${changes.length - 20} 条`)
  return lines.join('\n')
}

export async function runLingluPriceScan(opts?: {
  forceAlert?: boolean
  skipNotify?: boolean
}): Promise<PriceScanResult> {
  const settings = getAdminNotifySettings()
  const retired = new Set<string>(LINGLU_RETIRED_VIDEO_MODELS)
  const watched = (settings.watched_models || [])
    .map(id => String(id || '').trim())
    .filter((id, i, arr) => !!id && !retired.has(id) && arr.indexOf(id) === i)
  const effectiveWatched = [...new Set([
    ...(watched.length ? watched : [...LINGLU_ENABLED_VIDEO_MODELS]),
    // 暂停售卖的型号不参与上下线提醒，但价格相对基线变动时仍通知
    ...LINGLU_SHELVED_VIDEO_MODELS,
  ])]
  const scanned_at = now()

  // 先扫目录：下线自动下架 + 新增/重上线通知
  const catalog = await syncLingluModelCatalog({ skipNotify: opts?.skipNotify })

  // 拉全量价目，再按关注名单做异动检测
  const fetchedAll = await fetchLivePrices(null)
  const fetched = {
    ...fetchedAll,
    live: fetchedAll.live.filter(p => effectiveWatched.includes(p.model)),
  }
  if (!fetched.live.length && fetchedAll.ok) {
    // 关注名单不在目录时仍算扫描成功，异动为空
  } else if (!fetchedAll.ok) {
    Object.assign(fetched, fetchedAll)
  }
  if (!fetched.ok) {
    const changes: PriceChangeItem[] = [{
      model: effectiveWatched[0] || 'seedance-2.0-fast-per-video',
      label: '价格扫描',
      resolution: '-',
      billing: 'flat',
      baseline: null,
      previous: null,
      live: null,
      kind: 'scan_error',
      change_percent: null,
      detail: fetched.error || '扫描失败',
    }]
    if (!opts?.skipNotify) {
      const fp = fingerprint(changes)
      if (opts?.forceAlert || !inCooldown(fp, settings.alert_cooldown_hours)) {
        await dispatchAdminAlert({
          category: 'price_monitor',
          level: 'critical',
          title: '上游价格扫描失败',
          body: changes[0].detail,
          payload: { changes },
        })
        markCooldown(fp)
      }
    }
    return {
      scanned_at,
      ok: false,
      error: fetched.error,
      live: [],
      changes,
      alerted: !opts?.skipNotify,
      catalog: {
        video_models: catalog.video_models,
        offline: catalog.offline,
        online_new: catalog.online_new,
        re_online: catalog.re_online,
      },
    }
  }

  const previous = readSnapshot()
  // 价格异动里不再把「整型号缺失」当涨价刷屏——交由目录上下线事件处理
  const priceWatched = effectiveWatched.filter(id => !catalog.offline.includes(id))
  const changes = detectChanges(
    fetchedAll.live,
    priceWatched,
    settings.price_change_threshold_percent,
    previous,
  ).filter(c => c.kind !== 'missing' || c.resolution !== '-')
  writeSnapshot(fetchedAll.live)

  let alerted = false
  let alert_skipped_cooldown = false
  if (changes.length && !opts?.skipNotify) {
    const fp = fingerprint(changes)
    if (!opts?.forceAlert && inCooldown(fp, settings.alert_cooldown_hours)) {
      alert_skipped_cooldown = true
    } else {
      const hasUpOrMissing = changes.some(c => c.kind === 'up' || c.kind === 'missing' || c.kind === 'scan_error')
      await dispatchAdminAlert({
        category: 'price_monitor',
        level: hasUpOrMissing ? 'warning' : 'info',
        title: `上游价格异动 ${changes.length} 项`,
        body: formatAlertBody(changes),
        payload: { changes, scanned_at },
      })
      markCooldown(fp)
      alerted = true
    }
  }

  return {
    scanned_at,
    ok: true,
    live: fetchedAll.live,
    changes,
    alerted,
    alert_skipped_cooldown,
    catalog: {
      video_models: catalog.video_models,
      offline: catalog.offline,
      online_new: catalog.online_new,
      re_online: catalog.re_online,
    },
  }
}

/** 后台价目看板：上游全部视频型号 + 本站基线 + 是否关注通知 */
export async function getPriceMonitorBoard() {
  const settings = getAdminNotifySettings()
  const watched = new Set(settings.watched_models || [])
  const enabled = new Set(LINGLU_ENABLED_VIDEO_MODELS as readonly string[])
  const known = knownSiteModelIds()
  const previous = readSnapshot()
  const overrides = readLingluCostOverrides()
  const fetched = await fetchLivePrices(null)
  const liveMap = new Map(fetched.live.map(p => [p.model, p]))

  const modelIds = [...new Set([
    ...fetched.live.map(p => p.model),
    ...LINGLU_ENABLED_VIDEO_MODELS,
    ...(settings.watched_models || []),
  ])].sort()

  const rows: PriceBoardRow[] = modelIds.map((model) => {
    const point = liveMap.get(model)
    const live = point?.by_resolution || {}
    const baseline = baselinePrices(model)
    const prev = previous?.prices?.[model] || {}
    let changed = false
    for (const res of new Set([...Object.keys(live), ...Object.keys(baseline)])) {
      const a = live[res] ?? live.default
      const b = baseline[res] ?? baseline.default
      if (a == null || b == null) continue
      const pct = changePercent(b, a)
      if (pct != null && Math.abs(pct) >= settings.price_change_threshold_percent) {
        changed = true
        break
      }
    }
    return {
      model,
      label: isLingluVideoModel(model) ? lingluVideoModelLabel(model) : model,
      channel: 'linglu' as const,
      site_enabled: enabled.has(model),
      site_known: known.has(model),
      billing: point?.billing || (isLingluVideoModel(model)
        ? LINGLU_MODEL_SPECS[normalizeLingluVideoModel(model)].billing
        : 'unknown'),
      live,
      baseline,
      previous: prev,
      watched: watched.has(model),
      price_text: formatPriceMap(live),
      baseline_text: formatPriceMap(baseline),
      changed,
    }
  })

  const blobdraw = await getBlobdrawMonitorRows()
  return {
    ok: fetched.ok && blobdraw.ok,
    error: [fetched.error, blobdraw.error].filter(Boolean).join('；') || undefined,
    scanned_at: now(),
    threshold_percent: settings.price_change_threshold_percent,
    notify_new_models: settings.notify_new_models !== false,
    cost_overrides_updated_at: overrides.updated_at || null,
    rows: [...rows, ...blobdraw.rows],
  }
}

/**
 * 将上游现价写入本站成本基线（覆盖），并刷新扫价快照 → 之后不再因同一价差重复告警。
 * 已接入活动通道的型号：售价按新上游成本 × 加价重算（一口价型号除外）。
 */
export async function syncUpstreamCostBaseline(opts?: {
  models?: string[] | null
  onlyChanged?: boolean
}) {
  const board = await getPriceMonitorBoard()
  if (!board.ok) {
    return { ok: false as const, error: board.error || '拉取上游价目失败', synced: [] as string[] }
  }
  const want = opts?.models?.length
    ? new Set(opts.models.map(m => String(m || '').trim()).filter(Boolean))
    : null
  const patch: Record<string, Record<string, number>> = {}
  const synced: string[] = []
  for (const row of board.rows) {
    if (row.channel === 'blobdraw') continue
    if (want && !want.has(row.model)) continue
    if (opts?.onlyChanged && !row.changed) continue
    if (!Object.keys(row.live || {}).length) continue
    patch[row.model] = { ...row.live }
    synced.push(row.model)
  }
  if (!synced.length) {
    return { ok: true as const, error: null, synced, message: '没有可同步的上游价' }
  }
  const overrides = mergeLingluCostOverrides(patch)
  // 同步后把快照也写成现价，避免「相对上次扫描」继续告警
  const snapPrices: Record<string, Record<string, number>> = { ...(readSnapshot()?.prices || {}) }
  for (const id of synced) snapPrices[id] = { ...patch[id] }
  setAppMeta(LINGLU_PRICE_SNAPSHOT_META_KEY, JSON.stringify({ scanned_at: now(), prices: snapPrices }))
  // 清冷却，便于下次真正异动还能推
  setAppMeta(LINGLU_PRICE_ALERT_COOLDOWN_META_KEY, '')
  return {
    ok: true as const,
    error: null,
    synced,
    updated_at: overrides.updated_at,
    message: `已同步 ${synced.length} 个型号成本基线`,
  }
}

let timer: ReturnType<typeof setInterval> | null = null
let running = false

export function startLingluPriceMonitorWorker() {
  if (timer) return
  const tick = async () => {
    if (running) return
    const settings = getAdminNotifySettings()
    const priceOn = settings.events?.price_monitor !== false
    const catalogOn = settings.events?.upstream_model_catalog !== false
    if (!priceOn && !catalogOn) return
    running = true
    try {
      if (priceOn) await runLingluPriceScan()
      else await syncLingluModelCatalog()
    } catch (err: any) {
      console.warn('活动通道价格监控失败:', err?.message || err)
    }
    try {
      await runBlobdrawUpstreamScan()
    } catch (err: any) {
      console.warn('通道11价格监控失败:', err?.message || err)
    } finally {
      running = false
    }
  }
  // 启动后稍作延迟再扫，避免和别的 migrate 抢启动
  setTimeout(() => { void tick() }, 45_000)
  timer = setInterval(() => {
    const settings = getAdminNotifySettings()
    // interval 以设置分钟为准；timer 固定 5 分钟醒一次再判断
    const raw = getAppMeta('linglu_price_monitor_last_tick_at')
    const last = raw ? Date.parse(raw) : 0
    const intervalMs = Math.max(15, settings.price_monitor_interval_minutes) * 60_000
    if (Date.now() - last < intervalMs) return
    setAppMeta('linglu_price_monitor_last_tick_at', now())
    void tick()
  }, 5 * 60_000)
  console.log('上游价格监控：已启动（默认每小时，可在设置→通知通道调整）')
}
