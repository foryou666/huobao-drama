/**
 * 视频生成提交通道门禁（后端硬校验）。
 * 前端导航隐藏不够：public / 自定义白名单用户必须在 API 层拦截。
 */
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import {
  getUserEnabledVideoChannels,
  isStudioOnlyEnabledChannels,
  type VideoChannelAccessId,
  VIDEO_CHANNEL_ACCESS_OPTIONS,
} from './user-enabled-video-channels.js'
import { getStudioUnifiedUpstreamChannelId } from './studio-unified-upstream.js'
import { userCanSeeSpecialOffer } from './special-offer-access.js'
import { isSpecialOffer2VideoRequest, isSpecialOfferVideoRequest } from '../constants/special-offer-channel.js'
import { isHappyWanVideoRequest } from '../constants/happywan-channel.js'
import { isChengmengProvider } from '../constants/chengmeng.js'
import { isAigcccProvider } from '../constants/aigccc.js'
import { isSparkHubProvider } from '../constants/spark-hub.js'
import { isBlobdrawProvider } from '../constants/blobdraw.js'
import { isComfyH3Provider } from '../constants/comfy-h3.js'

/** 与前端 VIDEO_NAV_LIMITED_PATHS 对齐的完整档可提交通道 */
const FULL_LIMITED_ACCESS_IDS: VideoChannelAccessId[] = [
  'studio',
  'happywan',
  'jimeng-new',
  'xyq',
  'funshion-new',
  'xingyuemeng',
  'spark-hub',
  'spark-hub-new',
  'blobdraw',
  'comfy-h3',
]

const DENY_MSG = '当前账号无权使用该视频通道'

export type VideoSubmitAccessUser = {
  id: number
  role?: string | null
}

function isAdminRole(role?: string | null) {
  return String(role || '').trim().toLowerCase() === 'admin'
}

function readAccessTier(userId: number): 'public' | 'full' {
  const [row] = db.select({
    accessTier: schema.users.accessTier,
  }).from(schema.users).where(eq(schema.users.id, userId)).all()
  return row?.accessTier === 'public' ? 'public' : 'full'
}

/** 当前用户实际可提交的通道 id 集合 */
export function resolveAllowedVideoChannelAccessIds(user: VideoSubmitAccessUser): VideoChannelAccessId[] | 'all' {
  if (isAdminRole(user.role)) return 'all'

  const enabled = getUserEnabledVideoChannels(user.id)
  const accessTier = readAccessTier(user.id)
  const studioOnly = isStudioOnlyEnabledChannels(enabled) == null
    ? accessTier === 'public'
    : !!isStudioOnlyEnabledChannels(enabled)

  let base: VideoChannelAccessId[]
  if (enabled != null) {
    base = [...enabled]
  } else if (studioOnly || accessTier === 'public') {
    base = ['studio', 'happywan']
  } else {
    base = [...FULL_LIMITED_ACCESS_IDS]
  }

  const out = new Set<VideoChannelAccessId>(base)
  // 限时特价全员强制可见（与导航一致）
  out.add('happywan')
  // 仅生成视频(新) 档：studio + 限时特价
  if (studioOnly) return ['studio', 'happywan']
  if (!userCanSeeSpecialOffer(user.id)) out.delete('special')

  return [...out].filter((id) => VIDEO_CHANNEL_ACCESS_OPTIONS.some((o) => o.id === id))
}

/**
 * 把一次 /videos 提交归类到通道权限 id。
 * 归不到（通道1/6/3/7/培训等已收口通道）→ null → 非管理员拒绝。
 */
