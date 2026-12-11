import { Hono } from 'hono'
import { requireAdmin, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { success, badRequest } from '../utils/response.js'
import {
  getAdminNotifySettings,
  saveAdminNotifySettings,
  adminNotifySettingsPublicView,
} from '../services/admin-notify-settings.js'
import {
  listAdminNotifications,
  countUnreadAdminNotifications,
  markAdminNotificationsRead,
  dispatchAdminAlert,
} from '../services/admin-notifications.js'
import {
  runLingluPriceScan,
  getPriceMonitorBoard,
  syncUpstreamCostBaseline,
} from '../services/linglu-price-monitor.js'
import { runBlobdrawUpstreamScan } from '../services/blobdraw-price-monitor.js'
import {
  runUpstreamBalanceChecks,
  runQueueBacklogCheck,
  runHighSpendCheck,
  runDailyDigest,
  runWeeklyDigest,
  listDailyDigestArchives,
  resendDailyDigestArchive,
} from '../services/ops-notify.js'
import { ADMIN_NOTIFY_GROUP_LABELS } from '../constants/admin-notify.js'
import { LINGLU_ENABLED_VIDEO_MODELS, lingluVideoModelLabel } from '../constants/linglu.js'
import { sendFeishuWebhookText } from '../services/feishu-webhook.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', requireAdmin)

app.get('/settings', (c) => {
  return success(c, {
    settings: adminNotifySettingsPublicView(),
    group_labels: ADMIN_NOTIFY_GROUP_LABELS,
    model_choices: LINGLU_ENABLED_VIDEO_MODELS.map(id => ({
      id,
      label: lingluVideoModelLabel(id),
    })),
  })
})

app.put('/settings', async (c) => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const current = getAdminNotifySettings()
  const patch = (body.settings && typeof body.settings === 'object')
    ? body.settings as Record<string, unknown>
    : body
  const merged = {
    ...current,
    ...patch,
    events: {
      ...current.events,
      ...(patch.events && typeof patch.events === 'object'
        ? patch.events as Record<string, boolean>
        : {}),
    },
    // 留空表示不改 webhook
    feishu_webhook_url: patch.feishu_webhook_url === '' || patch.feishu_webhook_url == null
      ? (patch.clear_feishu_webhook ? '' : current.feishu_webhook_url)
      : patch.feishu_webhook_url,
  }
  if (patch.feishu_webhook_url === '***') {
    merged.feishu_webhook_url = current.feishu_webhook_url
  }
  const settings = saveAdminNotifySettings(merged)
  return success(c, { settings: adminNotifySettingsPublicView(settings) })
})

app.post('/feishu/test', async (c) => {
  const settings = getAdminNotifySettings()
  if (!settings.feishu_webhook_url) {
    return badRequest(c, '请先保存飞书 Webhook 地址')
  }
  const result = await sendFeishuWebhookText(
    settings.feishu_webhook_url,
    '【影光工场】飞书通知通道测试成功',
  )
  if (!result.ok) return badRequest(c, result.message || '飞书推送失败')
  await dispatchAdminAlert({
    category: 'test',
    level: 'info',
    title: '飞书测试通知',
    body: '飞书 Webhook 测试成功（同步写入站内通知）',
    forceFeishu: false,
    forceEvent: true,
    cooldownMinutes: 0,
  })
  return success(c, { ok: true })
})

app.get('/inbox', (c) => {
  const user = getAuthUser(c)
  const unreadOnly = c.req.query('unread') === '1'
  const afterId = Number(c.req.query('after_id') || 0)
  const limit = Number(c.req.query('limit') || 30)
  const items = listAdminNotifications(user.id, { unreadOnly, afterId, limit })
  return success(c, {
    items,
    unread: countUnreadAdminNotifications(user.id),
    popup_enabled: getAdminNotifySettings().popup_enabled,
  })
})

app.get('/inbox/unread-count', (c) => {
  const user = getAuthUser(c)
  return success(c, {
    unread: countUnreadAdminNotifications(user.id),
    popup_enabled: getAdminNotifySettings().popup_enabled,
  })
})

app.post('/inbox/read', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({})) as { ids?: number[]; all?: boolean }
  if (body.all) {
    return success(c, markAdminNotificationsRead(user.id))
  }
  return success(c, markAdminNotificationsRead(user.id, body.ids || []))
})

app.post('/price-monitor/scan', async (c) => {
  const body = await c.req.json().catch(() => ({})) as { force_alert?: boolean }
  const result = await runLingluPriceScan({ forceAlert: Boolean(body.force_alert) })
  const blobdraw = await runBlobdrawUpstreamScan()
  return success(c, { ...result, blobdraw })
})

app.get('/price-monitor/latest', async (c) => {
  const result = await runLingluPriceScan({ skipNotify: true })
  const blobdraw = await runBlobdrawUpstreamScan({ skipNotify: true })
  return success(c, { ...result, blobdraw })
})

app.get('/price-monitor/board', async (c) => {
  const board = await getPriceMonitorBoard()
  return success(c, board)
})

app.post('/price-monitor/sync-cost', async (c) => {
  const body = await c.req.json().catch(() => ({})) as {
    models?: string[]
    only_changed?: boolean
  }
  const hasModels = Array.isArray(body.models) && body.models.length > 0
  const result = await syncUpstreamCostBaseline({
    models: hasModels ? body.models : null,
    // 未指定型号时默认只同步「有价差」的；指定型号则强制同步这些
    onlyChanged: hasModels ? Boolean(body.only_changed) : body.only_changed !== false,
  })
  if (!result.ok) return badRequest(c, result.error || '同步失败')
  return success(c, result)
})

app.post('/ops/balance-check', async (c) => {
  const result = await runUpstreamBalanceChecks()
  return success(c, result)
})

app.post('/ops/queue-check', async (c) => {
  const result = await runQueueBacklogCheck()
  return success(c, result)
})

app.post('/ops/high-spend-check', async (c) => {
  const result = await runHighSpendCheck()
  return success(c, { items: result })
})

app.post('/ops/daily-digest', async (c) => {
  const body = await c.req.json().catch(() => ({})) as { force?: boolean }
  const result = await runDailyDigest(Boolean(body.force))
  return success(c, result)
})

app.get('/ops/daily-digests', (c) => {
  return success(c, listDailyDigestArchives())
})

app.post('/ops/daily-digests/:date/send', async (c) => {
  const result = await resendDailyDigestArchive(c.req.param('date'))
  if (!result.ok) return badRequest(c, result.error || '发送失败')
  return success(c, result)
})

app.post('/ops/weekly-digest', async (c) => {
  const body = await c.req.json().catch(() => ({})) as { force?: boolean }
  const result = await runWeeklyDigest(Boolean(body.force))
  return success(c, result)
})

export default app
