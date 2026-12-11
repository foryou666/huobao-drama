import { getAppMeta, setAppMeta, sqlite } from '../db/index.js'
import { now } from '../utils/response.js'
import {
  ADMIN_NOTIFY_COOLDOWN_META_KEY,
  ADMIN_NOTIFY_EVENT_IDS,
  type AdminNotifyEventId,
} from '../constants/admin-notify.js'

const ADMIN_NOTIFY_EVENT_IDS_SET = new Set<string>(ADMIN_NOTIFY_EVENT_IDS)
import {
  getAdminNotifySettings,
  isAdminNotifyEventEnabled,
  isAdminNotifyFeishuQuietHours,
} from './admin-notify-settings.js'
import { sendFeishuWebhookText } from './feishu-webhook.js'

export type AdminNotificationLevel = 'info' | 'warning' | 'critical'
export type AdminNotificationCategory = AdminNotifyEventId | 'system' | 'test' | string

export type AdminNotificationRow = {
  id: number
  category: string
  level: string
  title: string
  body: string
  payload: string | null
  created_at: string
  read_at?: string | null
}

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS admin_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'info',
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    payload TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_admin_notifications_created_at
    ON admin_notifications(created_at);
  CREATE TABLE IF NOT EXISTS admin_notification_reads (
    notification_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    read_at TEXT NOT NULL,
    PRIMARY KEY (notification_id, user_id)
  );
`)

type CooldownStore = Record<string, string>

function readCooldownStore(): CooldownStore {
  try {
    const raw = getAppMeta(ADMIN_NOTIFY_COOLDOWN_META_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed as CooldownStore : {}
  } catch {
    return {}
  }
}

function writeCooldownStore(store: CooldownStore) {
  // 只保留最近 200 条指纹，避免 meta 膨胀
  const entries = Object.entries(store)
    .sort((a, b) => Date.parse(b[1] || '') - Date.parse(a[1] || ''))
    .slice(0, 200)
  setAppMeta(ADMIN_NOTIFY_COOLDOWN_META_KEY, JSON.stringify(Object.fromEntries(entries)))
}

export function isNotifyFingerprintCooling(fingerprint: string, minutes: number): boolean {
  const fp = String(fingerprint || '').trim()
  if (!fp || !(minutes > 0)) return false
  const store = readCooldownStore()
  const at = store[fp]
  if (!at) return false
  const age = Date.now() - Date.parse(at)
  return age >= 0 && age < minutes * 60_000
}

export function markNotifyFingerprint(fingerprint: string) {
  const fp = String(fingerprint || '').trim()
  if (!fp) return
  const store = readCooldownStore()
  store[fp] = now()
  writeCooldownStore(store)
}

export function createAdminNotification(input: {
  category: AdminNotificationCategory
  level?: AdminNotificationLevel
  title: string
  body: string
  payload?: Record<string, unknown> | null
}): AdminNotificationRow {
  const ts = now()
  const title = String(input.title || '').trim().slice(0, 120) || '系统通知'
  const body = String(input.body || '').trim().slice(0, 4000) || title
  const level = (input.level || 'info') as string
  const category = String(input.category || 'system')
  const payload = input.payload ? JSON.stringify(input.payload) : null
  const info = sqlite.prepare(`
    INSERT INTO admin_notifications (category, level, title, body, payload, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(category, level, title, body, payload, ts)
  return {
    id: Number(info.lastInsertRowid),
    category,
    level,
    title,
    body,
    payload,
    created_at: ts,
  }
}

export function listAdminNotifications(userId: number, opts?: {
  limit?: number
  unreadOnly?: boolean
  afterId?: number
}) {
  const limit = Math.min(100, Math.max(1, Math.round(Number(opts?.limit) || 30)))
  const afterId = Math.max(0, Math.round(Number(opts?.afterId) || 0))
  const rows = sqlite.prepare(`
    SELECT n.id, n.category, n.level, n.title, n.body, n.payload, n.created_at,
           r.read_at AS read_at
    FROM admin_notifications n
    LEFT JOIN admin_notification_reads r
      ON r.notification_id = n.id AND r.user_id = ?
    WHERE (? = 0 OR n.id > ?)
    ORDER BY n.id DESC
    LIMIT ?
  `).all(userId, afterId, afterId, limit) as AdminNotificationRow[]
  if (opts?.unreadOnly) return rows.filter(row => !row.read_at)
  return rows
}

