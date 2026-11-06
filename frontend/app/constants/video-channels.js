/** 项目素材 / @ 关联用法，放入各通道「查看说明」弹窗 */
export const STUDIO_PROJECT_REF_GUIDE =
  '在「项目素材」弹窗中按分组选择参考图。上方参考图可拖动调整提交顺序（不会改写提示词里的 @图片N）。在提示词里用 @ 插入 @图片N / @视频N / @音频N，会原样带给上游。'

/** 通道2 暂停新任务发布（恢复时 active 改为 false） */
export const OFFICIAL_CHANNEL2_SUSPEND = {
  active: true,
  banner: '通道2 已暂停新任务发布 · 优先使用通道4  其次：通道10',
  message: '通道2 已暂停新任务发布，优先使用通道4，其次使用通道10',
}

/** 各通道参考素材上限（与后端 / Composer 一致） */
export const VIDEO_CHANNEL_REF_LIMITS = {
  '/videos/studio': { images: 9, audios: 3, videos: 3 },
  '/videos': { images: 9, audios: 3, videos: 3 },
  /** S通道2 默认按 2.0：9/3/3；Seedance 2.5 由页面按模型覆盖为 30/10/10（合计≤50） */
  '/videos/official': { images: 9, audios: 3, videos: 3 },
  '/videos/aistarslab': { images: 9, audios: 3, videos: 3 },
  '/videos/aigccc': { images: 9, audios: 3, videos: 3 },
  /** S通道4 默认按 Seedance 2.5：30 图 / 10 音 / 10 视频（合计 ≤50）；2.0 档由页面按模型覆盖为 9/3/3 */
  '/videos/jimeng': { images: 30, audios: 10, videos: 10, max_total: 50 },
  '/videos/jimeng-new': { images: 30, audios: 10, videos: 10, max_total: 50 },
  '/videos/xyq': { images: 9, audios: 3, videos: 3 },
  '/videos/coze': { images: 9, audios: 3, videos: 3 },
  '/videos/funshion': { images: 9, audios: 3, videos: 3 },
  '/videos/funshion-new': { images: 9, audios: 3, videos: 3 },
  '/videos/xingyuemeng': { images: 9, audios: 3, videos: 3 },
  '/videos/channel-10': { images: 9, audios: 3, videos: 3 },
  // 通道10 默认按 2.0：9/3/3；Seedance 2.5 由页面按模型覆盖为 30/10/10（合计≤50）
  '/videos/channel-10-new': { images: 9, audios: 3, videos: 3 },
  // 特价通道：能力同通道10
  '/videos/special': { images: 9, audios: 3, videos: 3 },
  '/videos/special-2': { images: 30, audios: 10, videos: 0 },
  '/videos/channel-11': { images: 10, audios: 10, videos: 0 },
  '/videos/channel-12': { images: 9, audios: 3, videos: 3 },
  // 旧路径别名（redirect 前仍可能命中权限/上限查询）
  '/videos/spark-hub': { images: 9, audios: 3, videos: 3 },
  '/videos/spark-hub-new': { images: 9, audios: 3, videos: 3 },
  '/videos/blobdraw': { images: 10, audios: 10, videos: 0 },
  '/videos/comfy-h3': { images: 9, audios: 3, videos: 3 },
  '/videos/training': { images: 1, audios: 0, videos: 0 },
  '/videos/grok': { images: 6, audios: 0, videos: 0 },
}

/** S通道2 · Seedance 2.5 参考上限（与 backend OFFICIAL_SEEDANCE_2_5_REF_LIMITS 一致） */
export const OFFICIAL_SEEDANCE_25_REF_LIMITS = {
  images: 30,
  audios: 10,
  videos: 10,
  max_total: 50,
}

export function isSeedance25ModelId(modelId) {
  const id = String(modelId || '')
  return id.includes('2-5') || id.includes('2.5') || id.includes('2_5') || /seedance25/i.test(id)
}