export function classifyVideoSubmitAccessId(
  body: Record<string, unknown>,
  videoConfig?: { provider?: string | null } | null,
): VideoChannelAccessId | null {
  if (isHappyWanVideoRequest(body)) return 'happywan'
  if (isSpecialOfferVideoRequest(body)) return 'special'
  if (isSpecialOffer2VideoRequest(body)) return null

  const provider = String(videoConfig?.provider || body.provider || '').trim().toLowerCase()
  const studioUpstream = getStudioUnifiedUpstreamChannelId()

  if (body.jimeng || provider === 'jimeng_web') {
    return studioUpstream === '4' ? 'studio' : 'jimeng-new'
  }
  if (body.xyq || provider === 'xyq_web') {
    return studioUpstream === '5' ? 'studio' : 'xyq'
  }
  if (body.funshion || provider === 'funshion_web') return 'funshion-new'
  if (body.xingyuemeng || provider === 'xingyuemeng_web') return 'xingyuemeng'
  if (body.comfy_h3 || body.comfyH3 || isComfyH3Provider(provider)) return 'comfy-h3'
  if (body.blobdraw || isBlobdrawProvider(provider)) return 'blobdraw'

  if (body.spark_hub || body.sparkHub || isSparkHubProvider(provider)) {
    // 生成视频(新) 上游=10 时，studio 提交也走 spark_hub
    if (studioUpstream === '10') return 'studio'
    return 'spark-hub'
  }

  if (body.official || provider === 'volcengine') {
    return studioUpstream === '2' ? 'studio' : null
  }

  // 已从前台收口、不允许绕过的上游（通道1/3/6/7/培训/Grok 等）
  if (
    isChengmengProvider(provider)
    || isAigcccProvider(provider)
    || provider === 'aistarslab'
    || provider === 'coze_web'
    || provider === 'doubao_training'
    || provider === 'geeknow'
    || body.grok
    || body.aigccc
    || body.aistarslab
  ) {
    return null
  }

  return null
}

/** 返回拒绝对外文案；null=放行 */
export function assertUserVideoChannelSubmitAccess(
  user: VideoSubmitAccessUser,
  body: Record<string, unknown>,
  videoConfig?: { provider?: string | null } | null,
): string | null {
  if (isAdminRole(user.role)) return null
  // Open API（灵鹿兼容）由 /open 路由本机转发并打标，放行活动/HappyWan 模型
  if (body.open_linglu_api === true || body.open_linglu_api === 1 || body.open_linglu_api === '1') {
    return null
  }

  const allowed = resolveAllowedVideoChannelAccessIds(user)
  if (allowed === 'all') return null

  const accessId = classifyVideoSubmitAccessId(body, videoConfig)
  if (!accessId) return DENY_MSG

  // studio 提交：上游对应的 provider 已在 classify 里折成 studio；
  // 同时允许显式勾了对应直达通道的账号走同一 provider
  if (accessId === 'studio') {
    if (allowed.includes('studio')) return null
    // 没有 studio，但勾了与当前上游相同的直达通道
    const upstream = getStudioUnifiedUpstreamChannelId()
    const alt: VideoChannelAccessId | null =
      upstream === '4' ? 'jimeng-new'
        : upstream === '5' ? 'xyq'
          : upstream === '10' ? 'spark-hub'
            : null
    if (alt && allowed.includes(alt)) return null
    if (upstream === '10' && allowed.includes('spark-hub-new')) return null
    return DENY_MSG
  }

  if (accessId === 'spark-hub') {
    if (allowed.includes('spark-hub') || allowed.includes('spark-hub-new') || allowed.includes('studio')) {
      // studio 仅当上游是 10 才算
      if (allowed.includes('spark-hub') || allowed.includes('spark-hub-new')) return null
      if (allowed.includes('studio') && getStudioUnifiedUpstreamChannelId() === '10') return null
    }
    return DENY_MSG
  }

  if (accessId === 'jimeng-new') {
    if (allowed.includes('jimeng-new')) return null
    if (allowed.includes('studio') && getStudioUnifiedUpstreamChannelId() === '4') return null
    return DENY_MSG
  }

  if (accessId === 'xyq') {
    if (allowed.includes('xyq')) return null
    if (allowed.includes('studio') && getStudioUnifiedUpstreamChannelId() === '5') return null
    return DENY_MSG
  }

  if (!allowed.includes(accessId)) return DENY_MSG
  return null
}