export function countUnreadAdminNotifications(userId: number): number {
  const row = sqlite.prepare(`
    SELECT COUNT(1) AS c
    FROM admin_notifications n
    LEFT JOIN admin_notification_reads r
      ON r.notification_id = n.id AND r.user_id = ?
    WHERE r.read_at IS NULL
  `).get(userId) as { c: number } | undefined
  return Number(row?.c || 0)
}

export function markAdminNotificationsRead(userId: number, ids?: number[]) {
  const ts = now()
  const list = Array.isArray(ids)
    ? ids.map(id => Math.round(Number(id))).filter(id => id > 0)
    : null
  if (list && !list.length) return { updated: 0 }

  if (!list) {
    const unread = sqlite.prepare(`
      SELECT n.id AS id
      FROM admin_notifications n
      LEFT JOIN admin_notification_reads r
        ON r.notification_id = n.id AND r.user_id = ?
      WHERE r.read_at IS NULL
    `).all(userId) as Array<{ id: number }>
    const stmt = sqlite.prepare(`
      INSERT OR REPLACE INTO admin_notification_reads (notification_id, user_id, read_at)
      VALUES (?, ?, ?)
    `)
    const tx = sqlite.transaction(() => {
      for (const row of unread) stmt.run(row.id, userId, ts)
    })
    tx()
    return { updated: unread.length }
  }

  const stmt = sqlite.prepare(`
    INSERT OR REPLACE INTO admin_notification_reads (notification_id, user_id, read_at)
    VALUES (?, ?, ?)
  `)
  const tx = sqlite.transaction(() => {
    for (const id of list) stmt.run(id, userId, ts)
  })
  tx()
  return { updated: list.length }
}

/**
 * 统一告警出口：事件开关 + 冷却 + 站内 + 飞书
 */
export async function dispatchAdminAlert(input: {
  category: AdminNotificationCategory
  level?: AdminNotificationLevel
  title: string
  body: string
  payload?: Record<string, unknown> | null
  /** 强制推飞书（忽略 feishu_enabled，测试用） */
  forceFeishu?: boolean
  /** 跳过事件开关检查（测试） */
  forceEvent?: boolean
  /** 冷却指纹；不传则用 title+body 前缀 */
  fingerprint?: string
  /** 覆盖冷却分钟；0=不冷却 */
  cooldownMinutes?: number
}) {
  const settings = getAdminNotifySettings()
  const eventId = String(input.category || '') as AdminNotifyEventId
  if (!input.forceEvent && ADMIN_NOTIFY_EVENT_IDS_SET.has(eventId) && !isAdminNotifyEventEnabled(eventId, settings)) {
    return { skipped: 'event_disabled' as const, notification: null, feishu: null, settings }
  }

  const cooldownMin = input.cooldownMinutes != null
    ? input.cooldownMinutes
    : settings.alert_cooldown_minutes
  const fp = String(input.fingerprint || `${input.category}|${input.title}|${String(input.body || '').slice(0, 80)}`).slice(0, 240)
  if (cooldownMin > 0 && isNotifyFingerprintCooling(fp, cooldownMin)) {
    return { skipped: 'cooldown' as const, notification: null, feishu: null, settings }
  }

  let notification: AdminNotificationRow | null = null
  if (settings.in_app_enabled) {
    notification = createAdminNotification(input)
  }

  let feishu: { ok: boolean; message: string } | null = null
  /** 夜间只跳过飞书；站内通知照常写。测试 forceFeishu 不受静默约束。 */
  const quiet = !input.forceFeishu && isAdminNotifyFeishuQuietHours(settings)
  if (quiet) {
    feishu = { ok: false, message: 'quiet_hours' }
  } else if (settings.feishu_enabled || input.forceFeishu) {
    const text = [
      `【影光工场】${input.title}`,
      input.body,
      input.level ? `级别: ${input.level}` : '',
    ].filter(Boolean).join('\n')
    const result = await sendFeishuWebhookText(settings.feishu_webhook_url, text)
    feishu = { ok: result.ok, message: result.message }
  }

  if (cooldownMin > 0) markNotifyFingerprint(fp)

  return { skipped: null, notification, feishu, settings }
}
