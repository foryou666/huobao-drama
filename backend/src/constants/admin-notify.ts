import { LINGLU_ENABLED_VIDEO_MODELS } from './linglu.js'

export const ADMIN_NOTIFY_SETTINGS_META_KEY = 'admin_notify_settings_v1'
export const LINGLU_PRICE_SNAPSHOT_META_KEY = 'linglu_price_snapshot_v1'
export const LINGLU_PRICE_ALERT_COOLDOWN_META_KEY = 'linglu_price_alert_cooldown_v1'
export const ADMIN_NOTIFY_COOLDOWN_META_KEY = 'admin_notify_event_cooldown_v1'
export const ADMIN_NOTIFY_FAIL_BUCKET_META_KEY = 'admin_notify_fail_bucket_v1'
export const ADMIN_NOTIFY_DIGEST_META_KEY = 'admin_notify_digest_cursor_v1'

export type AdminNotifyEventId =
  | 'recharge_paid'
  | 'user_register'
  | 'script_workshop_order'
  | 'image_failed'
  | 'video_failed'
  | 'upstream_balance_apimart'
  | 'upstream_balance_linglu'
  | 'upstream_balance_iblob'
  | 'upstream_auth_fail'
  | 'price_monitor'
  | 'upstream_model_catalog'
  | 'queue_backlog'
  | 'high_spend_user'
  | 'refund_anomaly'
  | 'storage_fail'
  | 'daily_digest'
  | 'weekly_digest'

export type AdminNotifyEventGroup = 'biz' | 'gen' | 'balance' | 'price' | 'ops' | 'digest'

export type AdminNotifyEventDef = {
  id: AdminNotifyEventId
  group: AdminNotifyEventGroup
  label: string
  description: string
  defaultEnabled: boolean
  defaultLevel: 'info' | 'warning' | 'critical'
}

export const ADMIN_NOTIFY_EVENT_DEFS: readonly AdminNotifyEventDef[] = [
  {
    id: 'recharge_paid',
    group: 'biz',
    label: '用户充值成功',
    description: '微信/支付宝到账时即时通知',
    defaultEnabled: true,
    defaultLevel: 'info',
  },
  {
    id: 'user_register',
    group: 'biz',
    label: '新用户注册',
    description: '手机号注册成功（含活动邀请）',
    defaultEnabled: true,
    defaultLevel: 'info',
  },
  {
    id: 'script_workshop_order',
    group: 'biz',
    label: '剧本工场新订单',
    description: '用户购买剧本并进入待人工确权时即时通知',
    defaultEnabled: true,
    defaultLevel: 'info',
  },
  {
    id: 'image_failed',
    group: 'gen',
    label: '生图失败（聚合）',
    description: '同错误短时聚合后推送，避免刷屏',
    defaultEnabled: true,
    defaultLevel: 'warning',
  },
  {
    id: 'video_failed',
    group: 'gen',
    label: '生视频失败（聚合）',
    description: '同错误短时聚合后推送；上游余额/鉴权类优先升级',
    defaultEnabled: true,
    defaultLevel: 'warning',
  },
  {
    id: 'upstream_balance_apimart',
    group: 'balance',
    label: 'Apimart 余额预警',
    description: '定时查询 Key 余额，低于阈值告警',
    defaultEnabled: true,
    defaultLevel: 'critical',
  },
  {
    id: 'upstream_balance_linglu',
    group: 'balance',
    label: '灵鹿余额预警',
    description: '定时查询 /v1/balance，低于阈值告警',
    defaultEnabled: true,
    defaultLevel: 'critical',
  },
  {
    id: 'upstream_balance_iblob',
    group: 'balance',
    label: 'iblob 可用性预警',
    description: 'iblob 无公开余额接口；探测 Key 失效或连续余额类失败时告警',
    defaultEnabled: true,
    defaultLevel: 'critical',
  },
  {
    id: 'upstream_auth_fail',
    group: 'balance',
    label: '上游鉴权失败',
    description: '401/403、Key 无效等',
    defaultEnabled: true,
    defaultLevel: 'critical',
  },
  {
    id: 'price_monitor',
    group: 'price',
    label: '上游价格异动',
    description: '活动通道与通道11上游价相对本站基线变化',
    defaultEnabled: true,
    defaultLevel: 'warning',
  },
  {
    id: 'upstream_model_catalog',
    group: 'price',
    label: '上游模型上下线',
    description: '活动通道监控型号下线时本站同步下架；通道11在售型号从上游消失时通知（不自动下架）；发现新视频模型时 webhook 通知',
    defaultEnabled: true,
    defaultLevel: 'warning',
  },
  {
    id: 'queue_backlog',
    group: 'ops',
    label: '生成队列积压',
    description: 'pending/processing 超过阈值',
    defaultEnabled: true,
    defaultLevel: 'warning',
  },
  {
    id: 'high_spend_user',
    group: 'ops',
    label: '用户异常高消耗',
    description: '单日扣积分超过阈值',
    defaultEnabled: true,
    defaultLevel: 'warning',
  },
  {
    id: 'refund_anomaly',
    group: 'ops',
    label: '退款/入账异常',
    description: '充值入账失败、失败退款异常等',
    defaultEnabled: true,
    defaultLevel: 'critical',
  },
  {
    id: 'storage_fail',
    group: 'ops',
    label: '落盘/存储失败',
    description: '成片下载落盘失败等',
    defaultEnabled: true,
    defaultLevel: 'critical',
  },
  {
    id: 'daily_digest',
    group: 'digest',
    label: '每日汇总',
    description: '每天定时推送当天（北京时间截至推送时）运营摘要，含全站积分消耗和前十名；原文会留档',
    defaultEnabled: true,
    defaultLevel: 'info',
  },
  {
    id: 'weekly_digest',
    group: 'digest',
    label: '每周汇总',
    description: '每周一定时推送周报',
    defaultEnabled: true,
    defaultLevel: 'info',
  },
] as const

