/**
 * 运维通知：充值/注册/失败聚合/余额/队列/高消耗/日报周报
 */
import { eq } from 'drizzle-orm'
import { db, getAppMeta, schema, setAppMeta, sqlite } from '../db/index.js'
import { now } from '../utils/response.js'
import {
  ADMIN_NOTIFY_DIGEST_META_KEY,
  ADMIN_NOTIFY_FAIL_BUCKET_META_KEY,
} from '../constants/admin-notify.js'
import { APIMART_DEFAULT_BASE_URL } from '../constants/apimart.js'
import { LINGLU_DEFAULT_BASE_URL } from '../constants/linglu.js'
import { getAdminNotifySettings } from './admin-notify-settings.js'
import { dispatchAdminAlert } from './admin-notifications.js'
import { findLingluVideoConfigRow } from './linglu-keys.js'
import { getApimartImageConfig } from './ai.js'
import { listBlobdrawVideoConfigRows } from '../utils/blobdraw-video-options.js'
import { probeBlobdrawKey } from './blobdraw-keys.js'
import { isPlaceholderApiKey } from '../utils/official-volcengine-video.js'

type FailBucket = {
  count: number
  first_at: string
  last_at: string
  sample: string
  provider?: string
  user_ids: number[]
}

type FailBucketStore = Record<string, FailBucket>

