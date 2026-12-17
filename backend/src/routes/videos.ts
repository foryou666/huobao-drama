import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { success, created, badRequest, forbidden, now } from '../utils/response.js'
import { cancelVideoTask, generateVideo, refreshVideoFromProvider } from '../services/video-generation.js'
import { attachStudioStoryboardFromBody, rebindVideoGenerationEpisode } from '../utils/studio-video-episode.js'
import { getActiveConfig, getConfigById } from '../services/ai.js'
import { logTaskError, logTaskPayload, logTaskStart, logTaskSuccess, logTaskWarn } from '../utils/task-logger.js'
import { getAuthUser } from '../middleware/auth.js'
import { getStudioUnifiedOptionsPayload, setStudioUnifiedUpstreamChannelId } from '../services/studio-unified-upstream.js'
import { assertUserVideoChannelSubmitAccess } from '../services/video-channel-submit-access.js'
import { logActivity } from '../services/activity.js'
import { isInfiniteCanvasClient, CLIENT_SOURCE_INFINITE_CANVAS } from '../utils/client-source.js'
import { tryChargeUser, tryRefundCharge } from '../utils/credit-charge.js'
import {
  resolveVideoCreditCharge,
  resolveVideoBillingSeconds,
  resolveGrokVideoCreditAction,
  resolveOfficialChannel2CreditAction,
  resolveOfficialChannel2UserCreditCost,
  buildOfficialChannel2CreditCostMatrix,
  CREDIT_ACTIONS,
  VIDEO_BILLING_SECONDS,
} from '../constants/credit-actions.js'
import { isChengmengProvider, CHENGMENG_VIDEO_MODELS, CHENGMENT_DOC_URL } from '../constants/chengmeng.js'
import {
  SEEDANCE_ARK_BASE_URL,
  SEEDANCE_DOC_URL,
  OFFICIAL_CHANNEL2_DEFAULT_MODEL,
  OFFICIAL_CHANNEL2_LOCKED_MODEL,
  OFFICIAL_CHANNEL2_LOCKED_RESOLUTION,
  OFFICIAL_CHANNEL2_RESOLUTION_CHOICES,
  OFFICIAL_CHANNEL2_STANDARD_MODEL,
  OFFICIAL_CHANNEL2_V25_MODEL,
  OFFICIAL_SEEDANCE_2_5_REF_LIMITS,
  resolveOfficialChannel2Model,
  resolveOfficialChannel2Resolution,
  seedanceDurationBounds,
} from '../constants/seedance.js'
import { getActionCost, type ChargeContext } from '../services/credits.js'
import {
  applyUserChannelDiscount,
  applyUserDiscountToVideoOptionsPayload,
  resolveDiscountChannelFromVideoFlags,
} from '../services/user-channel-discounts.js'
import { formatChannel10MembershipPublic } from '../services/channel10-membership.js'
import { assertSeedanceReferenceImageDimensions } from '../utils/seedance-ref-image-validate.js'
import {
  DuplicateVideoSubmitError,
  findRecentUserVideoSubmit,
  videoSubmitIntervalMs,
  VideoSubmitRateLimitError,
} from '../utils/video-submit-dedup.js'
import { resolveActiveTeamId, assertDramaAccess } from '../services/team-access.js'
import { userCanAccessGeneration } from '../services/drama-shares.js'
import { getTeamMemberUserIds } from '../services/team-audit.js'
import { listVideoLedger } from '../services/video-ledger.js'
import { listVideoShowcase } from '../services/platform-showcase.js'
import { toSnakeCase } from '../utils/transform.js'
import {
  findOfficialVolcengineConfigForModel,
  findOfficialVolcengineConfigRow,
  isOfficialSeedanceModel,
  assertOfficialVolcengineApiKey,
  isOfficialVideoRequest,
  isOfficialVolcengineConfigId,
  isPlaceholderApiKey,
  listOfficialVolcengineConfigRows,
  OFFICIAL_CHANNEL2_SUSPEND_MESSAGE,
  OFFICIAL_CHANNEL2_SUSPEND_NEW_TASKS,
  resolveOfficialVideoConfigId,
} from '../utils/official-volcengine-video.js'
import { findChengmengVideoConfigRow, getChengmengVideoModelOptions, isChengmengConfigId, isChengmengPerSecondBilling, isChengmengVideoModelAllowed, listChengmengModelOptionsForApi, findChengmengModelOption, pickChengmengChannel1UiModels, resolveChengmengUserCreditCost, syncChengmengModelCreditPricing } from '../utils/chengmeng-video-options.js'
import { isChengmengModelEnabled } from '../utils/chengmeng-model-settings.js'
import { sanitizeUserFacingProviderError } from '../utils/provider-error-sanitize.js'
import { clientFacingVideoStatus, sanitizeVideoGenerationMediaFields } from '../utils/user-facing-media-url.js'
import {
  assertGeeknowGrokApiKey,
  findGeeknowGrokVideoConfigRow,
  isGeeknowConfigId,
  isGrokVideoModel,
  isGrokVideoRequest,
  listGrokVideoModelOptions,
  resolveGrokVideoConfigId,
} from '../utils/geeknow-grok-video-options.js'
import { GROK_VIDEO_DOC_URL } from '../constants/geeknow-grok.js'
import {
  assertJimengSessionConfigured,
  assertJimengReferencesAllowed,
  isJimengVideoRequest,
  listJimengSessionSummaries,
  listJimengVideoModelOptions,
  normalizeJimengSubmitModel,
  normalizeJimengSubmitResolution,
} from '../utils/jimeng-web-video-options.js'
import { evaluateJimengSubmitAccess, resolveJimengSuccessRateForUser } from '../utils/jimeng-access-settings.js'
import { isJimengVideoModel, isJimengEnabledVideoModel, isJimengSeedance25Model, isJimengSeedance25FlashModel, isJimengSeedance25BillingModel, JIMENG_REF_LIMITS, JIMENG_ASPECT_RATIOS, JIMENG_DEFAULT_ASPECT_RATIO, formatJimengRefLimitsHint, jimengRefLimitsForModel, SEEDANCE_25_USER_REF_VIDEO_MULTIPLIER, applySeedance25UserRefVideoDiscount, resolveJimengUserCreditCost, resolveJimengSeedance25CreditsPerSecond, resolveJimengSeedance25FlashCreditsPerSecond, normalizeJimengVideoResolution, JIMENG_SEEDANCE_2_0_WITH_REF_VIDEO_CREDIT_COST, JIMENG_SEEDANCE_2_0_REF_VIDEO_MULTIPLIER, isJimengSeedance20VipModel } from '../constants/jimeng-web.js'
import { buildJimengVirtualConfig } from '../services/jimeng-web-video.js'
import { buildXyqVirtualConfig } from '../services/xyq-web-video.js'
import { buildCozeVirtualConfig } from '../services/coze-web-video.js'
import { buildFunshionVirtualConfig } from '../services/funshion-web-video.js'
import { buildXingyuemengVirtualConfig } from '../services/xingyuemeng-web-video.js'
import { buildDoubaoTrainingVirtualConfig } from '../services/doubao-training-video.js'
import { getActiveJimengSessionId, getJimengWebSession } from '../services/jimeng-web-session.js'
import { resolveJimengSessionForUserDrama } from '../services/jimeng-session-binding.js'
import { getActiveXyqSessionId, getXyqWebSession } from '../services/xyq-web-session.js'
import { resolveXyqSessionForGeneration } from '../services/xyq-session-picker.js'
import {
  assertXyqSessionConfigured,
  assertXyqReferencesAllowed,
  isXyqVideoRequest,
  listXyqSessionSummaries,
  listXyqVideoModelOptions,
  normalizeXyqSubmitModel,
} from '../utils/xyq-web-video-options.js'
import { isXyqVideoModel, isXyqEnabledVideoModel, isXyqPerSecondBilling, XYQ_REF_LIMITS, XYQ_ASPECT_RATIOS, XYQ_DEFAULT_ASPECT_RATIO } from '../constants/xyq-web.js'
import { getActiveCozeSessionId, getCozeWebSession } from '../services/coze-web-session.js'
import {
  assertCozeSessionConfigured,
  assertCozeReferencesAllowed,
  isCozeVideoRequest,
  listCozeSessionSummaries,
  listCozeVideoModelOptions,
  normalizeCozeSubmitModel,
} from '../utils/coze-web-video-options.js'
import { isCozeVideoModel, isCozeEnabledVideoModel, COZE_REF_LIMITS, COZE_ASPECT_RATIOS, COZE_DEFAULT_ASPECT_RATIO } from '../constants/coze-web.js'
import { getActiveFunshionSessionId, getFunshionWebSession } from '../services/funshion-web-session.js'
import {
  assertFunshionSessionConfigured,
  assertFunshionReferencesAllowed,
  isFunshionVideoRequest,
  listFunshionSessionSummaries,
  listFunshionVideoModelOptions,
  normalizeFunshionSubmitModel,
} from '../utils/funshion-web-video-options.js'
import { isFunshionEnabledVideoModel, FUNSHION_REF_LIMITS, FUNSHION_ASPECT_RATIOS, FUNSHION_DEFAULT_ASPECT_RATIO, FUNSHION_DEFAULT_CLARITY, FUNSHION_SITE_URL, funshionResolutionsForModel, FUNSHION_DEFAULT_VIDEO_MODEL, resolveFunshionUserCreditCost, resolveFunshionCreditCostDefault } from '../constants/funshion-web.js'
import { getFunshionResolutionCreditRates } from '../services/funshion-pricing.js'
import { canAccessFunshionChannel } from '../utils/funshion-access.js'
import { getActiveXingyuemengSessionId, getXingyuemengWebSession } from '../services/xingyuemeng-web-session.js'
import {
  assertXingyuemengSessionConfigured,
  assertXingyuemengReferencesAllowed,
  isXingyuemengVideoRequest,
  listXingyuemengSessionSummaries,
  listXingyuemengVideoModelOptions,
  normalizeXingyuemengSubmitModel,
} from '../utils/xingyuemeng-web-video-options.js'
import {
  isXingyuemengVideoModel,
  XINGYUEMENG_REF_LIMITS,
  XINGYUEMENG_ASPECT_RATIOS,
  XINGYUEMENG_DEFAULT_ASPECT_RATIO,
  XINGYUEMENG_RESOLUTIONS,
  XINGYUEMENG_DEFAULT_RESOLUTION,
  XINGYUEMENG_SITE_URL,
  XINGYUEMENG_DEFAULT_VIDEO_MODEL,
  resolveXingyuemengUserCreditCost,
  buildXingyuemengCreditCostMatrix,
} from '../constants/xingyuemeng-web.js'
import { getActiveDoubaoTrainingSessionId, getDoubaoTrainingSession } from '../services/doubao-training-session.js'
import { isDoubaoTrainingVideoModel, normalizeDoubaoTrainingModel } from '../constants/doubao-training.js'
import {
  assertDoubaoTrainingSessionConfigured,
  getDoubaoTrainingOptionsPayload,
  isDoubaoTrainingVideoRequest,
  listDoubaoTrainingModelOptions,
  listDoubaoTrainingSessionSummaries,
} from '../utils/doubao-training-video-options.js'
import {
  assertAistarslabApiKey,
  findAistarslabVideoConfigRow,
  isAistarslabConfigId,
  isAistarslabVideoModel,
  isAistarslabVideoRequest,
  listAistarslabModelOptionsForApi,
  loadAistarslabVideoConfigFromProvider,
  normalizeAistarslabVideoConfig,
  resolveAistarslabVideoConfigId,
  resolveDefaultAistarslabSelection,
  resolveAistarslabUserCreditCost,
  resolveAistarslabCreditAction,
  resolveAistarslabBillingUnit,
  isAistarslabSelectionAllowed,
  bodyHasReferenceVideo,
  syncAistarslabModelCreditPricing,
  syncAistarslabChannelsFromProvider,
} from '../utils/aistarslab-video-options.js'
import {
  applyAistarslabChannelVisibility,
  isAistarslabChannelEnabled,
} from '../utils/aistarslab-channel-settings.js'
import { AISTARSLAB_DOC_URL, AISTARSLAB_REFERENCE_VIDEO_MULTIPLIER } from '../constants/aistarslab.js'
import {
  assertAigcccApiKey,
  findAigcccVideoConfigRow,
  getAigcccVideoOptionsPayload,
  isAigcccConfigId,
  isAigcccVideoModel,
  isAigcccVideoRequest,
  resolveAigcccCreditAction,
  resolveAigcccUserCreditCost,
  resolveAigcccVideoConfigId,
} from '../utils/aigccc-video-options.js'
import { normalizeAigcccMode } from '../constants/aigccc.js'
import {
  assertSparkHubApiKey,
  assertSparkHubReferencesAllowed,
  findSparkHubVideoConfigRow,
  getSparkHubVideoOptionsPayload,
  isSparkHubConfigId,
  isSparkHubVideoModel,
  isSparkHubVideoRequest,
  resolveSparkHubCreditAction,
  resolveSparkHubVideoConfigId,
} from '../utils/spark-hub-video-options.js'
import {
  assertLingluApiKey,
  getSpecialOfferVideoOptionsPayload,
  isLingluVideoRequest,
  resolveLingluVideoConfigId,
} from '../utils/linglu-video-options.js'
import {
  isLingluDurationAllowed,
  isLingluVideoModel,
  lingluModelSpec,
  normalizeLingluAspect,
  normalizeLingluResolution,
  normalizeLingluVideoModel,
} from '../constants/linglu.js'
import { lingluKeyPublicView, saveLingluApiKey } from '../services/linglu-keys.js'
import {
  SPARK_HUB_ENABLED_VIDEO_MODELS,
  normalizeSparkHubVideoModel,
  resolveSparkHubUserCreditCost,
} from '../constants/spark-hub.js'
import {
  isSpecialOffer2VideoRequest,
  isSpecialOfferVideoRequest,
  resolveSpecialOfferUserCreditCost,
  specialOfferBillingUnit,
} from '../constants/special-offer-channel.js'
import {
  HAPPYWAN_CREDIT_ACTION,
  HAPPYWAN_MIN_MEMBER_TIER,
  HAPPYWAN_MODEL_ID,
  HAPPYWAN_TIER_RANK,
  happyWanMembershipDeniedMessage,
  happyWanModelSpec,
  isHappyWanVideoRequest,
  normalizeHappyWanDuration,
  normalizeHappyWanResolution,
  requestHasReferenceVideo,
  resolveHappyWanUserCreditCost,
  resolveHappyWanPromoKind,
} from '../constants/happywan-channel.js'
import { getHappyWanVideoOptionsPayload } from '../utils/happywan-video-options.js'
import { getActiveChannel10Membership } from '../services/channel10-membership.js'
import {
  isSpecialOffer2ModelAllowed,
  isSpecialOfferModelAllowed,
  resolveSpecialOffer2UserCreditCost,
  SPECIAL_OFFER_2_MODEL_CHOICES,
  SPECIAL_OFFER_2_STYLE,
  SPECIAL_OFFER_MODEL_CHOICES,
  SPECIAL_OFFER_RESOLUTION_CHOICES,
  specialOffer2BillingUnit,
} from '../constants/special-offer-policy.js'
import {
  releaseSpecialOfferSlot,
  reserveSpecialOfferSlot,
  specialOfferDailyRemaining,
  userCanSeeSpecialOffer,
} from '../services/special-offer-access.js'
import { SPECIAL_OFFER_INVITE_PATH } from '../constants/special-offer-invite.js'
import { API_INVITE_PATH } from '../constants/api-invite.js'
import {
  isApiInviteUser,
  resolveApiInviteCreditCost,
  resolveApiInviteHappyWanCreditCost,
} from '../services/api-invite.js'
import { getSpecialOfferPolicy, saveSpecialOfferPolicy } from '../services/special-offer-settings.js'
import {
  assertBlobdrawApiKey,
  findBlobdrawVideoConfigRow,
  getBlobdrawVideoOptionsPayload,
  isBlobdrawConfigId,
  isBlobdrawVideoModel,
  isBlobdrawVideoRequest,
  resolveBlobdrawCreditAction,
  resolveBlobdrawVideoConfigId,
} from '../utils/blobdraw-video-options.js'
import {
  BLOBDRAW_ENABLED_VIDEO_MODELS,
  isBlobdrawProvider,
  matchStoredBlobdrawModel,
  normalizeBlobdrawDuration,
  normalizeBlobdrawResolution,
  normalizeBlobdrawVideoModel,
  resolveBlobdrawUserCreditCost,
} from '../constants/blobdraw.js'
import { userCanUseBlobdrawChannel, userCanUseComfyH3Channel } from '../utils/blobdraw-access.js'
import {
  getComfyH3VideoOptionsPayload,
  isComfyH3VideoRequest,
  resolveComfyH3CreditAction,
} from '../utils/comfy-h3-options.js'
import {
  isComfyH3Provider,
  normalizeComfyH3Duration,
  normalizeComfyH3VideoModel,
  resolveComfyH3UserCreditCost,
} from '../constants/comfy-h3.js'
import { buildComfyH3VirtualConfig, getComfyH3QueueStats } from '../services/comfy-h3-queue.js'