export const ADMIN_NOTIFY_EVENT_IDS = ADMIN_NOTIFY_EVENT_DEFS.map(d => d.id)

export const ADMIN_NOTIFY_GROUP_LABELS: Record<AdminNotifyEventGroup, string> = {
  biz: '业务',
  gen: '生成失败',
  balance: '上游余额/可用性',
  price: '价格监控',
  ops: '运维异常',
  digest: '汇总报告',
}

export type AdminNotifySettings = {
  feishu_enabled: boolean
  feishu_webhook_url: string
  /**
   * 飞书 Webhook 夜间静默（北京时间）。
   * 默认 22:00（含）～次日 08:00（不含）不推飞书；站内通知仍写入。
   */
  feishu_quiet_hours_enabled: boolean
  /** 静默开始小时 0–23（北京时间） */
  feishu_quiet_start_hour: number
  /** 静默结束小时 0–23（北京时间）；跨午夜时 end < start */
  feishu_quiet_end_hour: number
  in_app_enabled: boolean
  popup_enabled: boolean
  /** 同事件同指纹冷却（分钟） */
  alert_cooldown_minutes: number
  /** Apimart 余额阈值（元） */
  balance_apimart_cny: number
  /** 灵鹿余额阈值（元） */
  balance_linglu_cny: number
  /**
   * iblob 无公开余额接口：近 N 小时内「余额类」失败达到该条数则告警
   * （另：Key 探测失败也会告警）
   */
  balance_iblob_fail_count: number
  /** iblob 余额类失败统计窗口（小时） */
  balance_iblob_fail_hours: number
  /** 上游余额/探测间隔（分钟） */
  balance_check_interval_minutes: number
  /** 队列积压阈值 */
  queue_pending_threshold: number
  /** 单日扣积分告警阈值 */
  high_spend_credits_day: number
  /** 失败聚合窗口（分钟） */
  fail_aggregate_window_minutes: number
  /** 聚合窗口内最少失败条数才推 */
  fail_aggregate_min_count: number
  /** 每日汇总小时（0-23，北京时间） */
  daily_digest_hour: number
  /** 价格监控 */
  price_monitor_interval_minutes: number
  price_change_threshold_percent: number
  alert_cooldown_hours: number
  /**
   * 价格/目录通知关注的上游 model id（可含本站未接入型号）。
   * 未勾选的型号变价/新增不推 webhook。
   */
  watched_models: string[]
  /** 公开目录出现「本站未接入」新型号时是否推送（仍受 upstream_model_catalog 事件开关约束） */
  notify_new_models: boolean
  /** 各事件开关 */
  events: Record<AdminNotifyEventId, boolean>
}

function defaultEvents(): Record<AdminNotifyEventId, boolean> {
  const out = {} as Record<AdminNotifyEventId, boolean>
  for (const def of ADMIN_NOTIFY_EVENT_DEFS) out[def.id] = def.defaultEnabled
  return out
}

export const DEFAULT_ADMIN_NOTIFY_SETTINGS: AdminNotifySettings = {
  feishu_enabled: false,
  feishu_webhook_url: '',
  feishu_quiet_hours_enabled: true,
  feishu_quiet_start_hour: 22,
  feishu_quiet_end_hour: 8,
  in_app_enabled: true,
  popup_enabled: true,
  alert_cooldown_minutes: 30,
  balance_apimart_cny: 50,
  balance_linglu_cny: 50,
  balance_iblob_fail_count: 3,
  balance_iblob_fail_hours: 6,
  balance_check_interval_minutes: 30,
  queue_pending_threshold: 40,
  high_spend_credits_day: 50000,
  fail_aggregate_window_minutes: 10,
  fail_aggregate_min_count: 3,
  daily_digest_hour: 9,
  price_monitor_interval_minutes: 60,
  price_change_threshold_percent: 5,
  alert_cooldown_hours: 6,
  watched_models: [...LINGLU_ENABLED_VIDEO_MODELS],
  notify_new_models: true,
  events: defaultEvents(),
}

/** @deprecated 兼容旧字段名 */
export const price_monitor_enabled_compat = true

export const LINGLU_PUBLIC_PRICING_URL =
  'https://linglulink.com/api/public/models?page=1&page_size=100&include_template_specs=false&purpose=pricing&representation=rules-v1'

/** 灵鹿公开目录快照（用于检测新增/下线） */
export const LINGLU_MODEL_CATALOG_META_KEY = 'linglu_upstream_model_catalog_v1'