function readFailBuckets(): FailBucketStore {
  try {
    const raw = getAppMeta(ADMIN_NOTIFY_FAIL_BUCKET_META_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed as FailBucketStore : {}
  } catch {
    return {}
  }
}

function writeFailBuckets(store: FailBucketStore) {
  const entries = Object.entries(store)
    .sort((a, b) => Date.parse(b[1].last_at) - Date.parse(a[1].last_at))
    .slice(0, 100)
  setAppMeta(ADMIN_NOTIFY_FAIL_BUCKET_META_KEY, JSON.stringify(Object.fromEntries(entries)))
}

function classifyFailSeverity(message: string): 'warning' | 'critical' {
  const m = String(message || '')
  if (/insufficient|余额不足|402|unauthorized|401|403|invalid.?api.?key|鉴权|未配置/i.test(m)) {
    return 'critical'
  }
  return 'warning'
}

function normalizeFailKey(kind: 'image' | 'video', provider: string, message: string) {
  const msg = String(message || '')
    .replace(/\b[0-9a-f]{8,}\b/gi, '#')
    .replace(/\d+/g, 'N')
    .slice(0, 120)
  return `${kind}|${provider || 'unknown'}|${msg}`
}

async function flushFailBucket(key: string, bucket: FailBucket, eventId: 'image_failed' | 'video_failed') {
  const level = classifyFailSeverity(bucket.sample)
  const kind = eventId === 'image_failed' ? '生图' : '生视频'
  await dispatchAdminAlert({
    category: eventId,
    level,
    title: `${kind}失败 ×${bucket.count}`,
    body: [
      `供应商: ${bucket.provider || '-'}`,
      `样本: ${bucket.sample}`,
      `窗口: ${bucket.first_at} ~ ${bucket.last_at}`,
      bucket.user_ids.length ? `涉及用户: ${bucket.user_ids.slice(0, 8).join(', ')}` : '',
    ].filter(Boolean).join('\n'),
    payload: { key, ...bucket },
    fingerprint: `fail|${key}`,
    cooldownMinutes: getAdminNotifySettings().fail_aggregate_window_minutes,
  })
  if (level === 'critical' && /401|403|unauthorized|invalid.?api.?key|鉴权/i.test(bucket.sample)) {
    await dispatchAdminAlert({
      category: 'upstream_auth_fail',
      level: 'critical',
      title: '上游鉴权失败',
      body: `${bucket.provider || '-'} · ${bucket.sample}`,
      fingerprint: `auth|${bucket.provider}|${bucket.sample.slice(0, 60)}`,
    })
  }
}

/** 生成失败：聚合后通知 */
export function notifyGenerationFailed(input: {
  kind: 'image' | 'video'
  id: number
  provider?: string | null
  userId?: number | null
  errorMsg: string
}) {
  try {
    const settings = getAdminNotifySettings()
    const eventId = input.kind === 'image' ? 'image_failed' : 'video_failed'
    const provider = String(input.provider || '').trim() || 'unknown'
    const sample = String(input.errorMsg || '').trim().slice(0, 240) || 'failed'
    const key = normalizeFailKey(input.kind, provider, sample)
    const store = readFailBuckets()
    const ts = now()
    const windowMs = settings.fail_aggregate_window_minutes * 60_000
    const prev = store[key]
    if (prev && Date.now() - Date.parse(prev.first_at) > windowMs) {
      // 旧窗口丢弃，重新计数
      delete store[key]
    }
    const bucket = store[key] || {
      count: 0,
      first_at: ts,
      last_at: ts,
      sample,
      provider,
      user_ids: [],
    }
    bucket.count += 1
    bucket.last_at = ts
    bucket.sample = sample
    bucket.provider = provider
    if (input.userId && !bucket.user_ids.includes(input.userId)) {
      bucket.user_ids.push(input.userId)
      bucket.user_ids = bucket.user_ids.slice(0, 20)
    }
    store[key] = bucket
    writeFailBuckets(store)

    const shouldFlush = bucket.count >= settings.fail_aggregate_min_count
      || classifyFailSeverity(sample) === 'critical'
    if (shouldFlush) {
      void flushFailBucket(key, bucket, eventId).then(() => {
        const next = readFailBuckets()
        delete next[key]
        writeFailBuckets(next)
      }).catch(() => {})
    }
  } catch {
    /* 通知失败不影响主流程 */
  }
}

export async function notifyRechargePaid(input: {
  userId: number
  orderNo: string
  credits: number
  amountYuan: number
  provider?: string
  packageId?: string | null
}) {
  let username = `#${input.userId}`
  try {
    const [u] = db.select({
      username: schema.users.username,
      displayName: schema.users.displayName,
    }).from(schema.users).where(eq(schema.users.id, input.userId)).all()
    if (u) username = u.displayName || u.username || username
  } catch { /* ignore */ }

  await dispatchAdminAlert({
    category: 'recharge_paid',
    level: 'info',
    title: `充值到账 ${input.amountYuan}`,
    body: [
      `用户: ${username} (#${input.userId})`,
      `订单: ${input.orderNo}`,
      `积分: +${input.credits}`,
      input.provider ? `渠道: ${input.provider}` : '',
      input.packageId ? `套餐: ${input.packageId}` : '',
    ].filter(Boolean).join('\n'),
    fingerprint: `recharge|${input.orderNo}`,
    cooldownMinutes: 0,
  })
}

export async function notifyUserRegistered(input: {
  userId: number
  username: string
  displayName?: string | null
  signupSource?: string | null
}) {
  await dispatchAdminAlert({
    category: 'user_register',
    level: 'info',
    title: '新用户注册',
    body: [
      `用户: ${input.displayName || input.username} (#${input.userId})`,
      `账号: ${input.username}`,
      input.signupSource ? `来源: ${input.signupSource}` : '来源: 普通注册',
    ].join('\n'),
    fingerprint: `register|${input.userId}`,
    cooldownMinutes: 0,
  })
}

export async function notifyScriptWorkshopOrder(input: {
  userId: number
  orderNo: string
  scriptId: number
  scriptTitle: string
  tier: string
  tierLabel: string
  priceYuan: number
  creditsCost: number
}) {
  let username = `#${input.userId}`
  try {
    const [u] = db.select({
      username: schema.users.username,
      displayName: schema.users.displayName,
    }).from(schema.users).where(eq(schema.users.id, input.userId)).all()
    if (u) username = u.displayName || u.username || username
  } catch { /* ignore */ }

  await dispatchAdminAlert({
    category: 'script_workshop_order',
    level: 'info',
    title: `剧本工场新单 ${input.tierLabel} ${input.priceYuan}`,
    body: [
      `用户: ${username} (#${input.userId})`,
      `剧本: 《${input.scriptTitle}》（#${input.scriptId}）`,
      `档位: ${input.tierLabel}`,
      `金额: ${input.priceYuan}`,
      `积分: ${input.creditsCost}`,
      `订单: ${input.orderNo}`,
      '状态: 待人工确权',
    ].join('\n'),
    fingerprint: `script_workshop|${input.orderNo}`,
    cooldownMinutes: 0,
  })
}

export async function notifyRefundAnomaly(input: {
  title: string
  body: string
  fingerprint?: string
}) {
  await dispatchAdminAlert({
    category: 'refund_anomaly',
    level: 'critical',
    title: input.title,
    body: input.body,
    fingerprint: input.fingerprint || `refund|${input.title}|${input.body.slice(0, 60)}`,
  })
}

export async function notifyStorageFail(input: {
  title: string
  body: string
  fingerprint?: string
}) {
  await dispatchAdminAlert({
    category: 'storage_fail',
    level: 'critical',
    title: input.title,
    body: input.body,
    fingerprint: input.fingerprint || `storage|${input.title}`,
  })
}

async function fetchLingluBalanceYuan(): Promise<{ ok: boolean; yuan: number | null; detail: string }> {
  const row = findLingluVideoConfigRow()
  const apiKey = String(row?.apiKey || process.env.LINGLU_API_KEY || '').trim()
  if (!apiKey || isPlaceholderApiKey(apiKey)) {
    return { ok: false, yuan: null, detail: '未配置灵鹿 API Key' }
  }
  const base = String(row?.baseUrl || LINGLU_DEFAULT_BASE_URL).replace(/\/+$/, '')
  try {
    const res = await fetch(`${base}/v1/balance`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    })
    const json = await res.json().catch(() => null) as any
    if (!res.ok) {
      return { ok: false, yuan: null, detail: `HTTP ${res.status} ${json?.error?.message || json?.message || ''}` }
    }
    const points = Number(json?.available_points)
    if (!Number.isFinite(points)) {
      return { ok: false, yuan: null, detail: '余额字段缺失' }
    }
    // 灵鹿：100 积分 = 1 元
    return { ok: true, yuan: Math.round((points / 100) * 100) / 100, detail: `${points} 积分` }
  } catch (err: any) {
    return { ok: false, yuan: null, detail: String(err?.message || err) }
  }
}

