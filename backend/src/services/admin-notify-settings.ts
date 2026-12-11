import { getAppMeta, setAppMeta } from '../db/index.js'
import {
  ADMIN_NOTIFY_EVENT_DEFS,
  ADMIN_NOTIFY_SETTINGS_META_KEY,
  DEFAULT_ADMIN_NOTIFY_SETTINGS,
  type AdminNotifyEventId,
  type AdminNotifySettings,
} from '../constants/admin-notify.js'
import { LINGLU_ENABLED_VIDEO_MODELS } from '../constants/linglu.js'

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(raw))
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function sanitizeWebhookUrl(raw: unknown): string {
  const url = String(raw || '').trim()
  if (!url) return ''
  if (!/^https:\/\/(open\.feishu\.cn|open\.larksuite\.com)\//i.test(url)) return ''
  return url.slice(0, 500)
}

function sanitizeEvents(raw: unknown): Record<AdminNotifyEventId, boolean> {
  const src = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const out = { ...DEFAULT_ADMIN_NOTIFY_SETTINGS.events }
  for (const def of ADMIN_NOTIFY_EVENT_DEFS) {
    if (src[def.id] == null) continue
    out[def.id] = Boolean(src[def.id])
  }
  // 兼容旧版单一 price_monitor_enabled
  if (src.price_monitor != null) out.price_monitor = Boolean(src.price_monitor)
  return out
}

export function sanitizeAdminNotifySettings(raw: unknown): AdminNotifySettings {
  const src = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const base = DEFAULT_ADMIN_NOTIFY_SETTINGS
  // 可关注任意上游 model id（含本站未接入）；空则回落到本站在售默认名单
  const watched = (Array.isArray(src.watched_models) ? src.watched_models : base.watched_models)
    .map(item => String(item || '').trim().slice(0, 80))
    .filter((id, index, arr) => !!id && arr.indexOf(id) === index)
    .slice(0, 200)

  // 旧字段：price_monitor_enabled → events.price_monitor
  const eventsRaw = (src.events && typeof src.events === 'object')
    ? { ...(src.events as Record<string, unknown>) }
    : {}
  if (src.price_monitor_enabled != null && eventsRaw.price_monitor == null) {
    eventsRaw.price_monitor = Boolean(src.price_monitor_enabled)
  }

  return {
    feishu_enabled: src.feishu_enabled == null ? base.feishu_enabled : Boolean(src.feishu_enabled),
    feishu_webhook_url: sanitizeWebhookUrl(src.feishu_webhook_url ?? base.feishu_webhook_url),
    feishu_quiet_hours_enabled: src.feishu_quiet_hours_enabled == null
      ? base.feishu_quiet_hours_enabled
      : Boolean(src.feishu_quiet_hours_enabled),
    feishu_quiet_start_hour: clampInt(src.feishu_quiet_start_hour, 0, 23, base.feishu_quiet_start_hour),
    feishu_quiet_end_hour: clampInt(src.feishu_quiet_end_hour, 0, 23, base.feishu_quiet_end_hour),
    in_app_enabled: src.in_app_enabled == null ? base.in_app_enabled : Boolean(src.in_app_enabled),
    popup_enabled: src.popup_enabled == null ? base.popup_enabled : Boolean(src.popup_enabled),
    alert_cooldown_minutes: clampInt(src.alert_cooldown_minutes, 5, 24 * 60, base.alert_cooldown_minutes),
    balance_apimart_cny: clampInt(src.balance_apimart_cny, 1, 1_000_000, base.balance_apimart_cny),
    balance_linglu_cny: clampInt(src.balance_linglu_cny, 1, 1_000_000, base.balance_linglu_cny),
    balance_iblob_fail_count: clampInt(src.balance_iblob_fail_count, 1, 100, base.balance_iblob_fail_count),
    balance_iblob_fail_hours: clampInt(src.balance_iblob_fail_hours, 1, 72, base.balance_iblob_fail_hours),
    balance_check_interval_minutes: clampInt(src.balance_check_interval_minutes, 10, 24 * 60, base.balance_check_interval_minutes),
    queue_pending_threshold: clampInt(src.queue_pending_threshold, 5, 10_000, base.queue_pending_threshold),
    high_spend_credits_day: clampInt(src.high_spend_credits_day, 1000, 10_000_000, base.high_spend_credits_day),
    fail_aggregate_window_minutes: clampInt(src.fail_aggregate_window_minutes, 1, 120, base.fail_aggregate_window_minutes),
    fail_aggregate_min_count: clampInt(src.fail_aggregate_min_count, 1, 100, base.fail_aggregate_min_count),
    daily_digest_hour: clampInt(src.daily_digest_hour, 0, 23, base.daily_digest_hour),
    price_monitor_interval_minutes: clampInt(src.price_monitor_interval_minutes, 15, 24 * 60, base.price_monitor_interval_minutes),
    price_change_threshold_percent: clampInt(src.price_change_threshold_percent, 1, 100, base.price_change_threshold_percent),
    alert_cooldown_hours: clampInt(src.alert_cooldown_hours, 1, 72, base.alert_cooldown_hours),
    watched_models: watched.length ? watched : [...LINGLU_ENABLED_VIDEO_MODELS],
    notify_new_models: src.notify_new_models == null ? base.notify_new_models : Boolean(src.notify_new_models),
    events: sanitizeEvents(eventsRaw),
  }
}

export function getAdminNotifySettings(): AdminNotifySettings {
  try {
    const raw = getAppMeta(ADMIN_NOTIFY_SETTINGS_META_KEY)
    if (!raw) return sanitizeAdminNotifySettings(null)
    return sanitizeAdminNotifySettings(JSON.parse(raw))
  } catch {
    return sanitizeAdminNotifySettings(null)
  }
}

export function saveAdminNotifySettings(raw: unknown): AdminNotifySettings {
  const next = sanitizeAdminNotifySettings(raw)
  setAppMeta(ADMIN_NOTIFY_SETTINGS_META_KEY, JSON.stringify(next))
  return next
}

export function isAdminNotifyEventEnabled(eventId: AdminNotifyEventId, settings = getAdminNotifySettings()) {
  return settings.events?.[eventId] !== false
}

/** 当前北京时间小时 0–23 */
export function getBeijingHour(at: Date = new Date()): number {
  const stamp = at.toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' })
  const hour = Number(stamp.slice(11, 13))
  return Number.isFinite(hour) ? Math.min(23, Math.max(0, hour)) : at.getHours()
}

/**
 * 飞书 Webhook 是否处于夜间静默窗（默认 22:00 含～08:00 不含，北京时间）。
 * 跨午夜：hour >= start || hour < end；同日窗：hour >= start && hour < end。
 */
export function isAdminNotifyFeishuQuietHours(
  settings = getAdminNotifySettings(),
  at: Date = new Date(),
): boolean {
  if (!settings.feishu_quiet_hours_enabled) return false
  const start = Math.round(Number(settings.feishu_quiet_start_hour))
  const end = Math.round(Number(settings.feishu_quiet_end_hour))
  if (!Number.isFinite(start) || !Number.isFinite(end) || start === end) return false
  const hour = getBeijingHour(at)
  if (start > end) return hour >= start || hour < end
  return hour >= start && hour < end
}

export function adminNotifySettingsPublicView(settings = getAdminNotifySettings()) {
  const url = settings.feishu_webhook_url
  return {
    ...settings,
    /** 兼容旧前端字段 */
    price_monitor_enabled: settings.events.price_monitor !== false,
    feishu_webhook_configured: !!url,
    feishu_webhook_url_masked: url
      ? `${url.slice(0, 48)}…${url.slice(-8)}`
      : '',
    event_defs: ADMIN_NOTIFY_EVENT_DEFS,
  }
}