const app = new Hono()

function resolveVideoConfig(body: Record<string, unknown>) {
  if (isJimengVideoRequest(body)) {
    return buildJimengVirtualConfig(body.model ? String(body.model) : undefined)
  }
  if (isXyqVideoRequest(body)) {
    return buildXyqVirtualConfig(body.model ? String(body.model) : undefined)
  }
  if (isCozeVideoRequest(body)) {
    return buildCozeVirtualConfig(body.model ? String(body.model) : undefined)
  }
  if (isFunshionVideoRequest(body)) {
    return buildFunshionVirtualConfig(body.model ? String(body.model) : undefined)
  }
  if (isXingyuemengVideoRequest(body)) {
    return buildXingyuemengVirtualConfig(body.model ? String(body.model) : undefined)
  }
  if (isDoubaoTrainingVideoRequest(body)) {
    return buildDoubaoTrainingVirtualConfig(body.model ? String(body.model) : undefined)
  }
  if (isComfyH3VideoRequest(body)) {
    return buildComfyH3VirtualConfig(body.model ? String(body.model) : undefined)
  }

  const grokConfigId = resolveGrokVideoConfigId(body)
  if (grokConfigId != null) {
    return getConfigById(grokConfigId, { includeInactive: true })
  }

  const aistarslabConfigId = resolveAistarslabVideoConfigId(body)
  if (aistarslabConfigId != null) {
    return getConfigById(aistarslabConfigId, { includeInactive: true })
  }

  const aigcccConfigId = resolveAigcccVideoConfigId(body)
  if (aigcccConfigId != null) {
    return getConfigById(aigcccConfigId, { includeInactive: true })
  }

  const lingluConfigId = resolveLingluVideoConfigId(body)
  if (lingluConfigId != null) {
    return getConfigById(lingluConfigId, { includeInactive: true })
  }

  const sparkHubConfigId = resolveSparkHubVideoConfigId(body)
  if (sparkHubConfigId != null) {
    return getConfigById(sparkHubConfigId, { includeInactive: true })
  }

  const blobdrawConfigId = resolveBlobdrawVideoConfigId(body)
  if (blobdrawConfigId != null) {
    return getConfigById(blobdrawConfigId, { includeInactive: true })
  }

  const officialConfigId = resolveOfficialVideoConfigId(body)
  if (officialConfigId != null) {
    return getConfigById(officialConfigId, { includeInactive: true })
  }

  let configId = body.config_id != null ? Number(body.config_id) : undefined
  if (body.storyboard_id) {
    const [sb] = db.select().from(schema.storyboards).where(eq(schema.storyboards.id, Number(body.storyboard_id))).all()
    if (sb) {
      const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, sb.episodeId)).all()
      if (ep?.videoConfigId != null) configId = ep.videoConfigId
    }
  }
  if (configId) {
    const includeInactive = isOfficialVolcengineConfigId(configId)
      || isOfficialSeedanceModel(body.model)
      || isGeeknowConfigId(configId)
      || isGrokVideoModel(String(body.model || ''))
      || isAistarslabConfigId(configId)
      || isAigcccConfigId(configId)
      || isSparkHubConfigId(configId)
      || isBlobdrawConfigId(configId)
    return getConfigById(configId, includeInactive ? { includeInactive: true } : undefined)
  }
  return getActiveConfig('video')
}

function resolveEffectiveVideoModel(body: Record<string, unknown>, config: ReturnType<typeof getConfigById>) {
  if (body.model) return String(body.model)
  if (isChengmengProvider(config?.provider)) {
    return CHENGMENG_VIDEO_MODELS.SEEDANCE_2_0_FAST
  }
  return config?.model || null
}

function assertChengmengVideoModel(body: Record<string, unknown>, allowedModels: Awaited<ReturnType<typeof getChengmengVideoModelOptions>>) {
  if (!body.model) return null
  const model = String(body.model).trim()
  if (!isChengmengVideoModelAllowed(model, allowedModels)) {
    const allowed = allowedModels.map(item => item.id).join(', ')
    return `不支持的橙盟视频模型：${model}${allowed ? `（可用：${allowed}）` : ''}`
  }
  return null
}