/** Apimart 控制台余额对应 remain_credits（约 remain_balance×10），不是 remain_balance */
function pickApimartDisplayBalance(json: any, scope: '账户' | 'Key'): { yuan: number; detail: string } | null {
  const credits = Number(json?.remain_credits ?? json?.data?.remain_credits)
  if (Number.isFinite(credits) && credits >= 0) {
    const usedCredits = Number(json?.used_credits ?? json?.data?.used_credits)
    const detail = Number.isFinite(usedCredits)
      ? `${scope} remain_credits=${credits}（used_credits=${usedCredits}）`
      : `${scope} remain_credits=${credits}`
    return { yuan: Math.round(credits * 100) / 100, detail }
  }
  const remain = Number(json?.remain_balance ?? json?.data?.remain_balance)
  if (Number.isFinite(remain) && remain >= 0) {
    // 缺 credits 时按控制台比例放大：balance×10 ≈ credits
    const scaled = Math.round(remain * 10 * 100) / 100
    return { yuan: scaled, detail: `${scope} remain_balance=${remain}×10` }
  }
  return null
}

async function fetchApimartBalanceYuan(): Promise<{ ok: boolean; yuan: number | null; detail: string }> {
  const cfg = getApimartImageConfig()
  const apiKey = String(cfg?.apiKey || process.env.APIMART_API_KEY || '').trim()
  if (!apiKey || isPlaceholderApiKey(apiKey)) {
    return { ok: false, yuan: null, detail: '未配置 Apimart API Key' }
  }
  const base = String(cfg?.baseUrl || APIMART_DEFAULT_BASE_URL).replace(/\/+$/, '')
  const headers = { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }
  try {
    // Key 级 /v1/balance 常返回 unlimited_quota=true（remain=-1），告警要用账户级余额
    const userRes = await fetch(`${base}/v1/user/balance`, {
      headers,
      signal: AbortSignal.timeout(20_000),
    })
    const userJson = await userRes.json().catch(() => null) as any
    if (userRes.ok) {
      const picked = pickApimartDisplayBalance(userJson, '账户')
      if (picked) return { ok: true, ...picked }
    }

    const res = await fetch(`${base}/v1/balance`, {
      headers,
      signal: AbortSignal.timeout(20_000),
    })
    const json = await res.json().catch(() => null) as any
    if (!res.ok) {
      const msg = userRes.ok
        ? (json?.error?.message || json?.message || `HTTP ${res.status}`)
        : (userJson?.error?.message || userJson?.message || json?.error?.message || json?.message || `HTTP ${userRes.status}`)
      return { ok: false, yuan: null, detail: String(msg).slice(0, 120) }
    }
    // Token 无限配额时不要写成「无限额度」——账户仍可能有余额上限；上面 user/balance 已优先
    if (json?.unlimited_quota) {
      return {
        ok: false,
        yuan: null,
        detail: 'Key 为无限配额，但账户余额接口无有效数值',
      }
    }
    const picked = pickApimartDisplayBalance(json, 'Key')
    if (picked) return { ok: true, ...picked }
    return { ok: false, yuan: null, detail: '余额字段缺失' }
  } catch (err: any) {
    return { ok: false, yuan: null, detail: String(err?.message || err) }
  }
}

export type UpstreamBalanceSnapshot = {
  scanned_at: string
  apimart: { ok: boolean; yuan: number | null; detail: string }
  linglu: { ok: boolean; yuan: number | null; detail: string }
  iblob: {
    ok: boolean
    detail: string
    keys_ok: number
    keys_total: number
    balance_fail_count: number
  }
}

function countIblobBalanceFails(hours: number): number {
  const since = new Date(Date.now() - Math.max(1, hours) * 3600_000).toISOString()
  const row = sqlite.prepare(`
    SELECT COUNT(1) AS c FROM video_generations
    WHERE status = 'failed'
      AND provider IN ('blobdraw','iblob','blob_draw')
      AND created_at >= ?
      AND (
        error_msg LIKE '%余额%'
        OR error_msg LIKE '%积分不足%'
        OR error_msg LIKE '%额度不足%'
        OR error_msg LIKE '%insufficient%'
        OR error_msg LIKE '%402%'
        OR error_msg LIKE '%balance%'
        OR error_msg LIKE '%credit%'
        OR error_msg LIKE '%quota%'
      )
  `).get(since) as { c: number } | undefined
  return Number(row?.c || 0)
}

/** 采集三家上游余额/可用性快照（供巡检与日报） */
export async function collectUpstreamBalanceSnapshot(): Promise<UpstreamBalanceSnapshot> {
  const linglu = await fetchLingluBalanceYuan()
  const apimart = await fetchApimartBalanceYuan()
  const settings = getAdminNotifySettings()
  const blobRows = listBlobdrawVideoConfigRows()
  let keysOk = 0
  const errors: string[] = []
  for (const row of blobRows.slice(0, 5)) {
    const probe = await probeBlobdrawKey({ baseUrl: row.baseUrl, apiKey: row.apiKey })
    if (probe.ok) keysOk += 1
    else errors.push(`${row.name || row.id}: ${probe.error || '探测失败'}`)
  }
  const balanceFailCount = countIblobBalanceFails(settings.balance_iblob_fail_hours)
  const keysTotal = Math.min(blobRows.length, 5)
  const iblob = {
    ok: blobRows.length === 0 ? false : keysOk === keysTotal && balanceFailCount < settings.balance_iblob_fail_count,
    // iblob API Key 无公开余额接口；勿把探测结果伪装成余额数字
    detail: blobRows.length === 0
      ? '未配置 iblob Key'
      : (errors.length
        ? `无余额接口；Key 探测失败：${errors.join('；')}`
        : `无余额接口；Key ${keysOk}/${keysTotal} 可用；近 ${settings.balance_iblob_fail_hours}h 余额类失败 ${balanceFailCount}`),
    keys_ok: keysOk,
    keys_total: keysTotal,
    balance_fail_count: balanceFailCount,
  }
  const snap: UpstreamBalanceSnapshot = {
    scanned_at: now(),
    apimart,
    linglu,
    iblob,
  }
  setAppMeta('ops_upstream_balance_snapshot_v1', JSON.stringify(snap))
  return snap
}