export const JIMENG_REF_LIMITS = VIDEO_CHANNEL_REF_LIMITS['/videos/jimeng']
export const TRAINING_REF_LIMITS = VIDEO_CHANNEL_REF_LIMITS['/videos/training']
export const CHENGMENT_REF_LIMITS = VIDEO_CHANNEL_REF_LIMITS['/videos']

/** 支持过人脸的通道标注（通道1 已改为 9 图全能参考，导航不再单独标注） */
export const VIDEO_CHANNEL_FACE_PASS = {
  '/videos/aistarslab': '过人脸(95%)',
  '/videos/grok': '过人脸(95%)',
  '/videos/channel-11': '内置过人脸',
  '/videos/blobdraw': '内置过人脸',
}

export function formatRefLimitsHint(limits) {
  if (!limits) return ''
  const base = `${limits.images}图 ${limits.audios}音频 ${limits.videos}视频`
  const maxTotal = limits.max_total ?? limits.maxTotal
  if (maxTotal != null && Number.isFinite(Number(maxTotal))) {
    return `${base}（合计≤${maxTotal}）`
  }
  return base
}

export function formatChannelRefHint(path) {
  const limits = VIDEO_CHANNEL_REF_LIMITS[path]
  if (!limits) return ''
  const base = formatRefLimitsHint(limits)
  const facePass = VIDEO_CHANNEL_FACE_PASS[path]
  return facePass ? `${base} ${facePass}` : base
}

/** 临时：顶部导航对完整权限用户只保留 生成视频(新) / 4新 / 5 / 8新 / 9 / 10 / 10新 / 11。公开新用户另见 STUDIO_ONLY。 */
export const VIDEO_NAV_LIMITED = true

/** 特价通道 / 特价通道2：仅专用注册链接注册的账号、管理员，或后台单独勾选了该通道的账号可见 */
export const SPECIAL_OFFER_INVITE_PATH = '/join/9f3c7a2e6b14d805'

export function canSeeSpecialOfferChannel(user) {
  if (!user) return false
  if (user.role === 'admin') return true
  const custom = normalizeEnabledVideoChannels(user.enabled_video_channels)
  if (custom != null) return custom.includes('special')
  return user.can_use_special_offer === true
}

export function canSeeSpecialOffer2Channel(user) {
  if (!user) return false
  if (user.role === 'admin') return true
  const custom = normalizeEnabledVideoChannels(user.enabled_video_channels)
  if (custom != null) return custom.includes('special2')
  return user.can_use_special_offer_2 === true
}

/** 后台可勾选通道（与 backend user-enabled-video-channels 对齐） */
export const VIDEO_CHANNEL_ACCESS_OPTIONS = [
  { id: 'studio', path: '/videos/studio', label: '生成视频(新)' },
  { id: 'special', path: '/videos/special', label: '特价通道' },
  { id: 'special2', path: '/videos/special-2', label: '特价通道2' },
  { id: 'jimeng-new', path: '/videos/jimeng-new', label: '通道4新' },
  { id: 'xyq', path: '/videos/xyq', label: '通道5' },
  { id: 'funshion-new', path: '/videos/funshion-new', label: '通道8新' },
  { id: 'xingyuemeng', path: '/videos/xingyuemeng', label: '通道9' },
  { id: 'spark-hub', path: '/videos/channel-10', label: '通道10' },
  { id: 'spark-hub-new', path: '/videos/channel-10-new', label: '通道10新' },
  { id: 'blobdraw', path: '/videos/channel-11', label: '通道11' },
  { id: 'comfy-h3', path: '/videos/channel-12', label: '通道12' },
]

export const VIDEO_CHANNEL_ACCESS_FULL_IDS = VIDEO_CHANNEL_ACCESS_OPTIONS.map((o) => o.id)
export const VIDEO_CHANNEL_ACCESS_PUBLIC_IDS = ['studio', 'special', 'special2']