// POST /videos — Generate video
app.post('/', async (c) => {
  const body = await c.req.json()
  if (!body.prompt) return badRequest(c, 'prompt is required')

  // Open API 标记仅信任本机回环转发；客户端伪造一律剥掉
  {
    const { isTrustedOpenLingluRequest } = await import('./open-linglu.js')
    if (!isTrustedOpenLingluRequest(c)) delete body.open_linglu_api
  }

  if (isOfficialVideoRequest(body)) {
    if (OFFICIAL_CHANNEL2_SUSPEND_NEW_TASKS) {
      return badRequest(c, OFFICIAL_CHANNEL2_SUSPEND_MESSAGE)
    }
    // 通道2 默认 Fast；全员可选 Seedance 2.0 / Mini / 2.5；分辨率 480p/720p
    const authUser = getAuthUser(c)
    body.model = resolveOfficialChannel2Model(
      body.model,
      authUser?.username,
      authUser?.role,
    )
    body.resolution = resolveOfficialChannel2Resolution(
      body.resolution,
      authUser?.username,
      authUser?.role,
      body.model,
    )
    const candidates = listOfficialVolcengineConfigRows()
    if (!candidates.length) {
      return badRequest(c, '未配置火山官方 Seedance 视频服务，请联系管理员在设置中添加 provider=volcengine、Base URL 为 ark.cn-beijing.volces.com 的配置')
    }
    if (body.config_id != null && !isOfficialVolcengineConfigId(body.config_id)) {
      return badRequest(c, '官方 Seedance 模型需使用火山方舟官方视频配置')
    }
    const officialConfigId = resolveOfficialVideoConfigId(body)
    if (!officialConfigId) {
      return badRequest(c, '未找到与所选模型匹配的火山官方视频配置')
    }
    body.config_id = officialConfigId
  }

  if (isGrokVideoRequest(body)) {
    if (!body.model || !isGrokVideoModel(body.model)) {
      return badRequest(c, 'Grok 视频生成需选择 grok-video 模型')
    }
    const row = findGeeknowGrokVideoConfigRow()
    if (!row) {
      return badRequest(c, '未配置 GeekNow 服务，请在设置中添加 provider=geeknow 的图片或视频配置')
    }
    if (body.config_id != null && !isGeeknowConfigId(body.config_id)) {
      return badRequest(c, 'Grok 视频需使用 GeekNow 配置')
    }
    const grokConfigId = resolveGrokVideoConfigId(body)
    if (!grokConfigId) {
      return badRequest(c, '未找到 GeekNow Grok 视频配置')
    }
    body.config_id = grokConfigId
  }

  if (isJimengVideoRequest(body)) {
    if (!body.model || !isJimengVideoModel(String(body.model))) {
      return badRequest(c, '即梦视频生成需选择 jimeng-video 模型')
    }
    if (!isJimengEnabledVideoModel(String(body.model))) {
      return badRequest(c, '所选即梦模型不可用，请刷新页面后重选')
    }
    const accessUser = getAuthUser(c)
    const accessDenied = evaluateJimengSubmitAccess(accessUser)
    if (accessDenied) {
      logTaskWarn('JimengAccess', 'submit-gated', {
        userId: accessUser.id,
        rate: resolveJimengSuccessRateForUser(accessUser.id).successRate,
      })
      return badRequest(c, accessDenied)
    }
    try {
      assertJimengReferencesAllowed(body)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    try {
      assertJimengSessionConfigured()
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    const jimengSessionId = String(body.jimeng_session_id || body.jimengSessionId || '').trim()
    if (jimengSessionId) {
      const user = getAuthUser(c)
      if (user.role !== 'admin') {
        delete body.jimeng_session_id
        delete body.jimengSessionId
      } else if (!getJimengWebSession(jimengSessionId)) {
        return badRequest(c, '所选即梦 Session 不存在')
      }
    }
    body.provider = 'jimeng_web'
    const jimengModel = normalizeJimengSubmitModel(body)
    normalizeJimengSubmitResolution(body, jimengModel)
  }

  if (isXyqVideoRequest(body)) {
    if (!body.model || !isXyqVideoModel(String(body.model))) {
      return badRequest(c, 'S通道5视频生成需选择对应模型')
    }
    if (!isXyqEnabledVideoModel(String(body.model))) {
      return badRequest(c, '所选S通道5模型不可用，请刷新页面后重选')
    }
    try {
      assertXyqReferencesAllowed(body)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    try {
      assertXyqSessionConfigured()
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    const xyqSessionId = String(body.xyq_session_id || body.xyqSessionId || '').trim()
    if (xyqSessionId) {
      const user = getAuthUser(c)
      if (user.role !== 'admin') {
        delete body.xyq_session_id
        delete body.xyqSessionId
      } else if (!getXyqWebSession(xyqSessionId)) {
        return badRequest(c, '所选S通道5 Access Key 不存在')
      }
    }
    body.provider = 'xyq_web'
    normalizeXyqSubmitModel(body)
  }

  if (isCozeVideoRequest(body)) {
    if (!body.model || !isCozeVideoModel(String(body.model))) {
      return badRequest(c, 'S通道7视频生成需选择对应模型')
    }
    if (!isCozeEnabledVideoModel(String(body.model))) {
      return badRequest(c, '所选S通道7模型不可用，请刷新页面后重选')
    }
    try {
      assertCozeReferencesAllowed(body)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    try {
      assertCozeSessionConfigured()
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    const cozeSessionId = String(body.coze_session_id || body.cozeSessionId || '').trim()
    if (cozeSessionId) {
      const user = getAuthUser(c)
      if (user.role !== 'admin') {
        delete body.coze_session_id
        delete body.cozeSessionId
      } else if (!getCozeWebSession(cozeSessionId)) {
        return badRequest(c, '所选S通道7 Session 不存在')
      }
    }
    body.provider = 'coze_web'
    normalizeCozeSubmitModel(body)
  }

  if (isFunshionVideoRequest(body)) {
    const user = getAuthUser(c)
    if (!canAccessFunshionChannel(user)) {
      return badRequest(c, 'S通道8 暂未开放')
    }
    if (!body.model || !isFunshionEnabledVideoModel(String(body.model))) {
      return badRequest(c, 'S通道8视频生成需选择对应模型')
    }
    try {
      assertFunshionReferencesAllowed(body)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    try {
      assertFunshionSessionConfigured()
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    const funshionSessionId = String(body.funshion_session_id || body.funshionSessionId || '').trim()
    if (funshionSessionId) {
      if (user.role !== 'admin') {
        delete body.funshion_session_id
        delete body.funshionSessionId
      } else if (!getFunshionWebSession(funshionSessionId)) {
        return badRequest(c, '所选S通道8 Session 不存在')
      }
    }
    body.provider = 'funshion_web'
    normalizeFunshionSubmitModel(body)
  }

  if (isXingyuemengVideoRequest(body)) {
    const user = getAuthUser(c)
    if (!body.model || !isXingyuemengVideoModel(String(body.model))) {
      return badRequest(c, 'S通道9视频生成需选择对应模型')
    }
    try {
      assertXingyuemengReferencesAllowed(body)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    try {
      assertXingyuemengSessionConfigured()
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    const xingyuemengSessionId = String(body.xingyuemeng_session_id || body.xingyuemengSessionId || '').trim()
    if (xingyuemengSessionId) {
      if (user.role !== 'admin') {
        delete body.xingyuemeng_session_id
        delete body.xingyuemengSessionId
      } else if (!getXingyuemengWebSession(xingyuemengSessionId)) {
        return badRequest(c, '所选S通道9 Session 不存在')
      }
    }
    body.provider = 'xingyuemeng_web'
    normalizeXingyuemengSubmitModel(body)
  }

  if (isDoubaoTrainingVideoRequest(body)) {
    if (!body.model || !isDoubaoTrainingVideoModel(String(body.model))) {
      return badRequest(c, '豆包培训视频需选择培训模型（Seedance 2.0 Fast / Mini）')
    }
    body.model = normalizeDoubaoTrainingModel(String(body.model))
    try {
      assertDoubaoTrainingSessionConfigured()
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    const doubaoSessionId = String(body.doubao_training_session_id || body.doubaoTrainingSessionId || '').trim()
    if (doubaoSessionId && !getDoubaoTrainingSession(doubaoSessionId)) {
      return badRequest(c, '所选豆包培训 Session 不存在')
    }
    body.provider = 'doubao_training'
  }

  if (isAistarslabVideoRequest(body)) {
    if (!body.model || !isAistarslabVideoModel(String(body.model))) {
      return badRequest(c, 'Seedance VIP 视频生成需选择 Seedance 2.0 模型')
    }
    const row = findAistarslabVideoConfigRow()
    if (!row) {
      return badRequest(c, '未配置 Seedance VIP 视频服务，请在设置中添加视频配置')
    }
    if (body.config_id != null && !isAistarslabConfigId(body.config_id)) {
      return badRequest(c, 'Seedance VIP 视频需使用对应通道配置')
    }
    const aistarslabConfigId = resolveAistarslabVideoConfigId(body)
    if (!aistarslabConfigId) {
      return badRequest(c, '未找到 Seedance VIP 视频配置')
    }
    body.config_id = aistarslabConfigId
    // 预热上游线路缓存，供按秒/按条扣费判断
    try {
      await loadAistarslabVideoConfigFromProvider(row, { refresh: false })
    } catch {
      // 扣费可回退到积分定价表
    }
  }

  if (isAigcccVideoRequest(body)) {
    if (!body.model || !isAigcccVideoModel(String(body.model))) {
      return badRequest(c, 'S通道6 需选择 Mini 或 Pro 档位')
    }
    body.model = normalizeAigcccMode(String(body.model))
    const row = findAigcccVideoConfigRow()
    if (!row) {
      return badRequest(c, '未配置 S通道6 视频服务，请在设置中添加视频配置')
    }
    if (body.config_id != null && !isAigcccConfigId(body.config_id)) {
      return badRequest(c, 'S通道6 需使用对应通道配置')
    }
    const aigcccConfigId = resolveAigcccVideoConfigId(body)
    if (!aigcccConfigId) {
      return badRequest(c, '未找到 S通道6 视频配置')
    }
    body.config_id = aigcccConfigId
    const refUrls = Array.isArray(body.reference_image_urls) ? body.reference_image_urls : []
    const contentRefs = Array.isArray(body.content_refs) ? body.content_refs : []
    const hasImageRef = !!(
      body.image_url
      || body.first_frame_url
      || body.last_frame_url
      || refUrls.some((u: unknown) => String(u || '').trim())
      || contentRefs.some((ref: any) => String(ref?.type || '').toLowerCase() === 'image' && String(ref?.url || '').trim())
    )
    if (!hasImageRef) {
      return badRequest(c, 'S通道6 至少需要 1 张参考图')
    }
  }

  // HappyWan 限时特价：灵鹿 happywan discount，基础会员+（API 邀请用户放行）
  if (isHappyWanVideoRequest(body)) {
    const auth = getAuthUser(c)
    if (String(auth.role || '') !== 'admin' && !isApiInviteUser(auth.id)) {
      const mem = getActiveChannel10Membership(auth.id)
      const rank = mem?.tier ? (HAPPYWAN_TIER_RANK[mem.tier] || 0) : 0
      if (rank < HAPPYWAN_TIER_RANK[HAPPYWAN_MIN_MEMBER_TIER]) {
        return forbidden(c, happyWanMembershipDeniedMessage())
      }
    }
    delete body.spark_hub
    delete body.special_offer
    body.linglu = true
    body.happywan_offer = true
    body.model = HAPPYWAN_MODEL_ID
    const spec = happyWanModelSpec()
    const seconds = normalizeHappyWanDuration(body.duration != null ? Number(body.duration) : null)
    body.duration = seconds
    const resolution = normalizeHappyWanResolution(body.resolution != null ? String(body.resolution) : null)
    if (!spec.resolutions.includes(resolution)) {
      return badRequest(c, `清晰度只支持 ${spec.resolutions.join(' / ')}`)
    }
    body.resolution = resolution
    const aspect = normalizeLingluAspect(
      HAPPYWAN_MODEL_ID,
      body.aspect_ratio != null ? String(body.aspect_ratio) : (body.aspectRatio != null ? String(body.aspectRatio) : null),
    )
    if (!spec.aspects.includes(aspect)) {
      return badRequest(c, `画面比例只支持 ${spec.aspects.join(' / ')}`)
    }
    body.aspect_ratio = aspect
    const lingluConfigId = resolveLingluVideoConfigId({ ...body, linglu: true, model: HAPPYWAN_MODEL_ID })
    if (!lingluConfigId) {
      return badRequest(c, '未配置活动通道 API Key，请管理员在设置中填写')
    }
    body.config_id = lingluConfigId
  }

  // 特价通道走灵鹿按条模型，不走通道10
  if (isSpecialOfferVideoRequest(body)) {
    const auth = getAuthUser(c)
    const openLinglu = body.open_linglu_api === true || body.open_linglu_api === 1 || body.open_linglu_api === '1'
    if (!openLinglu) {
      if (!userCanSeeSpecialOffer(auth.id)) {
        return forbidden(c, '活动通道不可用')
      }
    }
    const policy = getSpecialOfferPolicy()
    if (!policy.enabled) return forbidden(c, '活动通道不可用')
    // Open API / API 邀请用户不限每日条数
    if (
      !openLinglu
      && !isApiInviteUser(auth.id)
      && String(auth.role || '') !== 'admin'
      && specialOfferDailyRemaining(auth.id) <= 0
    ) {
      return badRequest(c, policy.exhausted_message)
    }
    delete body.spark_hub
    body.linglu = true
    if (!body.model || !isLingluVideoModel(String(body.model))) {
      return badRequest(c, '请选择活动通道模型')
    }
    body.model = normalizeLingluVideoModel(String(body.model))
    if (!isSpecialOfferModelAllowed(body.model, policy)) {
      return badRequest(c, '该模型暂不可用')
    }
    const spec = lingluModelSpec(body.model)
    const seconds = Math.round(Number(body.duration))
    if (!isLingluDurationAllowed(body.model, seconds)) {
      return badRequest(c, `时长只支持 ${spec.seconds.join(' / ')} 秒`)
    }
    body.duration = seconds
    const resolution = normalizeLingluResolution(body.model, body.resolution != null ? String(body.resolution) : null)
    if (!spec.resolutions.includes(resolution)) {
      return badRequest(c, `清晰度只支持 ${spec.resolutions.join(' / ')}`)
    }
    body.resolution = resolution
    const aspect = normalizeLingluAspect(
      body.model,
      body.aspect_ratio != null ? String(body.aspect_ratio) : (body.aspectRatio != null ? String(body.aspectRatio) : null),
    )
    if (!spec.aspects.includes(aspect)) {
      return badRequest(c, `画面比例只支持 ${spec.aspects.join(' / ')}`)
    }
    body.aspect_ratio = aspect
    if (spec.imageRequired) {
      const refUrls = Array.isArray(body.reference_image_urls) ? body.reference_image_urls : []
      const contentRefs = Array.isArray(body.content_refs) ? body.content_refs : []
      const hasImage = !!(
        body.image_url
        || body.first_frame_url
        || refUrls.some((u: unknown) => String(u || '').trim())
        || contentRefs.some((ref: any) => String(ref?.type || '').toLowerCase() === 'image' && String(ref?.url || '').trim())
      )
      if (!hasImage) return badRequest(c, '该模型至少需要 1 张参考图')
    }
    const lingluConfigId = resolveLingluVideoConfigId(body)
    if (!lingluConfigId) {
      return badRequest(c, '未配置活动通道 API Key，请管理员在设置中填写')
    }
    body.config_id = lingluConfigId
  }

  if (isSpecialOffer2VideoRequest(body)) {
    return forbidden(c, '该通道已下线')
  }

  if (isSparkHubVideoRequest(body) && !isSpecialOfferVideoRequest(body)) {
    if (!body.model || !isSparkHubVideoModel(String(body.model))) {
      return badRequest(c, '通道10 需选择 Seedance 模型档位')
    }
    body.model = normalizeSparkHubVideoModel(String(body.model))
    if (!(SPARK_HUB_ENABLED_VIDEO_MODELS as readonly string[]).includes(body.model)) {
      return badRequest(c, '该模型已下架，请选择 S 2.0 Fast / 2.0 / 2.5')
    }
    try {
      assertSparkHubReferencesAllowed(body)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    const row = findSparkHubVideoConfigRow()
    if (!row) {
      return badRequest(c, '未配置通道10 视频服务，请在设置中添加视频配置或配置 SHANGHAIOPC_AK')
    }
    if (body.config_id != null && !isSparkHubConfigId(body.config_id)) {
      return badRequest(c, '通道10 需使用对应通道配置')
    }
    const sparkHubConfigId = resolveSparkHubVideoConfigId(body)
    if (!sparkHubConfigId) {
      return badRequest(c, '未找到通道10 视频配置')
    }
    body.config_id = sparkHubConfigId
  }

  if (isComfyH3VideoRequest(body)) {
    if (!userCanUseComfyH3Channel(getAuthUser(c).id)) {
      return forbidden(c, '通道12 仅对 lingjing 团队开放')
    }
    body.model = normalizeComfyH3VideoModel(body.model != null ? String(body.model) : undefined)
    body.duration = normalizeComfyH3Duration(body.duration != null ? Number(body.duration) : undefined)
    const refs = Array.isArray(body.content_refs) ? body.content_refs : []
    const imageUrls = Array.isArray(body.reference_image_urls) ? body.reference_image_urls : []
    const hasImage = !!(body.image_url || body.first_frame_url)
      || imageUrls.some((u: unknown) => String(u || '').trim())
      || refs.some((ref: any) => String(ref?.type || '').toLowerCase() === 'image' && String(ref?.url || '').trim())
    if (!hasImage) {
      return badRequest(c, '通道12 至少需要 1 张参考图')
    }
  }

  if (isBlobdrawVideoRequest(body)) {
    const specialOffer2 = isSpecialOffer2VideoRequest(body)
    if (!specialOffer2 && !userCanUseBlobdrawChannel(getAuthUser(c).id)) {
      return forbidden(c, '通道11 仅对 lingjing 团队开放')
    }
    if (!body.model || !isBlobdrawVideoModel(String(body.model))) {
      return badRequest(c, specialOffer2 ? '请选择模型' : '通道11 需选择 Seedance2.5-TJA渠道A')
    }
    const requestedBlobdraw = matchStoredBlobdrawModel(String(body.model))
    if (
      !specialOffer2
      && requestedBlobdraw
      && !(BLOBDRAW_ENABLED_VIDEO_MODELS as readonly string[]).includes(requestedBlobdraw)
    ) {
      return badRequest(c, '该模型已下架')
    }
    if (specialOffer2 && !isSpecialOffer2ModelAllowed(String(body.model), getSpecialOfferPolicy())) {
      return badRequest(c, '该模型暂不可用')
    }
    body.model = normalizeBlobdrawVideoModel(String(body.model))
    if (!specialOffer2 && !(BLOBDRAW_ENABLED_VIDEO_MODELS as readonly string[]).includes(body.model)) {
      return badRequest(c, '通道11 需选择 Seedance2.5-TJA渠道A')
    }
    body.duration = normalizeBlobdrawDuration(body.duration != null ? Number(body.duration) : undefined, String(body.model))
    body.resolution = normalizeBlobdrawResolution(body.resolution != null ? String(body.resolution) : undefined, String(body.model))
    const row = findBlobdrawVideoConfigRow()
    if (!row) {
      return badRequest(c, specialOffer2
        ? '未配置特价通道2 视频服务，请联系管理员'
        : '未配置通道11 视频服务，请联系管理员配置 BLOBDRAW_API_KEY')
    }
    if (body.config_id != null && !isBlobdrawConfigId(body.config_id)) {
      return badRequest(c, specialOffer2 ? '特价通道2 配置不正确' : '通道11 需使用对应通道配置')
    }
    const blobdrawConfigId = resolveBlobdrawVideoConfigId(body)
    if (!blobdrawConfigId) {
      return badRequest(c, specialOffer2 ? '未找到特价通道2 视频配置' : '未找到通道11 视频配置')
    }
    body.config_id = blobdrawConfigId
  }

  let videoConfig = resolveVideoConfig(body)
  // 通道1：忽略前端/分集缓存的失效 config_id，强制走当前启用的橙盟 Key
  if (
    isChengmengProvider(videoConfig?.provider)
    || (body.config_id != null && isChengmengConfigId(body.config_id))
  ) {
    const activeRow = findChengmengVideoConfigRow()
    if (!activeRow?.isActive) {
      return badRequest(c, '橙盟视频配置未启用，请联系管理员')
    }
    if (body.config_id != null && Number(body.config_id) !== activeRow.id) {
      logTaskWarn('VideoAPI', 'chengmeng-stale-config-redirect', {
        fromConfigId: body.config_id,
        toConfigId: activeRow.id,
      })
    }
    body.config_id = activeRow.id
    videoConfig = getConfigById(activeRow.id) || videoConfig
  }
  if (isOfficialVideoRequest(body) && videoConfig?.provider !== 'volcengine') {
    return badRequest(c, '官方视频必须使用火山方舟 API，当前配置通道不正确')
  }
  if (isGrokVideoRequest(body) && videoConfig?.provider !== 'geeknow') {
    return badRequest(c, 'Grok 视频必须使用 GeekNow 配置')
  }
  if (isJimengVideoRequest(body) && videoConfig?.provider !== 'jimeng_web') {
    return badRequest(c, '即梦视频通道不正确')
  }
  if (isXyqVideoRequest(body) && videoConfig?.provider !== 'xyq_web') {
    return badRequest(c, 'S通道5视频通道不正确')
  }
  if (isCozeVideoRequest(body) && videoConfig?.provider !== 'coze_web') {
    return badRequest(c, 'S通道7视频通道不正确')
  }
  if (isFunshionVideoRequest(body) && videoConfig?.provider !== 'funshion_web') {
    return badRequest(c, 'S通道8视频通道不正确')
  }
  if (isXingyuemengVideoRequest(body) && videoConfig?.provider !== 'xingyuemeng_web') {
    return badRequest(c, 'S通道9视频通道不正确')
  }
  if (isDoubaoTrainingVideoRequest(body) && videoConfig?.provider !== 'doubao_training') {
    return badRequest(c, '豆包培训视频通道不正确')
  }
  if (isAistarslabVideoRequest(body) && videoConfig?.provider !== 'aistarslab') {
    return badRequest(c, 'Seedance VIP 视频通道配置不正确')
  }
  if (isAigcccVideoRequest(body) && videoConfig?.provider !== 'aigccc') {
    return badRequest(c, 'S通道6 视频通道配置不正确')
  }
  if (isSparkHubVideoRequest(body) && videoConfig?.provider !== 'spark_hub') {
    return badRequest(c, '通道10 视频通道配置不正确')
  }
  if (isBlobdrawVideoRequest(body) && videoConfig?.provider !== 'blobdraw') {
    return badRequest(c, isSpecialOffer2VideoRequest(body) ? '特价通道2 配置不正确' : '通道11 视频通道配置不正确')
  }
  if (isComfyH3VideoRequest(body) && videoConfig?.provider !== 'comfy_h3') {
    return badRequest(c, '通道12 视频通道配置不正确')
  }
  if (isBlobdrawProvider(videoConfig?.provider) && !isSpecialOffer2VideoRequest(body) && !userCanUseBlobdrawChannel(getAuthUser(c).id)) {
    return forbidden(c, '通道11 仅对 lingjing 团队开放')
  }
  if (isComfyH3Provider(videoConfig?.provider) && !userCanUseComfyH3Channel(getAuthUser(c).id)) {
    return forbidden(c, '通道12 仅对 lingjing 团队开放')
  }
  {
    const accessErr = assertUserVideoChannelSubmitAccess(getAuthUser(c), body, videoConfig)
    if (accessErr) return forbidden(c, accessErr)
  }
  if (isChengmengProvider(videoConfig?.provider) && body.model) {
    const model = String(body.model).trim()
    if (!isChengmengModelEnabled(model)) {
      return badRequest(c, '该模型已停用，请联系管理员在「设置 → 积分」中启用')
    }
    const remoteModels = await getChengmengVideoModelOptions(videoConfig)
    syncChengmengModelCreditPricing(remoteModels)
    const allowedModels = pickChengmengChannel1UiModels(remoteModels)
    const modelError = assertChengmengVideoModel(body, allowedModels)
    if (modelError) return badRequest(c, modelError)
  }
  if (isOfficialVideoRequest(body)) {
    try {
      assertOfficialVolcengineApiKey(videoConfig)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    const authUser = getAuthUser(c)
    body.model = resolveOfficialChannel2Model(
      body.model,
      authUser?.username,
      authUser?.role,
    )
    body.resolution = resolveOfficialChannel2Resolution(
      body.resolution,
      authUser?.username,
      authUser?.role,
      body.model,
    )
  }
  if (isGrokVideoRequest(body)) {
    try {
      assertGeeknowGrokApiKey(videoConfig)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
  }
  if (isAistarslabVideoRequest(body)) {
    try {
      assertAistarslabApiKey(videoConfig)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
    const channel = String(body.aistarslab_channel || body.channel || '').trim()
    const model = String(body.model || '').trim()
    if (channel && !isAistarslabChannelEnabled(channel)) {
      return badRequest(c, '该线路已停用，请联系管理员在「设置 → 积分」中启用')
    }
    if (channel && model && videoConfig && !isPlaceholderApiKey(videoConfig.apiKey)) {
      try {
        const remote = applyAistarslabChannelVisibility(
          await loadAistarslabVideoConfigFromProvider(videoConfig),
        )
        if (remote.channels.length && !isAistarslabSelectionAllowed(remote, channel, model)) {
          return badRequest(c, '所选线路与模型不可用，请刷新页面后重选')
        }
      } catch {
        /* 配置拉取失败时仍允许提交，由上游校验 */
      }
    }
  }
  if (isAigcccVideoRequest(body)) {
    try {
      assertAigcccApiKey(videoConfig)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
  }
  if (isSparkHubVideoRequest(body) && !isSpecialOfferVideoRequest(body)) {
    try {
      assertSparkHubApiKey(videoConfig)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
  }
  if (isLingluVideoRequest(body) || isSpecialOfferVideoRequest(body)) {
    try {
      assertLingluApiKey(videoConfig)
    } catch (err: any) {
      return badRequest(c, err.message)
    }
  }
  if (isBlobdrawVideoRequest(body)) {
    try {
      assertBlobdrawApiKey(videoConfig)
    } catch (err: any) {
      return badRequest(c, isSpecialOffer2VideoRequest(body)
        ? '未配置特价通道2 视频服务，请联系管理员'
        : err.message)
    }
  }


  // Seedance 系通道：提交前校验参考图宽高（300–6000），避免上游审核失败后退款
  const needsSeedanceImageDimCheck = isOfficialVideoRequest(body)
    || isJimengVideoRequest(body)
    || isXyqVideoRequest(body)
    || isCozeVideoRequest(body)
    || isFunshionVideoRequest(body)
    || isXingyuemengVideoRequest(body)
    || isSparkHubVideoRequest(body)
    || isLingluVideoRequest(body)
    || isBlobdrawVideoRequest(body)
    || isAistarslabVideoRequest(body)
    || isChengmengProvider(videoConfig?.provider)
    || isDoubaoTrainingVideoRequest(body)
  if (needsSeedanceImageDimCheck) {
    try {
      await assertSeedanceReferenceImageDimensions(body)
    } catch (err: any) {
      return badRequest(c, err?.message || '参考图尺寸不符合要求')
    }
  }

  const effectiveModel = resolveEffectiveVideoModel(body, videoConfig)
  const billing = resolveVideoCreditCharge(
    videoConfig?.provider,
    effectiveModel,
    body.duration != null ? Number(body.duration) : undefined,
    (isOfficialVideoRequest(body) || isXingyuemengVideoRequest(body) || isSparkHubVideoRequest(body) || isBlobdrawVideoRequest(body) || isComfyH3VideoRequest(body))
      ? (body.resolution != null ? String(body.resolution) : undefined)
      : undefined,
  )

  const aistarslabRequest = isAistarslabVideoRequest(body)
  const aigcccRequest = isAigcccVideoRequest(body)
  const specialOfferRequest = isSpecialOfferVideoRequest(body)
  const specialOffer2Request = isSpecialOffer2VideoRequest(body)
  const happyWanRequest = isHappyWanVideoRequest(body)
  if (specialOfferRequest) {
    delete body.spark_hub
    body.linglu = true
  }
  if (happyWanRequest) {
    delete body.spark_hub
    delete body.special_offer
    body.linglu = true
    body.happywan_offer = true
  }
  if (specialOffer2Request) {
    body.blobdraw = true
  }
  const sparkHubRequest = isSparkHubVideoRequest(body) && !specialOfferRequest && !happyWanRequest
  const lingluRequest = isLingluVideoRequest(body) || specialOfferRequest || happyWanRequest
  const blobdrawRequest = isBlobdrawVideoRequest(body)
  const comfyH3Request = isComfyH3VideoRequest(body)
  const jimengRequest = isJimengVideoRequest(body)
  const xyqRequest = isXyqVideoRequest(body)
  const cozeRequest = isCozeVideoRequest(body)
  const funshionRequest = isFunshionVideoRequest(body)
  const xingyuemengRequest = isXingyuemengVideoRequest(body)
  const officialRequest = isOfficialVideoRequest(body)

  // 通道4/5/8/10：关联项目时必须绑定分集（写入 studio storyboard）
  if ((xyqRequest || funshionRequest || jimengRequest || sparkHubRequest || lingluRequest || blobdrawRequest || comfyH3Request) && body.drama_id != null) {
    if (!body.storyboard_id && body.episode_id == null && body.episode_number == null) {
      return badRequest(c, '请选择集数')
    }
    try {
      const studioSbId = attachStudioStoryboardFromBody(body as Record<string, unknown>)
      if (!studioSbId) {
        return badRequest(c, '集数无效或与项目不匹配')
      }
      body.storyboard_id = studioSbId
    } catch (err: any) {
      return badRequest(c, String(err?.message || '集数绑定失败'))
    }
  }

  const chengmengRequest = isChengmengProvider(videoConfig?.provider)
  const aistarslabBillingUnit = aistarslabRequest ? resolveAistarslabBillingUnit(body) : null
  const chengmengBillingUnit = chengmengRequest
    ? (isChengmengPerSecondBilling(findChengmengModelOption(effectiveModel)) ? 'second' : 'flat')
    : null
  const xyqBillingUnit = xyqRequest
    ? (isXyqPerSecondBilling(effectiveModel) ? 'second' : 'flat')
    : null
  const seedance25UserRefDiscount = (
    (jimengRequest && isJimengSeedance25BillingModel(effectiveModel))
    || (xyqRequest && isXyqPerSecondBilling(effectiveModel))
  ) && bodyHasReferenceVideo(body)
  const jimengSeedance25Resolution = jimengRequest && isJimengSeedance25BillingModel(effectiveModel)
    ? normalizeJimengVideoResolution(
      body.resolution != null ? String(body.resolution) : null,
      effectiveModel,
    )
    : null
  const seedance25FlatCost = seedance25UserRefDiscount && xyqRequest
    ? applySeedance25UserRefVideoDiscount(
      getActionCost(billing.action, billing.quantity),
      true,
    )
    : null
  const jimengHasUserRefVideo = jimengRequest && bodyHasReferenceVideo(body)
  const jimengVipRefBump = jimengHasUserRefVideo && isJimengSeedance20VipModel(effectiveModel)
  const jimengUnitCost = jimengRequest ? getActionCost(billing.action, 1) : null
  let jimengFlatCost = jimengRequest
    ? resolveJimengUserCreditCost(
      effectiveModel,
      body.duration != null ? Number(body.duration) : undefined,
      jimengUnitCost,
      !!jimengVipRefBump,
      jimengSeedance25Resolution,
    )
    : null
  if (jimengFlatCost != null && jimengRequest && isJimengSeedance25BillingModel(effectiveModel) && jimengHasUserRefVideo) {
    jimengFlatCost = applySeedance25UserRefVideoDiscount(jimengFlatCost, true)
  }
  const fromInfiniteCanvas = isInfiniteCanvasClient(body)
  const chargeContext: ChargeContext = {
    summary: fromInfiniteCanvas ? '无限画布视频生成' : '生成镜头视频',
    quantity: billing.quantity,
    dramaId: body.drama_id ? Number(body.drama_id) : undefined,
    resourceType: fromInfiniteCanvas ? 'infinite_canvas' : 'storyboard',
    resourceId: body.storyboard_id ? Number(body.storyboard_id) : undefined,
    metadata: {
      billed_seconds: billing.billedSeconds,
      provider: videoConfig?.provider || null,
      model: effectiveModel,
      ...(fromInfiniteCanvas ? { client_source: CLIENT_SOURCE_INFINITE_CANVAS } : {}),
      resolution: (isOfficialVideoRequest(body) || xingyuemengRequest || sparkHubRequest || blobdrawRequest || comfyH3Request || funshionRequest || (jimengRequest && isJimengSeedance25BillingModel(effectiveModel)))
        ? (body.resolution != null ? String(body.resolution) : undefined)
        : undefined,
      ...(jimengRequest && isJimengSeedance25BillingModel(effectiveModel) && jimengSeedance25Resolution
        ? { jimeng_seedance25_resolution: jimengSeedance25Resolution }
        : {}),
      billing_unit: specialOfferRequest
        ? specialOfferBillingUnit(effectiveModel)
        : happyWanRequest
          ? 'second'
        : specialOffer2Request
          ? specialOffer2BillingUnit(effectiveModel)
        : aistarslabRequest
        ? aistarslabBillingUnit
        : aigcccRequest
          ? 'flat'
          : sparkHubRequest || blobdrawRequest || comfyH3Request
            ? ((blobdrawRequest || comfyH3Request) ? 'flat' : 'duration_resolution')
          : chengmengBillingUnit
            ?? xyqBillingUnit
            ?? (xingyuemengRequest || officialRequest || funshionRequest
              ? 'duration_resolution'
              : (jimengRequest || cozeRequest ? 'second' : undefined)),
      ...(specialOfferRequest ? { special_offer: true, channel: 'special' } : {}),
      ...(happyWanRequest
        ? {
            happywan_offer: true,
            channel: 'happywan',
            has_reference_video: requestHasReferenceVideo(body),
            reference_video_multiplier: requestHasReferenceVideo(body) ? 2 : 1,
          }
        : {}),
      ...(specialOffer2Request ? { special_offer_2: true, channel: 'special2', markup_percent: getSpecialOfferPolicy().special2_markup_percent } : {}),
      ...(aistarslabRequest
        ? {
            has_reference_video: bodyHasReferenceVideo(body),
            reference_video_multiplier: bodyHasReferenceVideo(body)
              ? AISTARSLAB_REFERENCE_VIDEO_MULTIPLIER
              : 1,
          }
        : {}),
      ...(seedance25UserRefDiscount
        ? {
            has_reference_video: true,
            reference_video_multiplier: SEEDANCE_25_USER_REF_VIDEO_MULTIPLIER,
          }
        : {}),
      ...(jimengVipRefBump
        ? {
            has_reference_video: true,
            reference_video_multiplier: JIMENG_SEEDANCE_2_0_REF_VIDEO_MULTIPLIER,
            credit_cost_per_second_with_ref_video: JIMENG_SEEDANCE_2_0_WITH_REF_VIDEO_CREDIT_COST,
          }
        : {}),
    },
    ...(aistarslabRequest ? { flatCost: resolveAistarslabUserCreditCost(body) } : {}),
    ...(aigcccRequest ? { flatCost: resolveAigcccUserCreditCost(effectiveModel) } : {}),
    ...(sparkHubRequest && !specialOfferRequest && !happyWanRequest
      ? {
          flatCost: resolveSparkHubUserCreditCost(
            effectiveModel,
            body.duration != null ? Number(body.duration) : undefined,
            body.resolution != null ? String(body.resolution) : undefined,
          ),
        }
      : {}),
    ...(specialOfferRequest
      ? (() => {
          const authSo = getAuthUser(c)
          const res = body.resolution != null ? String(body.resolution) : undefined
          const dur = body.duration != null ? Number(body.duration) : undefined
          return {
            flatCost: isApiInviteUser(authSo.id)
              ? resolveApiInviteCreditCost(effectiveModel, res, dur)
              : resolveSpecialOfferUserCreditCost(effectiveModel, res, dur),
          }
        })()
      : {}),
    ...(happyWanRequest
      ? (() => {
          const authHw = getAuthUser(c)
          const res = body.resolution != null ? String(body.resolution) : undefined
          const dur = body.duration != null ? Number(body.duration) : undefined
          const hasRef = requestHasReferenceVideo(body)
          if (isApiInviteUser(authHw.id)) {
            return {
              flatCost: resolveApiInviteHappyWanCreditCost(res, dur, hasRef),
            }
          }
          const memHw = getActiveChannel10Membership(authHw.id)
          const promoKind = resolveHappyWanPromoKind(
            memHw?.tier,
            String(authHw.role || '') === 'admin',
          )
          return {
            flatCost: resolveHappyWanUserCreditCost(res, dur, hasRef, promoKind),
          }
        })()
      : {}),
    ...(blobdrawRequest && !specialOffer2Request
      ? {
          flatCost: resolveBlobdrawUserCreditCost(
            effectiveModel,
            body.resolution != null ? String(body.resolution) : undefined,
          ),
        }
      : {}),
    ...(specialOffer2Request
      ? {
          flatCost: resolveSpecialOffer2UserCreditCost(
            effectiveModel,
            body.duration != null ? Number(body.duration) : undefined,
            getSpecialOfferPolicy().special2_markup_percent,
          ),
        }
      : {}),
    ...(comfyH3Request
      ? { flatCost: getActionCost(resolveComfyH3CreditAction()) || resolveComfyH3UserCreditCost() }
      : {}),
    ...(chengmengRequest
      ? {
          flatCost: resolveChengmengUserCreditCost(
            effectiveModel,
            body.duration != null ? Number(body.duration) : undefined,
          ),
        }
      : {}),
    ...(jimengFlatCost != null ? { flatCost: jimengFlatCost } : {}),
    ...(seedance25FlatCost != null ? { flatCost: seedance25FlatCost } : {}),
    ...(xingyuemengRequest
      ? {
          flatCost: resolveXingyuemengUserCreditCost(
            effectiveModel,
            body.duration != null ? Number(body.duration) : undefined,
            body.resolution != null ? String(body.resolution) : undefined,
          ),
        }
      : {}),
    ...(funshionRequest
      ? {
          flatCost: resolveFunshionUserCreditCost(
            effectiveModel,
            body.duration != null ? Number(body.duration) : undefined,
            body.resolution != null ? String(body.resolution) : undefined,
            getActionCost(billing.action, 1) || resolveFunshionCreditCostDefault(effectiveModel),
            getFunshionResolutionCreditRates(),
          ),
        }
      : {}),
    ...(officialRequest
      ? {
          flatCost: resolveOfficialChannel2UserCreditCost(
            effectiveModel,
            body.duration != null ? Number(body.duration) : undefined,
            body.resolution != null ? String(body.resolution) : undefined,
          ),
        }
      : {}),
  }

  const chargeAction = specialOfferRequest
    ? CREDIT_ACTIONS.VIDEO_GENERATE_SPECIAL
    : happyWanRequest
      ? CREDIT_ACTIONS.VIDEO_GENERATE_HAPPYWAN
    : specialOffer2Request
      ? CREDIT_ACTIONS.VIDEO_GENERATE_SPECIAL2
    : aistarslabRequest
    ? resolveAistarslabCreditAction(body.aistarslab_channel || body.channel, effectiveModel)
    : aigcccRequest
      ? resolveAigcccCreditAction(effectiveModel)
    : sparkHubRequest
      ? resolveSparkHubCreditAction(effectiveModel)
    : blobdrawRequest
      ? resolveBlobdrawCreditAction(effectiveModel)
    : comfyH3Request
      ? resolveComfyH3CreditAction(effectiveModel)
    : billing.action

  // 指定用户通道折扣（通道 1–12）
  {
    const authForDiscount = getAuthUser(c)
    const discountChannel = resolveDiscountChannelFromVideoFlags({
      chengmeng: chengmengRequest,
      official: officialRequest,
      aistarslab: aistarslabRequest,
      jimeng: jimengRequest,
      xyq: xyqRequest,
      aigccc: aigcccRequest,
      coze: cozeRequest,
      funshion: funshionRequest,
      xingyuemeng: xingyuemengRequest,
      specialOffer: specialOfferRequest,
      specialOffer2: specialOffer2Request,
      sparkHub: sparkHubRequest && !specialOfferRequest,
      blobdraw: blobdrawRequest,
      comfyH3: comfyH3Request,
      provider: videoConfig?.provider,
    })
    if (discountChannel) {
      let listCost = chargeContext.flatCost
      if (listCost == null || !Number.isFinite(Number(listCost))) {
        listCost = getActionCost(chargeAction, chargeContext.quantity ?? billing.quantity)
      }
      listCost = Math.max(0, Math.floor(Number(listCost) || 0))
      const applied = applyUserChannelDiscount(listCost, authForDiscount.id, discountChannel)
      if (applied.discounted) {
        chargeContext.flatCost = applied.cost
        chargeContext.metadata = {
          ...(chargeContext.metadata || {}),
          user_channel_discount_multiplier: applied.multiplier,
          user_channel_discount_channel: discountChannel,
          credit_cost_before_user_discount: listCost,
        }
      }
    }
  }

  const dedupProvider = jimengRequest
    ? 'jimeng_web'
    : xyqRequest
      ? 'xyq_web'
      : cozeRequest
        ? 'coze_web'
        : funshionRequest
          ? 'funshion_web'
          : xingyuemengRequest
            ? 'xingyuemeng_web'
            : isDoubaoTrainingVideoRequest(body)
              ? 'doubao_training'
              : (videoConfig?.provider || null)

  // 扣费前限流：普通账号 15 秒 1 条。管理员不限间隔（权威校验仍在 generateVideo）。
  {
    const authUserForDedup = getAuthUser(c)
    const intervalMs = videoSubmitIntervalMs(authUserForDedup.role === 'admin')
    const recent = findRecentUserVideoSubmit(authUserForDedup.id, intervalMs)
    if (recent) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((Date.parse(recent.createdAt) + intervalMs - Date.now()) / 1000) || Math.ceil(intervalMs / 1000),
      )
      logTaskWarn('VideoAPI', 'submit-rate-limited', {
        userId: authUserForDedup.id,
        existingId: recent.id,
        retryAfterSec,
        provider: dedupProvider,
        model: effectiveModel,
      })
      return badRequest(c, `提交过于频繁，请 ${retryAfterSec} 秒后再试（最近任务 #${recent.id}）`)
    }
  }

  if ((specialOfferRequest || specialOffer2Request || happyWanRequest) && !(Number(chargeContext.flatCost) > 0)) {
    return badRequest(c, '该模型暂不可用')
  }

  let specialHoldSeconds = 0
  let specialSlotUserId = 0
  const releaseSpecialSlot = () => {
    if (!specialSlotUserId) return
    releaseSpecialOfferSlot(specialSlotUserId)
    specialSlotUserId = 0
  }
  if (specialOfferRequest && String(getAuthUser(c).role || '') !== 'admin') {
    const slot = reserveSpecialOfferSlot(getAuthUser(c).id)
    if (!slot.ok) return badRequest(c, slot.message)
    specialSlotUserId = getAuthUser(c).id
    specialHoldSeconds = slot.holdSeconds
  }

  const billed = tryChargeUser(c, chargeAction, chargeContext)
  if (billed.error) {
    releaseSpecialSlot()
    return billed.error
  }

  try {
    let configId: number | undefined = body.config_id != null ? Number(body.config_id) : undefined
    const keepRequestChannel = sparkHubRequest
      || blobdrawRequest
      || comfyH3Request
      || jimengRequest
      || xyqRequest
      || funshionRequest
      || xingyuemengRequest
      || cozeRequest
      || aistarslabRequest
      || aigcccRequest
    if (
      !keepRequestChannel
      && !isOfficialVideoRequest(body)
      && body.storyboard_id
      && !isChengmengProvider(videoConfig?.provider)
    ) {
      const [sb] = db.select().from(schema.storyboards).where(eq(schema.storyboards.id, Number(body.storyboard_id))).all()
      if (sb) {
        const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, sb.episodeId)).all()
        if (ep?.videoConfigId != null) configId = ep.videoConfigId
      }
    }
    if (isChengmengProvider(videoConfig?.provider)) {
      const activeRow = findChengmengVideoConfigRow()
      if (activeRow?.isActive) configId = activeRow.id
    }

    logTaskStart('VideoAPI', 'generate', {
      storyboardId: body.storyboard_id,
      dramaId: body.drama_id,
      referenceMode: body.reference_mode,
      duration: body.duration,
    })
    logTaskPayload('VideoAPI', 'request body', body)
    const authUser = getAuthUser(c)
    let jimengSessionId: string | undefined
    if (isJimengVideoRequest(body)) {
      const preferred = authUser.role === 'admin'
        ? String(body.jimeng_session_id || body.jimengSessionId || '').trim() || undefined
        : undefined
      const resolved = await resolveJimengSessionForUserDrama({
        userId: authUser.id,
        dramaId: body.drama_id != null ? Number(body.drama_id) : null,
        preferredSessionId: preferred,
      })
      jimengSessionId = resolved.session.id
      logTaskPayload('VideoAPI', 'jimeng session bind', {
        userId: authUser.id,
        dramaId: body.drama_id,
        sessionId: resolved.session.id,
        source: resolved.source,
        bindingKey: resolved.bindingKey,
        previousSessionId: resolved.previousSessionId || null,
      })
    }
    let xyqSessionId: string | undefined
    if (isXyqVideoRequest(body)) {
      const preferred = authUser.role === 'admin'
        ? String(body.xyq_session_id || body.xyqSessionId || '').trim() || undefined
        : undefined
      const autoPick = authUser.role === 'admin'
        && (body.xyq_auto_session === true || body.xyq_auto_session === 1 || body.xyq_auto_session === '1')
      const resolved = await resolveXyqSessionForGeneration({
        model: body.model != null ? String(body.model) : null,
        duration: body.duration != null ? Number(body.duration) : null,
        preferredSessionId: preferred,
        autoPick,
      })
      xyqSessionId = resolved.session.id
      logTaskPayload('VideoAPI', 'xyq session pick', {
        userId: authUser.id,
        sessionId: resolved.session.id,
        label: resolved.session.label,
        source: resolved.source,
        estimatedNeed: resolved.estimatedNeed,
        balance: resolved.balance,
        giftCredit: resolved.giftCredit,
        freeCredit: resolved.freeCredit,
        model: body.model,
        duration: body.duration,
      })
    }
    let cozeSessionId: string | undefined
    if (isCozeVideoRequest(body)) {
      const preferred = authUser.role === 'admin'
        ? String(body.coze_session_id || body.cozeSessionId || '').trim() || undefined
        : undefined
      const session = getCozeWebSession(preferred)
      if (!session) {
        return badRequest(c, 'S通道7 Session 未配置')
      }
      cozeSessionId = session.id
      logTaskPayload('VideoAPI', 'coze session pick', {
        userId: authUser.id,
        sessionId: session.id,
        label: session.label,
      })
    }
    let funshionSessionId: string | undefined
    if (isFunshionVideoRequest(body)) {
      const preferred = authUser.role === 'admin'
        ? String(body.funshion_session_id || body.funshionSessionId || '').trim() || undefined
        : undefined
      const session = getFunshionWebSession(preferred)
      if (!session) {
        return badRequest(c, 'S通道8 Session 未配置')
      }
      funshionSessionId = session.id
      logTaskPayload('VideoAPI', 'funshion session pick', {
        userId: authUser.id,
        sessionId: session.id,
        label: session.label,
      })
    }
    let xingyuemengSessionId: string | undefined
    if (isXingyuemengVideoRequest(body)) {
      const preferred = authUser.role === 'admin'
        ? String(body.xingyuemeng_session_id || body.xingyuemengSessionId || '').trim() || undefined
        : undefined
      const session = getXingyuemengWebSession(preferred)
      if (!session) {
        return badRequest(c, 'S通道9 Session 未配置')
      }
      xingyuemengSessionId = session.id
      logTaskPayload('VideoAPI', 'xingyuemeng session pick', {
        userId: authUser.id,
        sessionId: session.id,
        label: session.label,
      })
    }
    const doubaoTrainingSessionId = isDoubaoTrainingVideoRequest(body)
      ? String(body.doubao_training_session_id || body.doubaoTrainingSessionId || '').trim() || undefined
      : undefined
    const studioSubmitGrace = !!(body.studio_submit_grace || body.studioSubmitGrace)
    const submitGraceSeconds = (jimengRequest || sparkHubRequest || blobdrawRequest || comfyH3Request) && studioSubmitGrace
      ? Math.min(60, Math.max(1, Number(body.submit_grace_sec ?? body.submitGraceSec ?? 15) || 15))
      : 0
    const reuseGenerationRaw = body.reuse_generation_id ?? body.reuseGenerationId
    const reuseGenerationId = Number(reuseGenerationRaw)
    const id = await generateVideo({
      storyboardId: body.storyboard_id,
      dramaId: body.drama_id,
      prompt: body.prompt,
      model: body.model,
      referenceMode: body.reference_mode,
      imageUrl: body.image_url,
      firstFrameUrl: body.first_frame_url,
      lastFrameUrl: body.last_frame_url,
      referenceImageUrls: body.reference_image_urls,
      contentRefs: body.content_refs,
      duration: body.duration,
      aspectRatio: body.aspect_ratio,
      resolution: body.resolution,
      configId,
      provider: isJimengVideoRequest(body)
        ? 'jimeng_web'
        : isXyqVideoRequest(body)
          ? 'xyq_web'
          : isCozeVideoRequest(body)
            ? 'coze_web'
          : isFunshionVideoRequest(body)
            ? 'funshion_web'
          : isXingyuemengVideoRequest(body)
            ? 'xingyuemeng_web'
          : isDoubaoTrainingVideoRequest(body)
            ? 'doubao_training'
          : isComfyH3VideoRequest(body)
            ? 'comfy_h3'
            : undefined,
      aistarslabChannel: isAistarslabVideoRequest(body)
        ? String(body.aistarslab_channel || body.channel || '').trim() || undefined
        : undefined,
      jimengSessionId,
      xyqSessionId,
      cozeSessionId,
      funshionSessionId,
      xingyuemengSessionId,
      doubaoTrainingSessionId,
      creditTransactionId: billed.charge.transactionId,
      userId: getAuthUser(c).id,
      submitGraceSeconds,
      serverHoldSeconds: specialHoldSeconds,
      style: specialOffer2Request ? SPECIAL_OFFER_2_STYLE : undefined,
      reuseGenerationId: Number.isFinite(reuseGenerationId) && reuseGenerationId > 0
        ? reuseGenerationId
        : undefined,
      isAdmin: authUser.role === 'admin',
    })

    const [record] = db.select().from(schema.videoGenerations)
      .where(eq(schema.videoGenerations.id, id)).all()
    logTaskSuccess('VideoAPI', 'generate', { generationId: id, provider: record?.provider })
    logActivity(getAuthUser(c), {
      action: fromInfiniteCanvas ? 'video.generate.canvas' : 'video.generate',
      summary: fromInfiniteCanvas ? '无限画布视频生成' : '生成镜头视频',
      resourceType: fromInfiniteCanvas ? 'infinite_canvas' : 'storyboard',
      resourceId: body.storyboard_id ? Number(body.storyboard_id) : undefined,
      dramaId: body.drama_id ? Number(body.drama_id) : undefined,
      creditCost: billed.charge.cost,
      metadata: {
        generation_id: id,
        credit_tx_id: billed.charge.transactionId,
        billed_seconds: billing.billedSeconds,
        billing_action: billing.action,
        provider: videoConfig?.provider || null,
        model: effectiveModel,
        ...(fromInfiniteCanvas ? { client_source: CLIENT_SOURCE_INFINITE_CANVAS } : {}),
      },
    })
    releaseSpecialSlot()
    return created(c, record
      ? {
          ...toSnakeCase(sanitizeVideoGenerationMediaFields(record)),
          credits_balance: billed.charge.balance,
          credit_cost: billed.charge.cost,
          client_source: fromInfiniteCanvas ? CLIENT_SOURCE_INFINITE_CANVAS : undefined,
        }
      : {
          credits_balance: billed.charge.balance,
          credit_cost: billed.charge.cost,
          client_source: fromInfiniteCanvas ? CLIENT_SOURCE_INFINITE_CANVAS : undefined,
        })
  } catch (err: any) {
    releaseSpecialSlot()
    tryRefundCharge(billed.charge.transactionId, {
      summary: '视频生成失败退款',
      dramaId: body.drama_id ? Number(body.drama_id) : undefined,
      resourceType: 'storyboard',
      resourceId: body.storyboard_id ? Number(body.storyboard_id) : undefined,
      metadata: { reason: err.message },
    })
    logTaskError('VideoAPI', 'generate', { error: err.message })
    if (err instanceof DuplicateVideoSubmitError
      || err instanceof VideoSubmitRateLimitError
      || /相同内容|提交过于频繁/.test(String(err?.message || ''))) {
      return badRequest(c, err.message)
    }
    return badRequest(c, sanitizeUserFacingProviderError(err.message))
  }
})

// GET /videos/chengmeng-options — 橙盟视频页：从上游 /api/models 拉取模型与定价
app.get('/chengmeng-options', async (c) => {
  const row = findChengmengVideoConfigRow()
  const configId = row?.id ?? null
  let configError: string | null = null
  let remoteModels = await getChengmengVideoModelOptions(row, { refresh: true })

  if (row && row.apiKey && !isPlaceholderApiKey(row.apiKey)) {
    try {
      if (!remoteModels.length) {
        remoteModels = await getChengmengVideoModelOptions(row, { refresh: true })
      }
    } catch (err: any) {
      configError = err.message
      remoteModels = await getChengmengVideoModelOptions(null)
    }
  }

  syncChengmengModelCreditPricing(remoteModels)
  const models = listChengmengModelOptionsForApi(
    pickChengmengChannel1UiModels(remoteModels),
    configId,
  )
  const defaultModel = models.find(item => item.default_option)?.id
    || models[0]?.id
    || null

  return success(c, applyUserDiscountToVideoOptionsPayload({
    available: !!row && row.isActive,
    config_id: configId,
    config_name: row?.name ?? null,
    config_inactive: !!(row && !row.isActive),
    api_key_configured: !!(row && !isPlaceholderApiKey(row.apiKey)),
    config_error: configError,
    doc_url: CHENGMENT_DOC_URL,
    default_model: defaultModel,
    models,
  }, getAuthUser(c).id, '1'))
})

// GET /videos/doubao-training-options — 通道5 培训页：模型与 Session 可用性
app.get('/doubao-training-options', async (c) => {
  const sessions = await listDoubaoTrainingSessionSummaries()
  const activeId = getActiveDoubaoTrainingSessionId()
  const hasValidSession = sessions.some(item => item.valid)
  const hasQuota = sessions.some(item => item.valid && (item.quota?.remaining_today ?? 0) > 0)
  const models = listDoubaoTrainingModelOptions().map(item => ({
    ...item,
    billing_unit: 'flat',
    credit_cost: getActionCost(item.credit_action, 1),
    credit_cost_flat: getActionCost(item.credit_action, 1),
  }))

  return success(c, {
    ...getDoubaoTrainingOptionsPayload(),
    available: sessions.length > 0 && hasValidSession && hasQuota,
    session_configured: sessions.length > 0,
    session_valid: hasValidSession,
    active_id: activeId,
    sessions,
    models,
  })
})

// GET /videos/jimeng-options — 即梦视频页：模型与服务可用性
app.get('/jimeng-options', async (c) => {
  const user = getAuthUser(c)
  const sessions = await listJimengSessionSummaries()
  const activeId = getActiveJimengSessionId()
  const hasValidSession = sessions.some(item => item.valid)
  const models = listJimengVideoModelOptions().map(item => {
    const unit720 = getActionCost(item.credit_action, 1)
    return {
      ...item,
      billing_unit: 'second',
      credit_cost: unit720,
      credit_cost_per_second: unit720,
      credit_costs_by_resolution: isJimengSeedance25FlashModel(item.id)
        ? {
            '480p': resolveJimengSeedance25FlashCreditsPerSecond('480p', unit720),
            '720p': resolveJimengSeedance25FlashCreditsPerSecond('720p', unit720),
          }
        : isJimengSeedance25Model(item.id)
        ? {
            '480p': resolveJimengSeedance25CreditsPerSecond('480p', unit720),
            '720p': resolveJimengSeedance25CreditsPerSecond('720p', unit720),
            '1080p': resolveJimengSeedance25CreditsPerSecond('1080p', unit720),
          }
        : item.credit_costs_by_resolution,
    }
  })

  return success(c, applyUserDiscountToVideoOptionsPayload({
    available: sessions.length > 0 && hasValidSession,
    session_configured: sessions.length > 0,
    session_valid: hasValidSession,
    // Session 明细仅管理员可见（普通用户走自动绑定，不下发账号列表）
    active_id: user.role === 'admin' ? activeId : null,
    sessions: user.role === 'admin' ? sessions : [],
    session_count: sessions.length,
    doc_url: 'https://jimeng.jianying.com',
    site_url: 'https://jimeng.jianying.com',
    models,
    credit_cost_default: getActionCost(CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST, 1),
    credit_cost_per_second_default: getActionCost(CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST, 1),
    reference_video_multiplier: SEEDANCE_25_USER_REF_VIDEO_MULTIPLIER,
    vip_reference_video_multiplier: JIMENG_SEEDANCE_2_0_REF_VIDEO_MULTIPLIER,
    vip_credit_cost_per_second_with_ref_video: JIMENG_SEEDANCE_2_0_WITH_REF_VIDEO_CREDIT_COST,
    ref_limits: JIMENG_REF_LIMITS,
    ref_limits_hint: formatJimengRefLimitsHint(),
    ref_limits_by_model: Object.fromEntries(
      models.map(item => [item.id, item.ref_limits || jimengRefLimitsForModel(item.id)]),
    ),
    aspect_ratios: [...JIMENG_ASPECT_RATIOS],
    default_aspect_ratio: JIMENG_DEFAULT_ASPECT_RATIO,
    seedance_25_resolutions: ['480p', '720p', '1080p'],
    default_seedance_25_resolution: '720p',
  }, user.id, '4'))
})

// GET /videos/xyq-options — 小云雀视频页：模型与 Access Key 可用性
app.get('/xyq-options', async (c) => {
  const user = getAuthUser(c)
  const sessions = await listXyqSessionSummaries()
  const activeId = getActiveXyqSessionId()
  const hasValidSession = sessions.some(item => item.valid)
  const models = listXyqVideoModelOptions().map(item => {
    const unit = getActionCost(item.credit_action, 1)
    const perSecond = item.billing_unit === 'second'
    return {
      ...item,
      credit_cost: unit,
      credit_cost_flat: perSecond ? null : unit,
      credit_cost_per_second: perSecond ? unit : null,
    }
  })

  return success(c, applyUserDiscountToVideoOptionsPayload({
    available: sessions.length > 0 && hasValidSession,
    session_configured: sessions.length > 0,
    session_valid: hasValidSession,
    active_id: user.role === 'admin' ? activeId : null,
    sessions: user.role === 'admin' ? sessions : [],
    session_count: sessions.length,
    doc_url: 'https://xyq.jianying.com',
    site_url: 'https://xyq.jianying.com',
    models,
    credit_cost_default: getActionCost(CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_SEEDANCE_2_0_FAST, 1),
    credit_cost_per_second_default: getActionCost(CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_SEEDANCE_2_5, 1),
    reference_video_multiplier: SEEDANCE_25_USER_REF_VIDEO_MULTIPLIER,
    ref_limits: XYQ_REF_LIMITS,
    ref_limits_hint: `${XYQ_REF_LIMITS.images}图 ${XYQ_REF_LIMITS.audios}音 ${XYQ_REF_LIMITS.videos}视频（S 2.5 最多 50 图，合计 ≤50）`,
    aspect_ratios: [...XYQ_ASPECT_RATIOS],
    default_aspect_ratio: XYQ_DEFAULT_ASPECT_RATIO,
  }, user.id, '5'))
})

// GET /videos/coze-options — 扣子网页通道：模型与 Session 可用性
app.get('/coze-options', async (c) => {
  const user = getAuthUser(c)
  const sessions = await listCozeSessionSummaries()
  const activeId = getActiveCozeSessionId()
  const hasValidSession = sessions.some(item => item.valid)
  const models = listCozeVideoModelOptions().map(item => {
    const unit = getActionCost(item.credit_action, 1)
    return {
      ...item,
      credit_cost: unit,
      credit_cost_flat: null,
      credit_cost_per_second: unit,
    }
  })

  return success(c, applyUserDiscountToVideoOptionsPayload({
    available: sessions.length > 0 && hasValidSession,
    session_configured: sessions.length > 0,
    session_valid: hasValidSession,
    active_id: user.role === 'admin' ? activeId : null,
    sessions: user.role === 'admin' ? sessions : [],
    session_count: sessions.length,
    doc_url: 'https://www.coze.cn',
    site_url: 'https://www.coze.cn',
    models,
    credit_cost_default: getActionCost(CREDIT_ACTIONS.VIDEO_GENERATE_COZE_SEEDANCE_2_0_FAST, 1),
    credit_cost_per_second_default: getActionCost(CREDIT_ACTIONS.VIDEO_GENERATE_COZE_SEEDANCE_2_0_FAST, 1),
    ref_limits: COZE_REF_LIMITS,
    ref_limits_hint: `${COZE_REF_LIMITS.images}图 ${COZE_REF_LIMITS.audios}音 ${COZE_REF_LIMITS.videos}视频`,
    aspect_ratios: [...COZE_ASPECT_RATIOS],
    default_aspect_ratio: COZE_DEFAULT_ASPECT_RATIO,
  }, user.id, '7'))
})

// GET /videos/funshion-options — S通道8 橙星梦工厂：模型与 Token Session
app.get('/funshion-options', async (c) => {
  const user = getAuthUser(c)
  if (!canAccessFunshionChannel(user)) {
    return badRequest(c, 'S通道8 暂未开放')
  }
  const sessions = await listFunshionSessionSummaries()
  const activeId = getActiveFunshionSessionId()
  const hasValidSession = sessions.some(item => item.valid)
  const models = listFunshionVideoModelOptions().map(item => {
    const defaultCost = item.credit_costs?.[item.default_resolution || '480p']?.[item.duration_default]
      ?? resolveFunshionUserCreditCost(
        item.id,
        item.duration_default,
        item.default_resolution,
        item.credit_cost_per_second,
        getFunshionResolutionCreditRates(),
      )
    return {
      ...item,
      credit_cost: defaultCost,
      credit_cost_flat: null,
    }
  })

  return success(c, applyUserDiscountToVideoOptionsPayload({
    available: sessions.length > 0 && hasValidSession,
    session_configured: sessions.length > 0,
    session_valid: hasValidSession,
    // Session 明细仅管理员可见（白名单用户走自动绑定）
    active_id: user.role === 'admin' ? activeId : null,
    sessions: user.role === 'admin' ? sessions : [],
    session_count: sessions.length,
    doc_url: FUNSHION_SITE_URL,
    site_url: FUNSHION_SITE_URL,
    models,
    credit_cost_default: getActionCost(CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST, 1),
    credit_cost_per_second_default: getActionCost(CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST, 1),
    ref_limits: FUNSHION_REF_LIMITS,
    ref_limits_hint: `${FUNSHION_REF_LIMITS.images}图 ${FUNSHION_REF_LIMITS.audios}音 ${FUNSHION_REF_LIMITS.videos}视频`,
    aspect_ratios: [...FUNSHION_ASPECT_RATIOS],
    default_aspect_ratio: FUNSHION_DEFAULT_ASPECT_RATIO,
    // Fast 默认仅 480p；满血模型在 models[].resolutions 内给出完整列表
    resolutions: funshionResolutionsForModel(FUNSHION_DEFAULT_VIDEO_MODEL),
    default_resolution: FUNSHION_DEFAULT_CLARITY,
    resolutions_by_model: Object.fromEntries(
      models.map(item => [item.id, item.resolutions || funshionResolutionsForModel(item.id)]),
    ),
  }, user.id, '8'))
})

// GET /videos/xingyuemeng-options — S通道9 星月梦：模型与 Token Session
app.get('/xingyuemeng-options', async (c) => {
  const user = getAuthUser(c)
  const sessions = await listXingyuemengSessionSummaries()
  const activeId = getActiveXingyuemengSessionId()
  const hasValidSession = sessions.some(item => item.valid)
  const models = listXingyuemengVideoModelOptions().map(item => {
    const creditCosts = buildXingyuemengCreditCostMatrix(item.id)
    const defaultCost = resolveXingyuemengUserCreditCost(
      item.id,
      item.duration_default,
      item.default_resolution,
    )
    return {
      ...item,
      billing_unit: 'duration_resolution',
      credit_cost: defaultCost,
      credit_cost_flat: null,
      credit_cost_per_second: null,
      credit_costs: creditCosts,
    }
  })

  return success(c, applyUserDiscountToVideoOptionsPayload({
    available: sessions.length > 0 && hasValidSession,
    session_configured: sessions.length > 0,
    session_valid: hasValidSession,
    active_id: user.role === 'admin' ? activeId : null,
    sessions: user.role === 'admin' ? sessions : [],
    session_count: sessions.length,
    doc_url: XINGYUEMENG_SITE_URL,
    site_url: XINGYUEMENG_SITE_URL,
    models,
    default_model: XINGYUEMENG_DEFAULT_VIDEO_MODEL,
    credit_cost_default: resolveXingyuemengUserCreditCost(
      XINGYUEMENG_DEFAULT_VIDEO_MODEL,
      undefined,
      XINGYUEMENG_DEFAULT_RESOLUTION,
    ),
    credit_cost_per_second_default: null,
    ref_limits: XINGYUEMENG_REF_LIMITS,
    ref_limits_hint: `${XINGYUEMENG_REF_LIMITS.images}图 ${XINGYUEMENG_REF_LIMITS.audios}音 ${XINGYUEMENG_REF_LIMITS.videos}视频`,
    aspect_ratios: [...XINGYUEMENG_ASPECT_RATIOS],
    default_aspect_ratio: XINGYUEMENG_DEFAULT_ASPECT_RATIO,
    resolutions: [...XINGYUEMENG_RESOLUTIONS],
    default_resolution: XINGYUEMENG_DEFAULT_RESOLUTION,
  }, user.id, '9'))
})

// GET /videos/aigccc-options — S通道6 档位与积分
app.get('/aigccc-options', (c) => {
  const user = getAuthUser(c)
  return success(c, applyUserDiscountToVideoOptionsPayload(getAigcccVideoOptionsPayload(), user.id, '6'))
})

// GET /videos/channel-10-options — 通道10 档位与积分（旧路径 spark-hub-options 仍兼容）
function respondChannel10Options(c: any) {
  const user = getAuthUser(c)
  const payload = applyUserDiscountToVideoOptionsPayload(getSparkHubVideoOptionsPayload(), user.id, '10')
  return success(c, {
    ...payload,
    channel10_membership: formatChannel10MembershipPublic(user.id),
  })
}
app.get('/channel-10-options', respondChannel10Options)
app.get('/spark-hub-options', respondChannel10Options)

// GET /videos/special-offer-options — 特价通道（复用通道10，统一 0.19 元/秒）
app.get('/special-offer-options', (c) => {
  const user = getAuthUser(c)
  if (!userCanSeeSpecialOffer(user.id)) {
    return forbidden(c, '活动通道不可用')
  }
  const payload = applyUserDiscountToVideoOptionsPayload(
    getSpecialOfferVideoOptionsPayload({ userId: user.id }),
    user.id,
    '13',
  )
  return success(c, payload)
})

// GET /videos/happywan-options — HappyWan 限时特价（刊例上游×2；超级会员限时专属价）
app.get('/happywan-options', (c) => {
  const user = getAuthUser(c)
  return success(c, getHappyWanVideoOptionsPayload({
    userId: user.id,
    isAdmin: String(user.role || '') === 'admin',
  }))
})

// GET /videos/special-offer-2-options — 特价通道2（通道11 上游，成本加价，不限条数）
app.get('/special-offer-2-options', (c) => {
  return forbidden(c, '该通道已下线')
})

// GET/PUT /videos/admin/special-offer-policy — 限量与加价，仅管理员
app.get('/admin/special-offer-policy', (c) => {
  const user = getAuthUser(c)
  if (String(user?.role || '').toLowerCase() !== 'admin') return forbidden(c, '需要管理员权限')
  return success(c, {
    policy: getSpecialOfferPolicy(),
    models: SPECIAL_OFFER_MODEL_CHOICES,
    resolutions: [...SPECIAL_OFFER_RESOLUTION_CHOICES],
    special2_models: SPECIAL_OFFER_2_MODEL_CHOICES,
    invite_path: SPECIAL_OFFER_INVITE_PATH,
    api_invite_path: API_INVITE_PATH,
    linglu: lingluKeyPublicView(),
  })
})

app.put('/admin/special-offer-policy', async (c) => {
  const user = getAuthUser(c)
  if (String(user?.role || '').toLowerCase() !== 'admin') return forbidden(c, '需要管理员权限')
  let body: any = {}
  try {
    body = await c.req.json()
  } catch {
    body = {}
  }
  const policy = saveSpecialOfferPolicy(body?.policy ?? body)
  const apiKey = String(body?.api_key || body?.policy?.api_key || '').trim()
  let linglu = lingluKeyPublicView()
  if (apiKey) {
    try {
      linglu = saveLingluApiKey(apiKey, body?.base_url)
    } catch (err: any) {
      return badRequest(c, err?.message || 'API Key 保存失败')
    }
  }
  return success(c, { policy, linglu })
})

// GET /videos/channel-11-options — 通道11 档位与积分（仅 lingjing 团队；旧路径 blobdraw-options 仍兼容）
function respondChannel11Options(c: any) {
  const user = getAuthUser(c)
  if (!userCanUseBlobdrawChannel(user.id)) {
    return forbidden(c, '通道11 仅对 lingjing 团队开放')
  }
  return success(c, applyUserDiscountToVideoOptionsPayload(getBlobdrawVideoOptionsPayload(), user.id, '11'))
}
app.get('/channel-11-options', respondChannel11Options)
app.get('/blobdraw-options', respondChannel11Options)

function respondChannel12Options(c: any) {
  const user = getAuthUser(c)
  if (!userCanUseComfyH3Channel(user.id)) {
    return forbidden(c, '通道12 仅对 lingjing 团队开放')
  }
  return success(c, applyUserDiscountToVideoOptionsPayload(getComfyH3VideoOptionsPayload(), user.id, '12'))
}
app.get('/channel-12-options', respondChannel12Options)
app.get('/comfy-h3-options', respondChannel12Options)

function respondChannel12Worker(c: any) {
  const user = getAuthUser(c)
  if (String(user?.role || '').toLowerCase() !== 'admin') {
    return forbidden(c, '需要管理员权限')
  }
  return success(c, getComfyH3QueueStats())
}
app.get('/channel-12-worker', respondChannel12Worker)
app.get('/comfy-h3-worker', respondChannel12Worker)

// GET /videos/studio-options — 生成视频(新)：当前上游通道（全员可读）
app.get('/studio-options', (c) => {
  return success(c, getStudioUnifiedOptionsPayload())
})

// PUT /videos/studio-upstream — 管理员切换生成视频(新)上游通道
app.put('/studio-upstream', async (c) => {
  const user = getAuthUser(c)
  if (String(user?.role || '').toLowerCase() !== 'admin') {
    return forbidden(c, '需要管理员权限')
  }
  let body: any = {}
  try {
    body = await c.req.json()
  } catch {
    body = {}
  }
  try {
    const channel = setStudioUnifiedUpstreamChannelId(body?.channel_id ?? body?.channel ?? body?.upstream_channel)
    if (user) {
      logActivity(user, {
        action: 'video.studio_upstream.set',
        summary: `生成视频(新)上游切换为${channel.label}`,
        resourceType: 'app_meta',
        metadata: { channel_id: channel.id, provider: channel.provider },
      })
    }
    return success(c, getStudioUnifiedOptionsPayload())
  } catch (err: any) {
    return badRequest(c, err?.message || '切换失败')
  }
})

// GET /videos/aistarslab-options — AIStartLab 视频页：线路与模型（每次拉取上游最新）
app.get('/aistarslab-options', async (c) => {
  const row = findAistarslabVideoConfigRow()
  const configId = row?.id ?? null
  let remoteConfig = normalizeAistarslabVideoConfig(null)
  let configError: string | null = null

  if (row && !isPlaceholderApiKey(row.apiKey)) {
    try {
      const loaded = await syncAistarslabChannelsFromProvider(row, { refresh: true })
      remoteConfig = applyAistarslabChannelVisibility(loaded)
    } catch (err: any) {
      configError = err.message
    }
  }

  const defaults = resolveDefaultAistarslabSelection(remoteConfig)
  const models = listAistarslabModelOptionsForApi(remoteConfig, configId)
  const channels = remoteConfig.channels.map(channel => ({
    channel: channel.channel,
    title: channel.title,
    description: channel.description,
    seconds_min: channel.secondsMin,
    seconds_max: channel.secondsMax,
    aspect_ratios: channel.aspectRatios,
    supported_mode_types: channel.supportedModeTypes,
    max_images: channel.maxImages,
    max_videos: channel.maxVideos,
    max_audios: channel.maxAudios,
    default_option: channel.defaultOption,
    models: channel.models.map(model => ({
      id: model.model,
      label: model.label,
      model: model.model,
      resolutions: model.resolutions,
      credits_per_second: model.creditsPerSecond,
      fixed_total_credits: model.fixedTotalCredits,
      default_option: model.defaultOption,
    })),
  }))

  return success(c, applyUserDiscountToVideoOptionsPayload({
    available: !!row && row.isActive && !isPlaceholderApiKey(row.apiKey),
    config_id: configId,
    config_name: row?.name ?? null,
    config_inactive: !!(row && !row.isActive),
    api_key_configured: !!(row && !isPlaceholderApiKey(row.apiKey)),
    config_error: configError,
    doc_url: AISTARSLAB_DOC_URL,
    default_channel: defaults.channel,
    default_model: defaults.model,
    reference_video_multiplier: remoteConfig.referenceVideoCreditsMultiplier,
    user_price_multiplier: 1.5,
    credit_cost_default: models.find(item => item.default_option)?.credit_cost
      ?? getActionCost(CREDIT_ACTIONS.VIDEO_GENERATE_AISTARSLAB, 1),
    channels,
    models,
  }, getAuthUser(c).id, '3'))
})

// GET /videos/grok-options — Grok 视频页：配置与模型定价
app.get('/grok-options', (c) => {
  const row = findGeeknowGrokVideoConfigRow()
  const configId = row?.id ?? null
  const models = listGrokVideoModelOptions(configId).map(item => {
    const creditAction = resolveGrokVideoCreditAction(item.id)
    return {
      ...item,
      credit_action: creditAction,
      billing_unit: 'flat',
      credit_cost: getActionCost(creditAction, 1),
    }
  })

  return success(c, {
    available: !!row && !isPlaceholderApiKey(row.apiKey),
    config_id: configId,
    config_name: row?.name ?? null,
    config_inactive: !!(row && !row.isActive),
    config_service_type: row?.serviceType ?? null,
    api_key_configured: !!(row && !isPlaceholderApiKey(row.apiKey)),
    doc_url: GROK_VIDEO_DOC_URL,
    models,
  })
})

// GET /videos/official-options — 官方 Seedance 页面：配置与模型定价
app.get('/official-options', (c) => {
  const row = findOfficialVolcengineConfigRow()

  const buildResolutionChoices = (modelId: string) => {
    // 全员开放普通(480p)/超分(720p)，与通道9 一致
    const choices = [...OFFICIAL_CHANNEL2_RESOLUTION_CHOICES]
    const creditAction = resolveOfficialChannel2CreditAction(modelId)
    const bounds = seedanceDurationBounds(modelId)
    const sampleSec = bounds.defaultSec
    return choices.map((item) => ({
      id: item.id,
      label: item.label,
      credit_action: creditAction,
      credit_cost_sample: resolveOfficialChannel2UserCreditCost(modelId, sampleSec, item.id),
      credit_cost_per_second: null,
    }))
  }

  const buildModel = (item: {
    id: string
    label: string
    description: string
    credit_action: string
    ref_limits?: { images: number; audios: number; videos: number; max_total?: number }
  }) => {
    const resolutionChoices = buildResolutionChoices(item.id)
    const bounds = seedanceDurationBounds(item.id)
    const creditCosts = buildOfficialChannel2CreditCostMatrix(item.id)
    const sampleCost = resolveOfficialChannel2UserCreditCost(
      item.id,
      bounds.defaultSec,
      OFFICIAL_CHANNEL2_LOCKED_RESOLUTION,
    )
    return {
      ...item,
      config_id: findOfficialVolcengineConfigForModel(item.id)?.id ?? null,
      billing_unit: 'duration_resolution',
      billing_seconds_min: bounds.min,
      billing_seconds_max: bounds.max,
      duration_default: bounds.defaultSec,
      credit_cost_per_second: null,
      credit_cost: sampleCost,
      credit_costs: creditCosts,
      resolutions: resolutionChoices.map(choice => choice.id),
      resolution_choices: resolutionChoices,
      default_resolution: OFFICIAL_CHANNEL2_LOCKED_RESOLUTION,
      locked_resolution: resolutionChoices.length <= 1,
      ref_limits: item.ref_limits || { images: 9, audios: 3, videos: 3, max_total: 15 },
    }
  }

  const models = [
    buildModel({
      id: OFFICIAL_CHANNEL2_V25_MODEL,
      label: 'Seedance 2.5',
      description: '通道2 · Seedance 2.5 · 4–30 秒 · 与通道9 同价（时长×分辨率）',
      credit_action: CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_5,
      ref_limits: {
        images: OFFICIAL_SEEDANCE_2_5_REF_LIMITS.images,
        audios: OFFICIAL_SEEDANCE_2_5_REF_LIMITS.audios,
        videos: OFFICIAL_SEEDANCE_2_5_REF_LIMITS.videos,
        max_total: OFFICIAL_SEEDANCE_2_5_REF_LIMITS.maxTotal,
      },
    }),
    buildModel({
      id: OFFICIAL_CHANNEL2_DEFAULT_MODEL,
      label: 'Seedance 2.0 Fast',
      description: '通道2 Fast · 普通/超分 · 与通道9 同价',
      credit_action: CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST,
    }),
    buildModel({
      id: OFFICIAL_CHANNEL2_STANDARD_MODEL,
      label: 'Seedance 2.0',
      description: '通道2 · Seedance 2.0 · 普通/超分 · 对齐通道9 Pro 价',
      credit_action: CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0,
    }),
  ]

  const defaultModel = models.find(m => m.id === OFFICIAL_CHANNEL2_V25_MODEL) || models[0]
  const resolutionChoices = defaultModel.resolution_choices

  return success(c, applyUserDiscountToVideoOptionsPayload({
    available: !!row && !isPlaceholderApiKey(row.apiKey),
    config_id: row?.id ?? null,
    config_name: row?.name ?? null,
    config_inactive: !!(row && !row.isActive),
    api_key_configured: !!(row && !isPlaceholderApiKey(row.apiKey)),
    doc_url: SEEDANCE_DOC_URL,
    ark_base_url: SEEDANCE_ARK_BASE_URL,
    default_model: OFFICIAL_CHANNEL2_V25_MODEL,
    default_resolution: OFFICIAL_CHANNEL2_LOCKED_RESOLUTION,
    locked_model: null,
    locked_resolution: null,
    allow_hd_resolution: true,
    allow_standard_model: true,
    resolution_choices: resolutionChoices,
    models,
  }, getAuthUser(c).id, '2'))
})

// GET /videos/showcase — 平台最新成片（只读，供新用户空页展示）
app.get('/showcase', async (c) => {
  getAuthUser(c)
  const limit = c.req.query('limit') ? Number(c.req.query('limit')) : undefined
  const offset = c.req.query('offset') ? Number(c.req.query('offset')) : undefined
  return success(c, listVideoShowcase({
    limit: Number.isFinite(limit) ? limit : undefined,
    offset: Number.isFinite(offset) ? offset : undefined,
  }))
})

// GET /videos/ledger — 全量视频生成流水（含已删除分镜的孤儿记录）
app.get('/ledger', async (c) => {
  const user = getAuthUser(c)
  const activeTeamId = resolveActiveTeamId(c, user)
  const dramaId = c.req.query('drama_id') ? Number(c.req.query('drama_id')) : undefined
  const episodeId = c.req.query('episode_id') ? Number(c.req.query('episode_id')) : undefined
  const status = c.req.query('status') || undefined
  const keyword = c.req.query('keyword') || undefined
  const limitRaw = c.req.query('limit')
  const offsetRaw = c.req.query('offset')
  const limit = limitRaw != null && String(limitRaw) !== '' ? Number(limitRaw) : undefined
  const offset = offsetRaw != null && String(offsetRaw) !== '' ? Number(offsetRaw) : undefined
  const mineOnlyRaw = c.req.query('mine_only')
  const userIdParam = c.req.query('user_id') ? Number(c.req.query('user_id')) : undefined
  let filterUserId: number | undefined
  if (userIdParam && Number.isFinite(userIdParam) && userIdParam > 0) {
    if (userIdParam === user.id) {
      filterUserId = userIdParam
    } else if (user.role === 'admin') {
      filterUserId = userIdParam
    } else {
      const [targetUser] = db.select({ id: schema.users.id, role: schema.users.role })
        .from(schema.users)
        .where(eq(schema.users.id, userIdParam))
        .all()
      if (String(targetUser?.role || '') === 'admin') {
        return forbidden(c, '无权查看管理员成片')
      }
      const teamId = activeTeamId
      if (!teamId) return forbidden(c, '需要选择团队后才能查看其他成员')
      const memberIds = getTeamMemberUserIds(teamId)
      if (!memberIds.includes(user.id)) {
        return forbidden(c, '无权查看团队成员视频')
      }
      if (!memberIds.includes(userIdParam)) {
        return forbidden(c, '该用户不在当前团队')
      }
      filterUserId = userIdParam
    }
  }

  const mineOnly = filterUserId
    ? false
    : mineOnlyRaw == null || mineOnlyRaw === ''
      ? true
      : !['0', 'false', 'no'].includes(String(mineOnlyRaw).toLowerCase())
  const provider = c.req.query('provider') || undefined
  const providersRaw = c.req.query('providers') || undefined
  const providers = providersRaw
    ? String(providersRaw).split(',').map(item => item.trim()).filter(Boolean)
    : undefined
  const modelsRaw = c.req.query('models') || undefined
  const models = modelsRaw
    ? String(modelsRaw).split(',').map(item => item.trim()).filter(Boolean)
    : undefined
  const styleRaw = String(c.req.query('style') || '').trim()
  const styleNotRaw = String(c.req.query('style_not') || '').trim()
  const style = styleRaw === SPECIAL_OFFER_2_STYLE ? styleRaw : undefined
  const styleNot = styleNotRaw === SPECIAL_OFFER_2_STYLE ? styleNotRaw : undefined

  const result = listVideoLedger({
    user,
    activeTeamId,
    dramaId: Number.isFinite(dramaId) ? dramaId : undefined,
    episodeId: Number.isFinite(episodeId) ? episodeId : undefined,
    status,
    keyword,
    limit,
    offset,
    mineOnly,
    userId: filterUserId,
    provider,
    providers,
    models,
    style,
    styleNot,
  })
  return success(c, result)
})

// GET /videos — List by storyboard_id or drama_id（须有剧本访问权）
app.get('/', async (c) => {
  const user = getAuthUser(c)
  const storyboardId = c.req.query('storyboard_id')
  const dramaId = c.req.query('drama_id')

  if (!storyboardId && !dramaId) {
    if (user.role !== 'admin') return badRequest(c, '请指定 drama_id 或 storyboard_id')
  }

  let scopedDramaId: number | null = null
  if (dramaId) {
    const id = Number(dramaId)
    if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid drama_id')
    const { error } = assertDramaAccess(c, id, user)
    if (error) return error
    scopedDramaId = id
  }

  if (storyboardId) {
    const sbId = Number(storyboardId)
    if (!Number.isFinite(sbId) || sbId <= 0) return badRequest(c, 'invalid storyboard_id')
    const [sb] = db.select().from(schema.storyboards).where(eq(schema.storyboards.id, sbId)).all()
    if (!sb) return badRequest(c, '分镜不存在')
    const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, sb.episodeId)).all()
    if (!ep) return badRequest(c, '集不存在')
    const { error } = assertDramaAccess(c, ep.dramaId, user)
    if (error) return error
    scopedDramaId = scopedDramaId ?? ep.dramaId
  }

  let rows = db.select().from(schema.videoGenerations).all()

  if (storyboardId) rows = rows.filter(r => r.storyboardId === Number(storyboardId))
  if (dramaId) rows = rows.filter(r => r.dramaId === Number(dramaId))
  rows = rows.filter(r => !r.deletedAt)
  // 无项目范围时，婚礼微电影 / 企业微短剧 / 一键复刻不进生成视频列表。
  // 打开具体项目时仍返回企业微短剧成片，方便在项目里看。
  rows = rows.filter((r) => {
    const style = String(r.style || '')
    const image = String(r.imageUrl || '')
    if (style.includes('viral_remake') || image.includes('viral-remake')) return false
    if (style.includes('wedding_film') || image.includes('wedding-film')) return false
    if ((style.includes('enterprise_promo') || image.includes('enterprise-promo')) && !storyboardId && !dramaId) return false
    return true
  })
  if (user.role !== 'admin') {
    rows = rows.filter(r => userCanAccessGeneration(r, user))
  }
  rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))

  return success(c, rows.map(row => toSnakeCase({
    ...row,
    status: clientFacingVideoStatus(row),
  })))
})

// POST /videos/:id/refresh — 用任务绑定的 Key 向服务商查询并补下载
app.post('/:id/refresh', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')
  try {
    const row = await refreshVideoFromProvider(id)
    return success(c, row ? toSnakeCase({
      ...sanitizeVideoGenerationMediaFields(row),
      status: clientFacingVideoStatus(row),
    }) : null)
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

// POST /videos/:id/bind-episode — 改绑 / 纠正分集
app.post('/:id/bind-episode', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')
  const user = getAuthUser(c)
  let body: any = {}
  try {
    body = await c.req.json()
  } catch {
    body = {}
  }

  try {
    const [existing] = db.select().from(schema.videoGenerations)
      .where(eq(schema.videoGenerations.id, id)).all()
    if (!existing || existing.deletedAt) return badRequest(c, '视频不存在')
    const isAdmin = String(user?.role || '').toLowerCase() === 'admin'
    if (!isAdmin && user?.id && existing.userId && Number(existing.userId) !== Number(user.id)) {
      return forbidden(c, '只能修改自己的视频分集')
    }

    let previousEpisodeId: number | null = null
    let previousEpisodeNumber: number | null = null
    if (existing.storyboardId) {
      const [sb] = db.select().from(schema.storyboards)
        .where(eq(schema.storyboards.id, existing.storyboardId)).all()
      if (sb?.episodeId) {
        previousEpisodeId = Number(sb.episodeId)
        const [ep] = db.select().from(schema.episodes)
          .where(eq(schema.episodes.id, previousEpisodeId)).all()
        previousEpisodeNumber = ep?.episodeNumber ?? null
      }
    }

    const result = rebindVideoGenerationEpisode(id, {
      episodeId: body.episode_id != null ? Number(body.episode_id) : null,
      episodeNumber: body.episode_number != null ? Number(body.episode_number) : null,
      dramaId: body.drama_id != null ? Number(body.drama_id) : null,
    })

    if (user) {
      logActivity(user, {
        action: 'video.bind_episode',
        summary: `视频 #${id} 改绑为第${result.episode_number}集`,
        resourceType: 'video_generation',
        resourceId: id,
        dramaId: result.drama_id,
        episodeId: result.episode_id,
        metadata: {
          episode_id: result.episode_id,
          episode_number: result.episode_number,
          storyboard_id: result.storyboard_id,
          previous_episode_id: previousEpisodeId,
          previous_episode_number: previousEpisodeNumber,
        },
      })
    }

    return success(c, {
      item: toSnakeCase({
        ...(result.video ? sanitizeVideoGenerationMediaFields(result.video) : {}),
        errorMsg: sanitizeUserFacingProviderError(result.video?.errorMsg),
      }),
      episode_id: result.episode_id,
      episode_number: result.episode_number,
      drama_id: result.drama_id,
      storyboard_id: result.storyboard_id,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '改绑分集失败')
  }
})

// POST /videos/:id/cancel — 取消排队中的上游任务并退款（方舟仅 queued 可取消）
app.post('/:id/cancel', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')
  const user = getAuthUser(c)
  try {
    const result = await cancelVideoTask(id, {
      userId: user?.id,
      isAdmin: String(user?.role || '').toLowerCase() === 'admin',
    })
    const [row] = db.select().from(schema.videoGenerations)
      .where(eq(schema.videoGenerations.id, id)).all()
    if (user) {
      logActivity(user, {
        action: 'video.cancel',
        summary: `取消视频任务 #${id}`,
        resourceType: 'video_generation',
        resourceId: id,
      })
    }
    return success(c, {
      ...result,
      item: row ? toSnakeCase({
        ...sanitizeVideoGenerationMediaFields(row),
        errorMsg: sanitizeUserFacingProviderError(row.errorMsg),
      }) : null,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '取消失败')
  }
})

// GET /videos/:id
app.get('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')
  const user = getAuthUser(c)
  const [row] = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.id, id)).all()
  if (!row || row.deletedAt) return success(c, null)
  if (!userCanAccessGeneration(row, user)) return forbidden(c, '无权访问该视频')
  const style = String(row.style || '').trim()
  const isRemake = style === 'viral_remake'
  const isWedding = style === 'wedding_film'
  const safeRow = ((isRemake || isWedding) && user.role !== 'admin')
    ? {
        ...row,
        // 复刻 / 婚礼成片对用户隐藏内部提示词与参考载荷
        prompt: isWedding ? '婚礼微电影' : '视频复刻',
        referencePayload: null,
        model: isWedding ? '婚礼微电影' : '视频复刻',
        provider: null,
      }
    : row
  return success(c, toSnakeCase({
    ...sanitizeVideoGenerationMediaFields(safeRow),
    status: clientFacingVideoStatus(row),
    errorMsg: sanitizeUserFacingProviderError(row.errorMsg),
  }))
})

// DELETE /videos/:id — 仅管理员软删除；删除后列表/详情/流水均不可见
app.delete('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')
  const user = getAuthUser(c)
  if (user.role !== 'admin') return forbidden(c, '仅管理员可删除视频')
  const [row] = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.id, id)).all()
  if (!row || row.deletedAt) return success(c)
  const ts = now()
  db.update(schema.videoGenerations).set({
    deletedAt: ts,
    updatedAt: ts,
  }).where(eq(schema.videoGenerations.id, id)).run()
  return success(c)
})

export default app