function formatBalanceLines(snap: UpstreamBalanceSnapshot) {
  const a = snap.apimart.ok
    ? (snap.apimart.yuan == null ? `Apimart: ${snap.apimart.detail}` : `Apimart: ${snap.apimart.yuan}`)
    : `Apimart: 查询失败（${snap.apimart.detail}）`
  const l = snap.linglu.ok
    ? (snap.linglu.yuan == null ? `灵鹿: ${snap.linglu.detail}` : `灵鹿: ${snap.linglu.yuan}`)
    : `灵鹿: 查询失败（${snap.linglu.detail}）`
  const i = `iblob: ${snap.iblob.detail}`
  return [a, l, i]
}

export async function runUpstreamBalanceChecks() {
  const settings = getAdminNotifySettings()
  const snap = await collectUpstreamBalanceSnapshot()

  if (!snap.linglu.ok) {
    await dispatchAdminAlert({
      category: 'upstream_balance_linglu',
      level: 'critical',
      title: '灵鹿余额查询失败',
      body: snap.linglu.detail,
      fingerprint: `linglu-balance-err|${snap.linglu.detail.slice(0, 80)}`,
    })
  } else if (snap.linglu.yuan != null && snap.linglu.yuan <= settings.balance_linglu_cny) {
    await dispatchAdminAlert({
      category: 'upstream_balance_linglu',
      level: 'critical',
      title: `灵鹿余额偏低 ${snap.linglu.yuan}`,
      body: `当前约 ${snap.linglu.yuan}（${snap.linglu.detail}），阈值 ${settings.balance_linglu_cny}`,
      fingerprint: `linglu-balance-low|${Math.floor(snap.linglu.yuan)}`,
    })
  }

  if (!snap.apimart.ok) {
    await dispatchAdminAlert({
      category: 'upstream_balance_apimart',
      level: 'critical',
      title: 'Apimart 余额查询失败',
      body: snap.apimart.detail,
      fingerprint: `apimart-balance-err|${snap.apimart.detail.slice(0, 80)}`,
    })
  } else if (snap.apimart.yuan != null && snap.apimart.yuan <= settings.balance_apimart_cny) {
    await dispatchAdminAlert({
      category: 'upstream_balance_apimart',
      level: 'critical',
      title: `Apimart 余额偏低 ${snap.apimart.yuan}`,
      body: `当前约 ${snap.apimart.yuan}（${snap.apimart.detail}），阈值 ${settings.balance_apimart_cny}`,
      fingerprint: `apimart-balance-low|${Math.floor(snap.apimart.yuan)}`,
    })
  }

  if (snap.iblob.keys_total > 0 && snap.iblob.keys_ok < snap.iblob.keys_total) {
    await dispatchAdminAlert({
      category: 'upstream_balance_iblob',
      level: 'critical',
      title: 'iblob Key 不可用',
      body: snap.iblob.detail,
      fingerprint: `iblob-probe|${snap.iblob.detail.slice(0, 80)}`,
    })
    await dispatchAdminAlert({
      category: 'upstream_auth_fail',
      level: 'critical',
      title: 'iblob 鉴权/可用性失败',
      body: snap.iblob.detail,
      fingerprint: `iblob-auth|${snap.iblob.detail.slice(0, 80)}`,
    })
  } else if (snap.iblob.balance_fail_count >= settings.balance_iblob_fail_count) {
    await dispatchAdminAlert({
      category: 'upstream_balance_iblob',
      level: 'critical',
      title: `iblob 余额类失败偏多 ×${snap.iblob.balance_fail_count}`,
      body: `近 ${settings.balance_iblob_fail_hours} 小时余额/402 类失败 ${snap.iblob.balance_fail_count} 条（阈值 ${settings.balance_iblob_fail_count}）。iblob 无公开余额接口，以此作为余额告警代理。`,
      fingerprint: `iblob-bal-fail|${Math.floor(snap.iblob.balance_fail_count / settings.balance_iblob_fail_count)}`,
    })
  }

  return snap
}

export async function runQueueBacklogCheck() {
  const settings = getAdminNotifySettings()
  const video = sqlite.prepare(`
    SELECT COUNT(1) AS c FROM video_generations
    WHERE status IN ('pending','processing') AND deleted_at IS NULL
  `).get() as { c: number }
  const image = sqlite.prepare(`
    SELECT COUNT(1) AS c FROM image_generations
    WHERE status IN ('pending','processing')
  `).get() as { c: number }
  const pending = Number(video?.c || 0) + Number(image?.c || 0)
  if (pending >= settings.queue_pending_threshold) {
    await dispatchAdminAlert({
      category: 'queue_backlog',
      level: 'warning',
      title: `队列积压 ${pending}`,
      body: `视频排队/处理中 ${video?.c || 0}，生图 ${image?.c || 0}（阈值 ${settings.queue_pending_threshold}）`,
      fingerprint: `queue|${Math.floor(pending / 10)}`,
    })
  }
  return { pending, video: Number(video?.c || 0), image: Number(image?.c || 0) }
}