const VIDEO_CHANNEL_PATH_BY_ID = Object.fromEntries(
  VIDEO_CHANNEL_ACCESS_OPTIONS.map((o) => [o.id, o.path]),
)

export function normalizeEnabledVideoChannels(raw) {
  if (raw == null) return null
  if (!Array.isArray(raw)) return null
  const allowed = new Set(VIDEO_CHANNEL_ACCESS_OPTIONS.map((o) => o.id))
  const out = []
  const seen = new Set()
  for (const item of raw) {
    const id = String(item || '').trim()
    if (!allowed.has(id) || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

export function enabledVideoChannelPaths(enabledIds) {
  const ids = normalizeEnabledVideoChannels(enabledIds)
  if (ids == null) return null
  return ids.map((id) => VIDEO_CHANNEL_PATH_BY_ID[id]).filter(Boolean)
}

/** 旧地址栏路径 → 现行中性路径（避免暴露上游品牌） */
export const VIDEO_CHANNEL_LEGACY_PATH_REDIRECTS = {
  '/videos/spark-hub': '/videos/channel-10',
  '/videos/spark-hub-new': '/videos/channel-10-new',
  '/videos/blobdraw': '/videos/channel-11',
  '/videos/comfy-h3': '/videos/channel-12',
}

export function canonicalizeVideoChannelPath(path) {
  const clean = String(path || '').split('?')[0].replace(/\/+$/, '') || '/'
  return VIDEO_CHANNEL_LEGACY_PATH_REDIRECTS[clean] || clean
}

export function isVideoPathInEnabledChannels(path, enabledIds) {
  const paths = enabledVideoChannelPaths(enabledIds)
  if (paths == null) return null
  const clean = canonicalizeVideoChannelPath(path)
  return paths.some((p) => clean === p || clean.startsWith(`${p}/`))
}

/** 专用链接注册的公开用户：生成视频(新)，并在账号有特价资格时加上两个特价通道 */
export const VIDEO_NAV_STUDIO_ONLY_PATHS = new Set([
  '/videos/studio',
  '/videos/special',
  '/videos/special-2',
])

/** 完整权限用户（管理员/存量）的导航收口列表 */
const VIDEO_NAV_LIMITED_PATHS = new Set([
  '/videos/special',
  '/videos/special-2',
  '/videos/studio',
  '/videos/jimeng-new',
  '/videos/xyq',
  '/videos/funshion-new',
  '/videos/xingyuemeng',
  '/videos/channel-10',
  '/videos/channel-10-new',
  '/videos/channel-11',
  '/videos/channel-12',
])

/** 与即梦 bootstrap 一致：团队名匹配 lingjing / 灵境 */
export function isLingjingTeamName(name) {
  return /lingjing|灵境/i.test(String(name || ''))
}

/** 通道11 / 通道12 仅对 lingjing/灵境 团队成员可见（任意所属团队即可） */
export function canUseBlobdrawChannel(teams) {
  return (Array.isArray(teams) ? teams : []).some(t => isLingjingTeamName(t?.name))
}

/** 通道12 与通道11 同口径 */
export function canUseComfyH3Channel(teams) {
  return canUseBlobdrawChannel(teams)
}

/** 顶部导航对外展示的通道名（不含上游品牌） */
export function buildVideoNavItems(opts = {}) {
  const includeJimeng = opts.includeJimeng !== false
  const includeXyq = opts.includeXyq !== false
  const includeCoze = opts.includeCoze !== false
  const includeBlobdraw = !!opts.includeBlobdraw
  const includeComfyH3 = opts.includeComfyH3 != null ? !!opts.includeComfyH3 : includeBlobdraw
  const isAdmin = !!opts.isAdmin
  const studioOnly = !!opts.studioOnly && !isAdmin
  const includeSpecial = opts.includeSpecial !== false && canSeeSpecialOfferChannel(opts.user)
  const includeSpecial2 = opts.includeSpecial2 !== false && canSeeSpecialOffer2Channel(opts.user)
  const customEnabled = !isAdmin
    ? normalizeEnabledVideoChannels(opts.enabledVideoChannels ?? opts.user?.enabled_video_channels)
    : null

  const items = [
    { to: '/videos/special', label: '特价通道' },
    { to: '/videos/special-2', label: '特价通道2' },
    { to: '/videos/studio', label: '生成视频(新)' },
    { to: '/videos', label: 'S通道1' },
    { to: '/videos/official', label: 'S通道2' },
    { to: '/videos/aistarslab', label: 'S通道3' },
  ]
  if (includeJimeng) {
    items.push({ to: '/videos/jimeng', label: 'S通道4' })
    items.push({ to: '/videos/jimeng-new', label: '通道4新' })
  }
  if (includeXyq) {
    items.push({ to: '/videos/xyq', label: '通道5' })
  }
  items.push({ to: '/videos/aigccc', label: 'S通道6' })
  if (includeCoze) {
    items.push({ to: '/videos/coze', label: 'S通道7' })
  }
  // 通道8：全员可见（不再按 canUseFunshion 隐藏）
  items.push({ to: '/videos/funshion', label: '通道8' })
  items.push({ to: '/videos/funshion-new', label: '通道8新' })
  items.push({ to: '/videos/xingyuemeng', label: '通道9' })
  items.push({ to: '/videos/channel-10', label: '通道10' })
  items.push({ to: '/videos/channel-10-new', label: '通道10新' })
  // 自定义勾选可越过团队限制；否则仍需 lingjing 团队
  if (includeBlobdraw || (customEnabled != null && customEnabled.includes('blobdraw'))) {
    items.push({ to: '/videos/channel-11', label: '通道11' })
  }
  if (includeComfyH3 || (customEnabled != null && customEnabled.includes('comfy-h3'))) {
    items.push({ to: '/videos/channel-12', label: '通道12' })
  }
  if (isAdmin) {
    items.push({ to: '/videos/training', label: '培训通道(管理员)', adminOnly: true })
  }
  items.push({ to: '/videos/grok', label: 'grok视频' })
  let visible = items
  if (!includeSpecial) {
    visible = visible.filter((item) => item.to !== '/videos/special')
  }
  if (!includeSpecial2) {
    visible = visible.filter((item) => item.to !== '/videos/special-2')
  }
  // 管理员自定义勾选：仅露出勾选通道（存量无配置时不走此分支）
  if (customEnabled != null) {
    const pathSet = new Set(enabledVideoChannelPaths(customEnabled) || [])
    return visible.filter((item) => pathSet.has(item.to))
  }
  // 公开新用户：只留「生成视频(新)」
  if (studioOnly) {
    return visible.filter((item) => VIDEO_NAV_STUDIO_ONLY_PATHS.has(item.to))
  }
  // 管理员 / 完整权限：按 LIMITED 列表露出多通道
  if (VIDEO_NAV_LIMITED) {
    return visible.filter((item) => VIDEO_NAV_LIMITED_PATHS.has(item.to))
  }
  return visible
}
/** 管理员积分页：导航名与实际通道对照 */
export const VIDEO_CHANNEL_ADMIN_GUIDE = [
  {
    navLabel: 'S通道1',
    path: '/videos',
    internalName: '视频生成（原 · 橙盟 S）',
    upstream: 'api.chengmeng.site',
    features: '9图全能参考 · 满血线路',
    pricingLabels: '「橙盟 9图-满血」（model_id=70）',
    billing: '积分/条（按 15 秒）',
  },
  {
    navLabel: 'S通道2',
    path: '/videos/official',
    internalName: '官方 S（火山方舟）',
    upstream: 'ark.cn-beijing.volces.com',
    features: 'Seedance 2.5（4–30s，图≤30/合计≤50）/ 2.0 Fast / 2.0，图/音/视频参考',
    pricingLabels: '「官方 Seedance 2.5」「官方 S 2.0」「官方 S 2.0 Fast」',
    billing: '与通道9 同价：Fast/Pro/2.5 · 时长×分辨率',
  },
  {
    navLabel: 'S通道3',
    path: '/videos/aistarslab',
    internalName: 'S VIP',
    upstream: 'S VIP OpenAPI',
    features: '图/音/视频参考，按线路动态计价',
    pricingLabels: '「S 2.0 VIP」',
    billing: '积分/条（积分页设置）',
  },
  {
    navLabel: 'S通道4',
    path: '/videos/jimeng',
    internalName: '即梦（jimeng.jianying.com）',
    upstream: 'Cookie 鉴权 · Session 由管理员配置',
    features: 'S 2.5（最长 30s，图≤30/合计≤50）/ S 2.0 Fast VIP / VIP（9图3音3视频）',
    pricingLabels: '「S 2.5（通道4）」「S 2.0 Fast VIP（通道4）」「S 2.0 VIP（通道4）」',
    billing: 'S 2.5 12/20/64（480/720/1080，自带参考视频 7 折）· Fast VIP 标价 11·实收 6（5.5折）· VIP 14（有参考视频 23）',
  },
  {
    navLabel: '通道5',
    path: '/videos/xyq',
    internalName: '小云雀（xyq.jianying.com）',
    upstream: 'Access Key 鉴权 · 扣小云雀账号积分',
    features: 'S 2.5（最长 30s，最多 50 图/合计 ≤50）/ Fast VIP / VIP（9图3音3视频）',
    pricingLabels: '「S 2.5（S通道5）」「S 2.0 Fast VIP」「S 2.0 VIP」',
    billing: 'S 2.5 按秒 130 积分（自带参考视频 7 折）· Fast VIP / VIP 按条 750/900',
  },
  {
    navLabel: 'S通道6',
    path: '/videos/aigccc',
    internalName: 'AIGC Seedance 2.0（aigccc666）',
    upstream: 'www.aigccc666.com · ApiKey 鉴权',
    features: 'S2.0 fast / S2.0满血，9图 3音 3视频，异步轮询',
    pricingLabels: '「S2.0 fast」「S2.0满血」',
    billing: 'Fast 480 / 满血 620 积分/条',
  },
  {
    navLabel: 'S通道7',
    path: '/videos/coze',
    internalName: '扣子网页（www.coze.cn）',
    upstream: 'Cookie / PAT 鉴权 · Coze Ark 兼容 API',
    features: 'Seedance 2.0 Fast / 2.0，全能参考 9图 3音 3视频，时长 4–15 秒',
    pricingLabels: '「S 2.0 Fast（S通道7）」「S 2.0（S通道7）」',
    billing: 'Fast 50 积分/秒 · 满血 65 积分/秒',
  },
  {
    navLabel: '通道8',
    path: '/videos/funshion',
    internalName: '橙星梦工厂（mgc.funshion.com）',
    upstream: 'Bearer Token（视频页 Network / localStorage.token）',
    features: 'Seedance 2.0 Fast / 2.0（9图3音3视频，4–15s）/ 2.5（30图10视频10音频，4–30s）',
    pricingLabels: '左侧设置「通道8」按分辨率改积分/秒',
    billing: 'Fast 60/128 · 2.0 80/174/349 · 2.5 90/193 积分/秒',
    adminOnly: false,
  },
  {
    navLabel: '通道8新',
    path: '/videos/funshion-new',
    internalName: '橙星梦工厂（mgc.funshion.com）· 新界面',
    upstream: 'Bearer Token（与通道8 相同）',
    features: '与通道8 相同生成（含 S 2.5 30秒 / 30图10视频10音频）；去字幕/高清走橙星现有上游，左右分栏',
    pricingLabels: '左侧设置「通道8」按分辨率改积分/秒',
    billing: 'Fast 60/128 · 2.0 80/174/349 · 2.5 90/193 积分/秒',
    adminOnly: false,
  },
  {
    navLabel: '通道9',
    path: '/videos/xingyuemeng',
    internalName: '星月梦（xingyuemeng.com）',
    upstream: 'Bearer Token（Application → Local Storage → xymai_token）',
    features: 'Seedance 2.0 Fast / Pro / 2.5，全能参考 9图 3音 3视频，时长 4–15 秒',
    pricingLabels: '「S 2.0 Fast（S通道9）」「S 2.0 Pro（S通道9）」「S 2.5（S通道9）」',
    billing: 'Fast / Pro / 2.5 按时长×分辨率一口价',
    adminOnly: false,
  },
  {
    navLabel: '特价通道',
    path: '/videos/special',
    internalName: '特价通道（复用通道10 上游）',
    upstream: 'task-api · X-API-Key（与通道10 相同）',
    features: 'S 2.0 Fast / S 2.5，统一低价。只有专用注册链接注册的账号能看到；每日条数与排队在后台「特价限量」配置，不展示给用户',
    pricingLabels: '「特价通道（0.19元/秒）」',
    billing: '统一 0.19 元/秒 = 19 积分/秒 × 时长。清晰度固定 480p，用户端不展示清晰度',
    adminOnly: false,
  },
  {
    navLabel: '特价通道2',
    path: '/videos/special-2',
    internalName: '特价通道2（复用通道11 上游）',
    upstream: '与通道11 相同 · X-API-Key',
    features: 'Seedance2.5-DD / MiniMax-H3，不限每日条数',
    pricingLabels: '「特价通道2（成本加价）」',
    billing: '上游成本 ×（1 + 后台加价%，默认 10%）',
    adminOnly: false,
  },
  {
    navLabel: '通道10',
    path: '/videos/channel-10',
    internalName: '通道10',
    upstream: 'task-api · X-API-Key（管理员配置）',
    features: 'Seedance 2.0 Fast / 2.0 / 2.5，支持文生与全能参考，时长 4–15 秒',
    pricingLabels: '「S 2.0 Fast/2.0/2.5（通道10）」',
    billing: '对齐即梦官网实付：Fast 6 · 2.0 14 · 2.5 12/20/64 积分/秒 × 时长',
    adminOnly: false,
  },
  {
    navLabel: '通道11',
    path: '/videos/channel-11',
    internalName: '通道11',
    upstream: 'api/v1 · X-API-Key（管理员配置）',
    features: 'Seedance2.5-DD / MiniMax-H3 / s2.5 ww 等',
    pricingLabels: '「Seedance2.5-DD（通道11）」「MiniMax-H3（通道11）」「s2.5 ww（通道11）」',
    billing: '按条一口价：9.8元起（980）',
    adminOnly: false,
  },
  {
    navLabel: '培训通道(管理员)',
    path: '/videos/training',
    internalName: '豆包培训（内部练手）',
    upstream: 'doubao.com · Cookie 鉴权',
    features: 'Seedance 2.0 Fast / Mini 练手，可选 1 张参考图，生成后叠加「内部培训专用」标识',
    pricingLabels: '「豆包培训视频（通道5）」',
    billing: '不扣积分（每日账号额度限制）',
    adminOnly: true,
  },
  {
    navLabel: '通道12',
    path: '/videos/channel-12',
    internalName: '通道12',
    upstream: '拉取队列（局域网 worker）',
    features: 'H3 · 5–15 秒 · 9图/3视频/3音频 · 局域网 worker 回传',
    pricingLabels: '「H3（通道12）」',
    billing: '积分/条（默认 1）',
  },
  {
    navLabel: 'grok视频',
    path: '/videos/grok',
    internalName: 'Grok 视频（GeekNow）',
    upstream: 'geek.closeai.icu',
    features: 'Grok 1.5 / 3.0 Pro·Max，固定时长按次',
    pricingLabels: '「Grok 1.5 Pro 视频」等 4 项 Grok 模型定价',
    billing: '积分/条',
  },
]