export async function runHighSpendCheck() {
  const settings = getAdminNotifySettings()
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const startIso = start.toISOString()
  const rows = sqlite.prepare(`
    SELECT user_id AS userId, SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END) AS spent
    FROM credit_transactions
    WHERE created_at >= ?
      AND type IN ('consume','charge','debit')
    GROUP BY user_id
    HAVING spent >= ?
    ORDER BY spent DESC
    LIMIT 10
  `).all(startIso, settings.high_spend_credits_day) as Array<{ userId: number; spent: number }>

  for (const row of rows) {
    let name = `#${row.userId}`
    try {
      const [u] = db.select({
        username: schema.users.username,
        displayName: schema.users.displayName,
      }).from(schema.users).where(eq(schema.users.id, row.userId)).all()
      if (u) name = u.displayName || u.username || name
    } catch { /* ignore */ }
    await dispatchAdminAlert({
      category: 'high_spend_user',
      level: 'warning',
      title: `高消耗用户 ${name}`,
      body: `今日已消耗 ${row.spent} 积分（阈值 ${settings.high_spend_credits_day}）`,
      fingerprint: `highspend|${startIso.slice(0, 10)}|${row.userId}`,
      cooldownMinutes: 6 * 60,
    })
  }
  return rows
}

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS daily_digest_archives (
    digest_date TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    range_start TEXT,
    range_end TEXT,
    source TEXT NOT NULL DEFAULT 'sent',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    sent_at TEXT
  );
`)

const DIGEST_HISTORY_DAYS = 30

/** 运营汇总统一按北京时间，避免 toISOString() 把标题标成 UTC 前一天 */
const DIGEST_TZ_OFFSET = '+08:00'

function cstYmd(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const get = (type: string) => parts.find(p => p.type === type)?.value || '00'
  return `${get('year')}-${get('month')}-${get('day')}`
}

function cstHour(date = new Date()): number {
  const hour = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    hour: 'numeric',
    hour12: false,
  }).format(date)
  return Number(hour) % 24
}

function shiftCstYmd(ymd: string, days: number): string {
  const base = new Date(`${ymd}T12:00:00${DIGEST_TZ_OFFSET}`)
  base.setTime(base.getTime() + days * 86_400_000)
  return cstYmd(base)
}

function cstMidnightIso(ymd: string): string {
  return new Date(`${ymd}T00:00:00${DIGEST_TZ_OFFSET}`).toISOString()
}

/** daysAgoEnd=0 且 dayCount=1 且 untilNow 时：当天 00:00 → 现在 */
function dayRange(daysAgoEnd: number, dayCount: number, opts?: { untilNow?: boolean }) {
  const today = cstYmd()
  const endYmd = shiftCstYmd(today, -daysAgoEnd)
  const startYmd = shiftCstYmd(endYmd, -(dayCount - 1))
  const endIso = opts?.untilNow && daysAgoEnd === 0
    ? new Date().toISOString()
    : cstMidnightIso(shiftCstYmd(endYmd, 1))
  return {
    start: cstMidnightIso(startYmd),
    end: endIso,
    label: startYmd,
  }
}

function rangeForYmd(ymd: string) {
  const today = cstYmd()
  return {
    start: cstMidnightIso(ymd),
    end: ymd === today ? new Date().toISOString() : cstMidnightIso(shiftCstYmd(ymd, 1)),
    label: ymd,
  }
}

function digestUserLabel(username: string, displayName: string): string {
  const login = String(username || '').trim()
  const nick = String(displayName || '').trim()
  if (login && nick && login !== nick) return `${login}（${nick}）`
  return login || nick || '未知'
}

function creditSpendLines(range: { start: string; end: string }, daySpan: number): string[] {
  const total = sqlite.prepare(`
    SELECT COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS spent
    FROM credit_transactions
    WHERE created_at >= ? AND created_at < ?
      AND type IN ('consume','charge','debit')
  `).get(range.start, range.end) as { spent: number }
  const top = sqlite.prepare(`
    SELECT
      COALESCE(NULLIF(TRIM(u.username), ''), '#' || ct.user_id) AS username,
      TRIM(COALESCE(u.display_name, '')) AS display_name,
      SUM(CASE WHEN ct.amount < 0 THEN -ct.amount ELSE 0 END) AS spent
    FROM credit_transactions ct
    LEFT JOIN users u ON u.id = ct.user_id
    WHERE ct.created_at >= ? AND ct.created_at < ?
      AND ct.type IN ('consume','charge','debit')
    GROUP BY ct.user_id
    HAVING spent > 0
    ORDER BY spent DESC
    LIMIT 10
  `).all(range.start, range.end) as Array<{ username: string; display_name: string; spent: number }>
  const head = daySpan === 1 ? '全站积分消耗' : '区间积分消耗'
  const rank = top.length
    ? top.map(row => `  · ${digestUserLabel(row.username, row.display_name)}：${Number(row.spent) || 0}`)
    : ['  · 无']
  return [
    `${head}: ${Number(total?.spent || 0)}`,
    '消耗排行:',
    ...rank,
  ]
}

async function buildDigestBody(range: { start: string; end: string }, opts?: { includeBalance?: boolean }) {
  const recharge = sqlite.prepare(`
    SELECT COUNT(1) AS c, COALESCE(SUM(amount_fen),0) AS fen, COALESCE(SUM(credits),0) AS credits
    FROM payment_orders
    WHERE status = 'paid' AND paid_at >= ? AND paid_at < ?
  `).get(range.start, range.end) as { c: number; fen: number; credits: number }

  const users = sqlite.prepare(`
    SELECT COUNT(1) AS c FROM users
    WHERE created_at >= ? AND created_at < ?
  `).get(range.start, range.end) as { c: number }

  const videos = sqlite.prepare(`
    SELECT
      SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS ok,
      SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS fail,
      COUNT(1) AS total
    FROM video_generations
    WHERE created_at >= ? AND created_at < ?
  `).get(range.start, range.end) as { ok: number; fail: number; total: number }

  const images = sqlite.prepare(`
    SELECT
      SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS ok,
      SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS fail,
      COUNT(1) AS total
    FROM image_generations
    WHERE created_at >= ? AND created_at < ?
  `).get(range.start, range.end) as { ok: number; fail: number; total: number }

  const topErrors = sqlite.prepare(`
    SELECT substr(error_msg,1,80) AS msg, COUNT(1) AS c
    FROM video_generations
    WHERE status='failed' AND created_at >= ? AND created_at < ?
      AND error_msg IS NOT NULL AND error_msg != ''
    GROUP BY substr(error_msg,1,80)
    ORDER BY c DESC
    LIMIT 5
  `).all(range.start, range.end) as Array<{ msg: string; c: number }>

  const yuan = Math.round((Number(recharge?.fen || 0) / 100) * 100) / 100

  const workshopRange = sqlite.prepare(`
    SELECT
      COUNT(1) AS total,
      SUM(CASE WHEN status='pending_rights' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status='fulfilled' THEN 1 ELSE 0 END) AS fulfilled,
      SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled,
      COALESCE(SUM(credits_cost),0) AS credits,
      COALESCE(SUM(price_yuan),0) AS price
    FROM script_workshop_orders
    WHERE created_at >= ? AND created_at < ?
  `).get(range.start, range.end) as {
    total: number; pending: number; fulfilled: number; cancelled: number; credits: number; price: number
  }

  const workshopBacklog = sqlite.prepare(`
    SELECT COUNT(1) AS c FROM script_workshop_orders WHERE status = 'pending_rights'
  `).get() as { c: number }

  const workshopByTier = sqlite.prepare(`
    SELECT tier, COUNT(1) AS c
    FROM script_workshop_orders
    WHERE created_at >= ? AND created_at < ?
    GROUP BY tier
    ORDER BY c DESC
  `).all(range.start, range.end) as Array<{ tier: string; c: number }>

  const tierLabel = (t: string) => ({ junior: '初级', middle: '中级', senior: '高级' } as Record<string, string>)[t] || t

  const rankingLatest = sqlite.prepare(`
    SELECT ranking_date, board_count, item_count, uploaded_at
    FROM drama_ranking_snapshots
    ORDER BY ranking_date DESC
    LIMIT 1
  `).get() as { ranking_date: string; board_count: number; item_count: number; uploaded_at: string } | undefined

  const rankingInRange = sqlite.prepare(`
    SELECT ranking_date, board_count, item_count, uploaded_at
    FROM drama_ranking_snapshots
    WHERE ranking_date >= date(?) AND ranking_date < date(?)
    ORDER BY ranking_date DESC
  `).all(range.start.slice(0, 10), range.end.slice(0, 10)) as Array<{
    ranking_date: string; board_count: number; item_count: number; uploaded_at: string
  }>

  const catalogCount = sqlite.prepare(`SELECT COUNT(1) AS c FROM drama_catalog`).get() as { c: number } | undefined

  const daySpan = Math.max(1, Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86_400_000))
  const expectRankDate = range.label
  const hasExpectRank = rankingInRange.some(r => r.ranking_date === expectRankDate)
    || (daySpan === 1 && rankingLatest?.ranking_date === expectRankDate)

  let balanceLines: string[] = []
  if (opts?.includeBalance === false) {
    balanceLines = ['上游余额: 历史补存未重采']
  } else {
    try {
      const snap = await collectUpstreamBalanceSnapshot()
      balanceLines = ['上游余额:', ...formatBalanceLines(snap).map(line => `  · ${line}`)]
    } catch (err: any) {
      balanceLines = [`上游余额: 采集失败（${String(err?.message || err).slice(0, 80)}）`]
    }
  }

  const workshopTierText = workshopByTier.length
    ? workshopByTier.map(r => `${tierLabel(r.tier)}×${r.c}`).join(' / ')
    : '无'

  const rankingCoverLine = daySpan === 1
    ? (hasExpectRank ? `覆盖 ${expectRankDate}: 已入库` : `覆盖 ${expectRankDate}: 缺失`)
    : `区间入库 ${rankingInRange.length}/${daySpan} 日`

  const rankingStatus = rankingLatest
    ? [
        `最新日: ${rankingLatest.ranking_date}（榜 ${rankingLatest.board_count} / 条 ${rankingLatest.item_count}）`,
        `上传: ${String(rankingLatest.uploaded_at || '').replace('T', ' ').slice(0, 19)}`,
        rankingCoverLine,
        `剧目库: ${catalogCount?.c || 0}`,
      ]
    : ['暂无榜单快照']

  const lines = [
    `充值: ${recharge?.c || 0} 笔 / ${yuan} / +${recharge?.credits || 0} 积分`,
    ...creditSpendLines(range, daySpan),
    `新用户: ${users?.c || 0}`,
    `视频: 完成 ${videos?.ok || 0} / 失败 ${videos?.fail || 0} / 合计 ${videos?.total || 0}`,
    `生图: 完成 ${images?.ok || 0} / 失败 ${images?.fail || 0} / 合计 ${images?.total || 0}`,
    `剧本工场: 新单 ${workshopRange?.total || 0}（待确权 ${workshopRange?.pending || 0} / 已下发 ${workshopRange?.fulfilled || 0} / 取消 ${workshopRange?.cancelled || 0}）`,
    `  · 档位 ${workshopTierText}；金额 ${workshopRange?.price || 0} / 积分 ${workshopRange?.credits || 0}`,
    `  · 当前待确权积压 ${workshopBacklog?.c || 0}`,
    '数据天眼:',
    ...rankingStatus.map(line => `  · ${line}`),
    ...balanceLines,
  ]
  if (topErrors.length) {
    lines.push('视频失败 Top:')
    for (const row of topErrors) lines.push(`  · ×${row.c} ${row.msg}`)
  }
  return lines.join('\n')
}

function saveDailyDigestArchive(input: {
  date: string
  title: string
  body: string
  rangeStart: string
  rangeEnd: string
  source: 'sent' | 'backfill'
  sentAt?: string | null
  overwrite: boolean
}) {
  const ts = now()
  const existing = sqlite.prepare(`
    SELECT sent_at FROM daily_digest_archives WHERE digest_date = ?
  `).get(input.date) as { sent_at: string | null } | undefined
  if (existing && !input.overwrite) return
  const sentAt = input.sentAt === undefined
    ? (existing?.sent_at || null)
    : (input.sentAt || existing?.sent_at || null)
  sqlite.prepare(`
    INSERT INTO daily_digest_archives (
      digest_date, title, body, range_start, range_end, source, created_at, updated_at, sent_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(digest_date) DO UPDATE SET
      title = excluded.title,
      body = excluded.body,
      range_start = excluded.range_start,
      range_end = excluded.range_end,
      source = excluded.source,
      updated_at = excluded.updated_at,
      sent_at = excluded.sent_at
  `).run(
    input.date,
    input.title,
    input.body,
    input.rangeStart,
    input.rangeEnd,
    input.source,
    ts,
    ts,
    sentAt,
  )
}

const DIGEST_RANK_LABEL_KEY = 'daily_digest_rank_label_v2'
let digestMaintainRunning = false

function recentDigestDates() {
  const today = cstYmd()
  return Array.from({ length: DIGEST_HISTORY_DAYS }, (_, i) => shiftCstYmd(today, -i))
}

function patchDigestSpendNames(body: string, date: string): string | null {
  if (!/(?:全站|区间)积分消耗:/.test(body)) return null
  const range = rangeForYmd(date)
  const daySpan = Math.max(1, Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86_400_000))
  const block = creditSpendLines(range, daySpan).join('\n')
  const next = body.replace(
    /(?:全站|区间)积分消耗:.*\n消耗排行:\n(?:  · .*\n)*/,
    `${block}\n`,
  )
  return next === body ? null : next
}

function scheduleDigestMaintenance() {
  if (digestMaintainRunning) return
  digestMaintainRunning = true
  setTimeout(() => {
    void runDigestMaintenance().finally(() => {
      digestMaintainRunning = false
    })
  }, 0)
}

async function runDigestMaintenance() {
  const dates = recentDigestDates()
  const needNameRefresh = getAppMeta(DIGEST_RANK_LABEL_KEY) !== '1'
  let failed = false
  for (const date of dates) {
    try {
      const row = sqlite.prepare(`
        SELECT body, source FROM daily_digest_archives WHERE digest_date = ?
      `).get(date) as { body: string; source: string } | undefined
      if (!row) {
        const range = rangeForYmd(date)
        const body = await buildDigestBody(range, { includeBalance: false })
        saveDailyDigestArchive({
          date,
          title: `每日汇总 ${date}`,
          body,
          rangeStart: range.start,
          rangeEnd: range.end,
          source: 'backfill',
          sentAt: null,
          overwrite: false,
        })
      } else if (needNameRefresh) {
        const patched = patchDigestSpendNames(row.body, date)
        if (patched) {
          sqlite.prepare(`
            UPDATE daily_digest_archives SET body = ?, updated_at = ? WHERE digest_date = ?
          `).run(patched, now(), date)
        }
      }
    } catch (err: any) {
      failed = true
      console.warn('每日汇总补存失败:', date, err?.message || err)
    }
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  if (!failed) setAppMeta(DIGEST_RANK_LABEL_KEY, '1')
}

export function listDailyDigestArchives() {
  const dates = recentDigestDates()
  const placeholders = dates.map(() => '?').join(',')
  const rows = sqlite.prepare(`
    SELECT digest_date, title, body, source, created_at, updated_at, sent_at
    FROM daily_digest_archives
    WHERE digest_date IN (${placeholders})
    ORDER BY digest_date DESC
  `).all(...dates) as Array<{
    digest_date: string
    title: string
    body: string
    source: string
    created_at: string
    updated_at: string
    sent_at: string | null
  }>
  const have = new Set(rows.map(row => row.digest_date))
  const missing = dates.some(date => !have.has(date))
  const needNameRefresh = getAppMeta(DIGEST_RANK_LABEL_KEY) !== '1'
  if (missing || needNameRefresh) scheduleDigestMaintenance()
  return {
    items: rows.map(row => ({
      date: row.digest_date,
      title: row.title,
      body: row.body,
      source: row.source,
      created_at: row.created_at,
      updated_at: row.updated_at,
      sent_at: row.sent_at,
    })),
    backfilling: missing || needNameRefresh || digestMaintainRunning,
  }
}

export async function resendDailyDigestArchive(date: string) {
  const ymd = String(date || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return { ok: false as const, error: '日期无效' }
  const row = sqlite.prepare(`
    SELECT title, body FROM daily_digest_archives WHERE digest_date = ?
  `).get(ymd) as { title: string; body: string } | undefined
  if (!row) return { ok: false as const, error: '没有这一天的汇总' }
  const result = await dispatchAdminAlert({
    category: 'daily_digest',
    level: 'info',
    title: row.title,
    body: row.body,
    fingerprint: `daily-resend|${ymd}|${Date.now()}`,
    cooldownMinutes: 0,
    forceEvent: true,
  })
  const ts = now()
  sqlite.prepare(`
    UPDATE daily_digest_archives SET sent_at = ?, updated_at = ? WHERE digest_date = ?
  `).run(ts, ts, ymd)
  return { ok: true as const, date: ymd, skipped: result.skipped, feishu: result.feishu }
}

export async function runDailyDigest(force = false) {
  const settings = getAdminNotifySettings()
  const cursorRaw = getAppMeta(ADMIN_NOTIFY_DIGEST_META_KEY)
  let cursor: { daily?: string; weekly?: string } = {}
  try { cursor = cursorRaw ? JSON.parse(cursorRaw) : {} } catch { cursor = {} }

  const hour = cstHour()
  const today = cstYmd()
  if (!force) {
    if (hour < settings.daily_digest_hour) return { skipped: 'too_early' }
    if (cursor.daily === today) return { skipped: 'already' }
  }

  // 汇总「当天」北京时间 00:00 → 推送时刻
  const range = dayRange(0, 1, { untilNow: true })
  const body = await buildDigestBody(range)
  const title = `每日汇总 ${range.label}`
  const sent = await dispatchAdminAlert({
    category: 'daily_digest',
    level: 'info',
    title,
    body,
    fingerprint: `daily|${range.label}`,
    cooldownMinutes: 0,
  })
  saveDailyDigestArchive({
    date: range.label,
    title,
    body,
    rangeStart: range.start,
    rangeEnd: range.end,
    source: 'sent',
    sentAt: sent.skipped ? null : now(),
    overwrite: true,
  })
  cursor.daily = today
  setAppMeta(ADMIN_NOTIFY_DIGEST_META_KEY, JSON.stringify(cursor))
  return { ok: true, label: range.label, body }
}

export async function runWeeklyDigest(force = false) {
  const cursorRaw = getAppMeta(ADMIN_NOTIFY_DIGEST_META_KEY)
  let cursor: { daily?: string; weekly?: string } = {}
  try { cursor = cursorRaw ? JSON.parse(cursorRaw) : {} } catch { cursor = {} }

  const nowDate = new Date()
  // 周一（北京时间）跑近 7 个完整日
  const cstWeekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    weekday: 'short',
  }).format(nowDate)
  if (!force && cstWeekday !== 'Mon') return { skipped: 'not_monday' }
  const weekKey = cstYmd(nowDate)
  if (!force && cursor.weekly === weekKey) return { skipped: 'already' }

  const range = dayRange(1, 7)
  const body = await buildDigestBody(range)
  await dispatchAdminAlert({
    category: 'weekly_digest',
    level: 'info',
    title: `每周汇总 ${range.label} 起 7 日`,
    body,
    fingerprint: `weekly|${weekKey}`,
    cooldownMinutes: 0,
  })
  cursor.weekly = weekKey
  setAppMeta(ADMIN_NOTIFY_DIGEST_META_KEY, JSON.stringify(cursor))
  return { ok: true, body }
}

let opsTimer: ReturnType<typeof setInterval> | null = null
let opsRunning = false

export function startOpsNotifyWorker() {
  if (opsTimer) return
  const tick = async () => {
    if (opsRunning) return
    opsRunning = true
    try {
      const settings = getAdminNotifySettings()
      const lastBal = getAppMeta('ops_notify_last_balance_at')
      const balInterval = settings.balance_check_interval_minutes * 60_000
      if (!lastBal || Date.now() - Date.parse(lastBal) >= balInterval) {
        setAppMeta('ops_notify_last_balance_at', now())
        await runUpstreamBalanceChecks()
      }
      await runQueueBacklogCheck()
      await runHighSpendCheck()
      await runDailyDigest()
      await runWeeklyDigest()
    } catch (err: any) {
      console.warn('运维通知巡检失败:', err?.message || err)
    } finally {
      opsRunning = false
    }
  }
  setTimeout(() => { void tick() }, 90_000)
  opsTimer = setInterval(() => { void tick() }, 5 * 60_000)
  console.log('运维通知巡检：已启动（余额/队列/高消耗/日周报）')
}
