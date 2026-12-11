import { Hono } from 'hono'
import { and, desc, eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { success, created, badRequest, notFound, forbidden, now } from '../utils/response.js'
import { generateImage } from '../services/image-generation.js'
import { logTaskError, logTaskPayload, logTaskStart, logTaskSuccess } from '../utils/task-logger.js'
import { denyUnlessAdmin, getAuthUser } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import {
  tryChargeUser,
  tryChargeImageUser,
  tryRefundCharge,
  tryPreflightBatchImageCharge,
  CREDIT_ACTIONS,
} from '../utils/credit-charge.js'
import { getActionCost } from '../services/credits.js'
import { resolveBillingImageModel } from '../utils/image-billing.js'
import { getActiveConfig, getConfigById } from '../services/ai.js'
import { resolveImageGenerationConfig } from '../utils/image-config-routing.js'
import { enforceCharacterFourViewPrompt } from '../services/agent-im-assets.js'
import { parseStudioImageResolution, STUDIO_IMAGE_RESOLUTIONS } from '../constants/apimart.js'
import {
  APIMART_IMAGE_1K_CREDIT_COST,
  APIMART_IMAGE_2K_CREDIT_COST,
  DREAM50_PRO_IMAGE_1K_CREDIT_COST,
  DREAM50_PRO_IMAGE_2K_CREDIT_COST,
  DREAM50_PRO_IMAGE_4K_CREDIT_COST,
  LINGLU_IMAGE25_CREDIT_COST,
  LINGLU_IMAGE25_CREDIT_COST_2K,
  LINGLU_IMAGE25_CREDIT_COST_4K,
  SEEDREAM_55_IMAGE_CREDIT_COST,
} from '../constants/credit-actions.js'
import {
  isLingluStudioImageModel,
  lingluImageSizeFor,
  parseLingluImageResolution,
  LINGLU_IMAGE_DEFAULT_RESOLUTION,
  LINGLU_IMAGE_RESOLUTIONS,
  LINGLU_IMAGE_STUDIO_MODEL_25,
  LINGLU_IMAGE_STUDIO_LABEL_25,
} from '../constants/linglu-image.js'
import { getLingluImageConfig } from '../services/linglu-keys.js'
import {
  JIMENG_IMAGE_ASPECT_OPTIONS,
  JIMENG_IMAGE_DEFAULT_ASPECT,
  JIMENG_IMAGE_QUANTITIES,
  JIMENG_IMAGE_DEFAULT_QUANTITY,
  JIMENG_STUDIO_IMAGE_MODEL_LABEL,
  JIMENG_STUDIO_IMAGE_MODEL_SEEDREAM_55,
  JIMENG_STUDIO_IMAGE_MODEL_SEEDREAM_55_LABEL,
  JIMENG_SEEDREAM55_RESOLUTIONS,
  JIMENG_SEEDREAM55_DEFAULT_RESOLUTION,
  encodeJimengImageQuality,
  isJimengDream50ProModel,
  isJimengSeedream55Model,
  isJimengStudioImageModel,
  parseJimengImageAspectRatio,
  parseJimengImageQuantity,
  parseJimengSeedream55Resolution,
  resolveJimengImageSize,
} from '../constants/jimeng-web-image.js'
import { listJimengWebSessions } from '../services/jimeng-web-session.js'
import { resolveActiveTeamId, assertDramaAccess } from '../services/team-access.js'
import { getTeamMemberUserIds } from '../services/team-audit.js'
import { attachGeneratedImageToEntity } from '../services/image-entity-attach.js'
import { listImageLedger, invalidateImageOwnerMapsCache, userCanAccessImageRecord, userCanMutateImageRecord } from '../services/image-ledger.js'
import { listImageShowcase } from '../services/platform-showcase.js'
import { toSnakeCase } from '../utils/transform.js'
import { resolveDisplayMediaUrl } from '../utils/media-display-url.js'
import { getImageSizeForAspectRatio } from '../utils/image-size.js'
import { getMaxImageReferenceCount } from '../utils/image-reference-limits.js'
import { supportsImageReference, imageReferenceSupportHint } from '../utils/image-reference-support.js'
import { sanitizeUserFacingProviderError } from '../utils/provider-error-sanitize.js'
import { canViewAllImageStudio } from '../utils/image-studio-access.js'
import { isInfiniteCanvasClient, CLIENT_SOURCE_INFINITE_CANVAS } from '../utils/client-source.js'
import {
  COMFY_QWEN_1K_MAX_SIDE,
  COMFY_QWEN_ASPECT_RATIOS,
  COMFY_QWEN_CREDIT_ACTIONS,
  COMFY_QWEN_DEFAULT_ASPECT_RATIO,
  COMFY_QWEN_DEFAULT_RESOLUTION,
  COMFY_QWEN_IMAGE_MODEL,
  COMFY_QWEN_IMAGE_MODEL_LABEL,
  COMFY_QWEN_MAX_REFERENCE_IMAGES,
  COMFY_QWEN_MAX_SIDE,
  COMFY_QWEN_MIN_SIDE,
  COMFY_QWEN_RESOLUTIONS,
  canUseComfyQwen,
  comfyQwenSizeFor,
  isComfyQwenImageModel,
  normalizeComfyQwenAspectRatio,
  parseComfyQwenSize,
  type ComfyQwenResolution,
} from '../constants/comfy-qwen.js'
import {
  COMFY_MINIMAX_1K_MAX_SIDE,
  COMFY_MINIMAX_ASPECT_RATIOS,
  COMFY_MINIMAX_CREDIT_ACTIONS,
  COMFY_MINIMAX_DEFAULT_ASPECT_RATIO,
  COMFY_MINIMAX_DEFAULT_RESOLUTION,
  COMFY_MINIMAX_IMAGE_MODEL,
  COMFY_MINIMAX_IMAGE_MODEL_LABEL,
  COMFY_MINIMAX_MAX_REFERENCE_IMAGES,
  COMFY_MINIMAX_MAX_SIDE,
  COMFY_MINIMAX_MIN_SIDE,
  COMFY_MINIMAX_RESOLUTIONS,
  canUseComfyMinimax,
  comfyMinimaxSizeFor,
  isComfyMinimaxImageModel,
  normalizeComfyMinimaxAspectRatio,
  parseComfyMinimaxSize,
  type ComfyMinimaxResolution,
} from '../constants/comfy-minimax.js'
import type { Context } from 'hono'

const app = new Hono()

function resolveImageConfigId(body: Record<string, unknown>): number | undefined {
  let configId = body.config_id != null ? Number(body.config_id) : undefined
  if (body.storyboard_id) {
    const [sb] = db.select().from(schema.storyboards).where(eq(schema.storyboards.id, Number(body.storyboard_id))).all()
    if (sb) {
      const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, sb.episodeId)).all()
      if (ep?.imageConfigId != null) configId = ep.imageConfigId
    }
  }
  return configId
}

function resolveImageConfig(body: Record<string, unknown>, model?: string) {
  const configId = resolveImageConfigId(body)
  return resolveImageGenerationConfig({
    configId,
    model: model || String(body.model || '').trim() || undefined,
  })
}

function formatImageRecord(row: typeof schema.imageGenerations.$inferSelect | null | undefined) {
  if (!row) return null
  const rawImage = row.localPath || row.imageUrl
  // 不向前端工作台返回 style（内含 jimeng_session），避免截图/抓包泄露账号绑定
  const { style: _style, ...rest } = row
  return toSnakeCase({
    ...rest,
    errorMsg: sanitizeUserFacingProviderError(row.errorMsg),
    display_image_url: resolveDisplayMediaUrl(rawImage),
  })
}

function parseOptionalInt(raw: unknown): number | undefined | null {
  if (raw == null || String(raw).trim() === '') return undefined
  const n = Number(raw)
  return Number.isInteger(n) ? n : null
}

function comfyQwenCreditCost(resolution: ComfyQwenResolution): number {
  return resolution === '2k'
    ? (getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_2K) || APIMART_IMAGE_2K_CREDIT_COST)
    : (getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K) || APIMART_IMAGE_1K_CREDIT_COST)
}

/** 通道14 · 局域网 Qwen-Image：独立分支，不走上游路由；按 Image 2 同档价扣费 */
async function generateComfyQwenImage(c: Context, body: Record<string, any>) {
  const user = getAuthUser(c)
  if (!canUseComfyQwen(user)) return forbidden(c, '该图片模型暂未开放')

  const aspectRaw = String(body.aspect_ratio || '').trim()
  const aspect = aspectRaw ? normalizeComfyQwenAspectRatio(aspectRaw) : COMFY_QWEN_DEFAULT_ASPECT_RATIO
  if (!aspect) return badRequest(c, `比例仅支持 ${COMFY_QWEN_ASPECT_RATIOS.join(' / ')}`)

  const width = parseOptionalInt(body.width)
  const height = parseOptionalInt(body.height)
  if (width === null || height === null) return badRequest(c, 'width / height 须为整数')
  let explicit = width && height ? { width, height } : null
  if (!explicit && (width || height)) return badRequest(c, 'width 与 height 须同时提供')
  if (!explicit && body.size) {
    explicit = parseComfyQwenSize(String(body.size))
    if (!explicit) return badRequest(c, 'size 格式应为 宽x高')
  }
  if (explicit && [explicit.width, explicit.height].some(v => v < COMFY_QWEN_MIN_SIDE || v > COMFY_QWEN_MAX_SIDE)) {
    return badRequest(c, `宽高须在 ${COMFY_QWEN_MIN_SIDE}–${COMFY_QWEN_MAX_SIDE} 之间`)
  }

  const resolutionRaw = String(body.resolution || '').trim()
  const requestedResolution = resolutionRaw ? parseStudioImageResolution(resolutionRaw) : COMFY_QWEN_DEFAULT_RESOLUTION
  if (!requestedResolution) return badRequest(c, '分辨率仅支持 1k 或 2k')
  const resolution: ComfyQwenResolution = explicit
    ? (Math.max(explicit.width, explicit.height) > COMFY_QWEN_1K_MAX_SIDE ? '2k' : '1k')
    : requestedResolution
  const tierDims = comfyQwenSizeFor(aspect, resolution)
  // 2K 以显式宽高下发，worker 走「显式尺寸优先」即可
  const sendDims = explicit || (resolution === '2k' ? tierDims : null)
  const dims = sendDims || tierDims

  const seed = parseOptionalInt(body.seed)
  if (seed === null || (seed != null && seed < 0)) return badRequest(c, 'seed 须为非负整数')

  const referenceImages = Array.isArray(body.reference_images)
    ? body.reference_images.map(String).filter(Boolean)
    : []
  if (referenceImages.length > COMFY_QWEN_MAX_REFERENCE_IMAGES) {
    return badRequest(c, `参考图最多 ${COMFY_QWEN_MAX_REFERENCE_IMAGES} 张`)
  }

  const isStudio = !body.storyboard_id
  const fromInfiniteCanvas = isInfiniteCanvasClient(body)
  let dramaId: number | undefined = body.drama_id ? Number(body.drama_id) : undefined
  if (body.storyboard_id && !dramaId) {
    const [sb] = db.select().from(schema.storyboards).where(eq(schema.storyboards.id, Number(body.storyboard_id))).all()
    if (sb) {
      const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, sb.episodeId)).all()
      if (ep) dramaId = ep.dramaId
    }
  }
  const imageType = fromInfiniteCanvas
    ? CLIENT_SOURCE_INFINITE_CANVAS
    : (body.image_type || (isStudio ? 'studio' : undefined))
  const resourceType = fromInfiniteCanvas ? 'infinite_canvas' : (isStudio ? 'image_studio' : 'storyboard')
  const resourceId = body.storyboard_id ? Number(body.storyboard_id) : undefined
  const summary = `${fromInfiniteCanvas ? '无限画布图片生成' : (isStudio ? '工作台图片生成' : '生成镜头图')} · ${COMFY_QWEN_IMAGE_MODEL_LABEL} ${resolution.toUpperCase()}`

  const billed = tryChargeUser(c, COMFY_QWEN_CREDIT_ACTIONS[resolution], {
    flatCost: comfyQwenCreditCost(resolution),
    summary,
    dramaId,
    resourceType,
    resourceId,
    metadata: { image_model: COMFY_QWEN_IMAGE_MODEL, image_provider: 'comfy_qwen', image_resolution: resolution },
  })
  if (billed.error) return billed.error
  const txId = Number(billed.charge.transactionId)
  const linkedTxId = Number.isFinite(txId) && txId > 0 ? txId : undefined

  let id: number
  try {
    id = await generateImage({
      storyboardId: body.storyboard_id,
      dramaId,
      sceneId: body.scene_id,
      characterId: body.character_id,
      prompt: String(body.prompt),
      model: COMFY_QWEN_IMAGE_MODEL,
      size: `${dims.width}x${dims.height}`,
      resolution,
      referenceImages: referenceImages.length ? referenceImages : undefined,
      frameType: body.frame_type,
      imageType,
      comfyQwen: true,
      negativePrompt: body.negative_prompt ? String(body.negative_prompt) : undefined,
      seed: seed ?? undefined,
      width: sendDims?.width,
      height: sendDims?.height,
      creditTransactionId: linkedTxId,
    })
  } catch (err: any) {
    // 任务未入队，失败退款由此处负责；入队后由任务自身失败/超时退款
    if (linkedTxId) {
      tryRefundCharge(linkedTxId, { summary: '图片生成失败退款', dramaId, resourceType, resourceId, metadata: { reason: err.message } })
    }
    logTaskError('ImageAPI', 'generate-comfy-qwen', { error: err.message })
    return badRequest(c, sanitizeUserFacingProviderError(err.message))
  }

  const [record] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
  const formatted = formatImageRecord(record)
  logActivity(user, {
    action: fromInfiniteCanvas ? 'image.generate.canvas' : 'image.generate',
    summary,
    resourceType,
    resourceId,
    dramaId,
    creditCost: billed.charge.cost,
    metadata: { generation_id: id, image_type: imageType, aspect_ratio: aspect, resolution, credit_tx_ids: linkedTxId ? [linkedTxId] : [], studio: isStudio },
  })
  invalidateImageOwnerMapsCache()
  return created(c, {
    ...formatted,
    items: [formatted],
    quantity: 1,
    credits_balance: billed.charge.balance,
    credit_cost: billed.charge.cost,
    client_source: fromInfiniteCanvas ? CLIENT_SOURCE_INFINITE_CANVAS : undefined,
  })
}

function comfyMinimaxCreditCost(resolution: ComfyMinimaxResolution): number {
  return resolution === '2k'
    ? (getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_2K) || APIMART_IMAGE_2K_CREDIT_COST)
    : (getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K) || APIMART_IMAGE_1K_CREDIT_COST)
}

/** 通道15 · MiniMax H3-Image：仅管理员；按 Image 2 同档价扣费 */
async function generateComfyMinimaxImage(c: Context, body: Record<string, any>) {
  const user = getAuthUser(c)
  if (!canUseComfyMinimax(user)) return forbidden(c, '该图片模型暂未开放')

  const aspectRaw = String(body.aspect_ratio || '').trim()
  const aspect = aspectRaw ? normalizeComfyMinimaxAspectRatio(aspectRaw) : COMFY_MINIMAX_DEFAULT_ASPECT_RATIO
  if (!aspect) return badRequest(c, `比例仅支持 ${COMFY_MINIMAX_ASPECT_RATIOS.join(' / ')}`)

  const width = parseOptionalInt(body.width)
  const height = parseOptionalInt(body.height)
  if (width === null || height === null) return badRequest(c, 'width / height 须为整数')
  let explicit = width && height ? { width, height } : null
  if (!explicit && (width || height)) return badRequest(c, 'width 与 height 须同时提供')
  if (!explicit && body.size) {
    explicit = parseComfyMinimaxSize(String(body.size))
    if (!explicit) return badRequest(c, 'size 格式应为 宽x高')
  }
  if (explicit && [explicit.width, explicit.height].some(v => v < COMFY_MINIMAX_MIN_SIDE || v > COMFY_MINIMAX_MAX_SIDE)) {
    return badRequest(c, `宽高须在 ${COMFY_MINIMAX_MIN_SIDE}–${COMFY_MINIMAX_MAX_SIDE} 之间`)
  }

  const resolutionRaw = String(body.resolution || '').trim()
  const requestedResolution = resolutionRaw ? parseStudioImageResolution(resolutionRaw) : COMFY_MINIMAX_DEFAULT_RESOLUTION
  if (!requestedResolution) return badRequest(c, '分辨率仅支持 1k 或 2k')
  const resolution: ComfyMinimaxResolution = explicit
    ? (Math.max(explicit.width, explicit.height) > COMFY_MINIMAX_1K_MAX_SIDE ? '2k' : '1k')
    : requestedResolution
  const tierDims = comfyMinimaxSizeFor(aspect, resolution)
  const sendDims = explicit || (resolution === '2k' ? tierDims : null)
  const dims = sendDims || tierDims

  const seed = parseOptionalInt(body.seed)
  if (seed === null || (seed != null && seed < 0)) return badRequest(c, 'seed 须为非负整数')

  const referenceImages = Array.isArray(body.reference_images)
    ? body.reference_images.map(String).filter(Boolean)
    : []
  if (referenceImages.length > COMFY_MINIMAX_MAX_REFERENCE_IMAGES) {
    return badRequest(c, `参考图最多 ${COMFY_MINIMAX_MAX_REFERENCE_IMAGES} 张`)
  }

  const isStudio = !body.storyboard_id
  const fromInfiniteCanvas = isInfiniteCanvasClient(body)
  let dramaId: number | undefined = body.drama_id ? Number(body.drama_id) : undefined
  if (body.storyboard_id && !dramaId) {
    const [sb] = db.select().from(schema.storyboards).where(eq(schema.storyboards.id, Number(body.storyboard_id))).all()
    if (sb) {
      const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, sb.episodeId)).all()
      if (ep) dramaId = ep.dramaId
    }
  }
  const imageType = fromInfiniteCanvas
    ? CLIENT_SOURCE_INFINITE_CANVAS
    : (body.image_type || (isStudio ? 'studio' : undefined))
  const resourceType = fromInfiniteCanvas ? 'infinite_canvas' : (isStudio ? 'image_studio' : 'storyboard')
  const resourceId = body.storyboard_id ? Number(body.storyboard_id) : undefined
  const summary = `${fromInfiniteCanvas ? '无限画布图片生成' : (isStudio ? '工作台图片生成' : '生成镜头图')} · ${COMFY_MINIMAX_IMAGE_MODEL_LABEL} ${resolution.toUpperCase()}`

  const billed = tryChargeUser(c, COMFY_MINIMAX_CREDIT_ACTIONS[resolution], {
    flatCost: comfyMinimaxCreditCost(resolution),
    summary,
    dramaId,
    resourceType,
    resourceId,
    metadata: { image_model: COMFY_MINIMAX_IMAGE_MODEL, image_provider: 'comfy_minimax', image_resolution: resolution },
  })
  if (billed.error) return billed.error
  const txId = Number(billed.charge.transactionId)
  const linkedTxId = Number.isFinite(txId) && txId > 0 ? txId : undefined

  let id: number
  try {
    id = await generateImage({
      storyboardId: body.storyboard_id,
      dramaId,
      sceneId: body.scene_id,
      characterId: body.character_id,
      prompt: String(body.prompt),
      model: COMFY_MINIMAX_IMAGE_MODEL,
      size: `${dims.width}x${dims.height}`,
      resolution,
      referenceImages: referenceImages.length ? referenceImages : undefined,
      frameType: body.frame_type,
      imageType,
      comfyMinimax: true,
      negativePrompt: body.negative_prompt ? String(body.negative_prompt) : undefined,
      seed: seed ?? undefined,
      width: sendDims?.width,
      height: sendDims?.height,
      creditTransactionId: linkedTxId,
    })
  } catch (err: any) {
    if (linkedTxId) {
      tryRefundCharge(linkedTxId, { summary: '图片生成失败退款', dramaId, resourceType, resourceId, metadata: { reason: err.message } })
    }
    logTaskError('ImageAPI', 'generate-comfy-minimax', { error: err.message })
    return badRequest(c, sanitizeUserFacingProviderError(err.message))
  }

  const [record] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
  const formatted = formatImageRecord(record)
  logActivity(user, {
    action: fromInfiniteCanvas ? 'image.generate.canvas' : 'image.generate',
    summary,
    resourceType,
    resourceId,
    dramaId,
    creditCost: billed.charge.cost,
    metadata: { generation_id: id, image_type: imageType, aspect_ratio: aspect, resolution, credit_tx_ids: linkedTxId ? [linkedTxId] : [], studio: isStudio },
  })
  invalidateImageOwnerMapsCache()
  return created(c, {
    ...formatted,
    items: [formatted],
    quantity: 1,
    credits_balance: billed.charge.balance,
    credit_cost: billed.charge.cost,
    client_source: fromInfiniteCanvas ? CLIENT_SOURCE_INFINITE_CANVAS : undefined,
  })
}

// POST /images — Generate image
app.post('/', async (c) => {
  const body = await c.req.json()
  if (!body.prompt) return badRequest(c, 'prompt is required')
  // 角色/定妆/换脸类：强制 16:9 白底四视图；场景资产（scene_id / 场景意图）绝不改写
  const fourView = enforceCharacterFourViewPrompt(String(body.prompt || ''), {
    sceneId: body.scene_id,
    imageType: body.image_type,
  })
  if (fourView.enforced) {
    body.prompt = fourView.prompt
    if (!body.aspect_ratio && fourView.aspect_ratio) body.aspect_ratio = fourView.aspect_ratio
  } else if (fourView.aspect_ratio && /四视图合图|一排四格/.test(String(body.prompt || ''))) {
    body.aspect_ratio = body.aspect_ratio || fourView.aspect_ratio
  }
  if (isComfyQwenImageModel(body.model)) return generateComfyQwenImage(c, body)
  if (isComfyMinimaxImageModel(body.model)) return generateComfyMinimaxImage(c, body)

  const isStudio = !body.storyboard_id
  const fromInfiniteCanvas = isInfiniteCanvasClient(body)

  let imageConfig
  try {
    imageConfig = resolveImageConfig(body)
  } catch (err: any) {
    return badRequest(c, err?.message || '图片服务配置不可用')
  }
  if (!imageConfig) return badRequest(c, 'No active image AI config')

  let model: string
  try {
    model = resolveImageModel(body, imageConfig)
  } catch (err: any) {
    return badRequest(c, err.message || '无效的图片模型')
  }
  if (isJimengDream50ProModel(model) || isJimengDream50ProModel(String(body.model || ''))) {
    return badRequest(c, 'dream5.0 pro 已下线，请使用 Image 2 或 seedream 5.5')
  }

  imageConfig = resolveImageConfig(body, model) || imageConfig

  const jimengImageModel = isJimengStudioImageModel(model) && !isJimengDream50ProModel(model)
  if (jimengImageModel && !listJimengWebSessions().length) {
    return badRequest(c, 'seedream 5.5 需先配置即梦通道4 Session，请联系管理员')
  }

  let resolution: string | undefined
  let dreamAspect = JIMENG_IMAGE_DEFAULT_ASPECT
  let dreamIntelligent = false
  let quantity = 1
  if (jimengImageModel) {
    const requested = String(body.resolution || '').trim()
    if (requested && !JIMENG_SEEDREAM55_RESOLUTIONS.includes(requested as any)
      && !['1k', '4k', '3k', '15k'].includes(requested.toLowerCase())) {
      return badRequest(c, 'seedream 5.5 分辨率仅支持 1.5k / 2k')
    }
    resolution = parseJimengSeedream55Resolution(requested || JIMENG_SEEDREAM55_DEFAULT_RESOLUTION)
    dreamAspect = parseJimengImageAspectRatio(String(body.aspect_ratio || ''))
    dreamIntelligent = dreamAspect === '智能'
    quantity = parseJimengImageQuantity(body.quantity ?? body.count)
  } else if (isLingluStudioImageModel(model)) {
    const requested = String(body.resolution || '').trim()
    const lingluResolution = parseLingluImageResolution(requested)
    if (isStudio && requested && !lingluResolution) {
      return badRequest(c, 'Image 2.6 Sunburst 分辨率仅支持 1k / 2k / 4k')
    }
    resolution = lingluResolution || (isStudio ? LINGLU_IMAGE_DEFAULT_RESOLUTION : undefined)
  } else {
    const studioResolution = isStudio ? parseStudioImageResolution(String(body.resolution || '')) : null
    if (isStudio && body.resolution != null && String(body.resolution).trim() && !studioResolution) {
      return badRequest(c, '分辨率仅支持 1k 或 2k')
    }
    resolution = studioResolution || parseStudioImageResolution(String(body.resolution || '')) || undefined
  }

  const billingResolution = resolution || (isStudio ? (jimengImageModel ? JIMENG_SEEDREAM55_DEFAULT_RESOLUTION : '1k') : undefined)
  const chargeSummary = fromInfiniteCanvas
    ? '无限画布图片生成'
    : (isStudio ? '工作台图片生成' : '生成镜头图')
  const chargeContext = {
    summary: chargeSummary,
    dramaId: body.drama_id ? Number(body.drama_id) : undefined,
    resourceType: fromInfiniteCanvas
      ? 'infinite_canvas'
      : (isStudio ? 'image_studio' : 'storyboard'),
    resourceId: body.storyboard_id ? Number(body.storyboard_id) : undefined,
  }

  if (jimengImageModel && quantity > 1) {
    const preflight = tryPreflightBatchImageCharge(
      c,
      CREDIT_ACTIONS.IMAGE_GENERATE,
      quantity,
      model,
      imageConfig?.provider,
      billingResolution,
    )
    if (preflight.error) return preflight.error
  }

  const pendingRefundTxIds: number[] = []
  try {
    let configId: number | undefined = resolveImageConfigId(body) ?? (body.config_id != null ? Number(body.config_id) : undefined)
    let dramaId: number | undefined = body.drama_id ? Number(body.drama_id) : undefined
    if (body.storyboard_id) {
      const [sb] = db.select().from(schema.storyboards).where(eq(schema.storyboards.id, Number(body.storyboard_id))).all()
      if (sb) {
        const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, sb.episodeId)).all()
        if (!dramaId && ep) dramaId = ep.dramaId
      }
    }

    let size = body.size
      ? String(body.size)
      : (body.aspect_ratio ? getImageSizeForAspectRatio(String(body.aspect_ratio)) : undefined)
    let storedResolution = resolution || (isStudio ? '1k' : undefined)
    if (jimengImageModel) {
      const sizeInfo = resolveJimengImageSize(dreamAspect, resolution, model)
      size = body.size ? String(body.size) : `${sizeInfo.width}x${sizeInfo.height}`
      storedResolution = encodeJimengImageQuality(sizeInfo.resolution as any, dreamIntelligent)
    } else if (isLingluStudioImageModel(model)) {
      // 灵鹿只接受已发布尺寸（如 1536x1024），勿发 1920x1080；按 1k/2k/4k 映射
      size = lingluImageSizeFor(
        String(body.aspect_ratio || size || '16:9'),
        storedResolution || resolution || LINGLU_IMAGE_DEFAULT_RESOLUTION,
      )
    }

    const referenceImages = Array.isArray(body.reference_images)
      ? body.reference_images.map(String).filter(Boolean)
      : undefined

    if (referenceImages?.length) {
      const refConfig = imageConfig
        ? { provider: imageConfig.provider, model: model || imageConfig.model }
        : null
      const maxRefs = getMaxImageReferenceCount(refConfig)
      if (referenceImages.length > maxRefs) {
        return badRequest(c, `参考图最多 ${maxRefs} 张`)
      }
      if (imageConfig && !supportsImageReference(imageConfig.provider, model)) {
        return badRequest(c, imageReferenceSupportHint())
      }
    }

    // 无限画布单独 image_type，避免混进图片工作台 studio 列表；生成记录仍可查
    const imageType = fromInfiniteCanvas
      ? CLIENT_SOURCE_INFINITE_CANVAS
      : (body.image_type || (isStudio ? 'studio' : undefined))

    logTaskStart('ImageAPI', 'generate', {
      storyboardId: body.storyboard_id,
      sceneId: body.scene_id,
      characterId: body.character_id,
      dramaId,
      frameType: body.frame_type,
      imageType,
      studio: isStudio,
      clientSource: fromInfiniteCanvas ? CLIENT_SOURCE_INFINITE_CANVAS : null,
      quantity,
      aspectRatio: jimengImageModel ? dreamAspect : body.aspect_ratio,
    })
    logTaskPayload('ImageAPI', 'request body', body)

    const records: ReturnType<typeof formatImageRecord>[] = []
    const linkedTxIds: number[] = []
    let lastBalance = 0
    let totalCost = 0
    const authUser = getAuthUser(c)

    for (let i = 0; i < quantity; i++) {
      const billed = tryChargeImageUser(
        c,
        CREDIT_ACTIONS.IMAGE_GENERATE,
        model,
        {
          ...chargeContext,
          dramaId,
          summary: quantity > 1
            ? `${chargeSummary}（${i + 1}/${quantity}）`
            : chargeContext.summary,
        },
        imageConfig?.provider,
        billingResolution,
      )
      if (billed.error) {
        return billed.error
      }
      const txId = Number(billed.charge.transactionId)
      if (Number.isFinite(txId) && txId > 0) pendingRefundTxIds.push(txId)
      lastBalance = billed.charge.balance
      totalCost += billed.charge.cost

      const id = await generateImage({
        storyboardId: body.storyboard_id,
        dramaId,
        sceneId: body.scene_id,
        characterId: body.character_id,
        prompt: body.prompt,
        model,
        size,
        resolution: storedResolution,
        referenceImages,
        frameType: body.frame_type,
        imageType,
        configId,
        creditTransactionId: Number.isFinite(txId) && txId > 0 ? txId : undefined,
      })
      // 任务已入队，失败由任务自身退款，勿在此处退
      if (Number.isFinite(txId) && txId > 0) {
        pendingRefundTxIds.pop()
        linkedTxIds.push(txId)
      }

      const [record] = db.select().from(schema.imageGenerations)
        .where(eq(schema.imageGenerations.id, id)).all()
      records.push(formatImageRecord(record))
      logTaskSuccess('ImageAPI', 'generate', { generationId: id, provider: record?.provider, index: i + 1, quantity })
    }

    logActivity(authUser, {
      action: fromInfiniteCanvas ? 'image.generate.canvas' : 'image.generate',
      summary: quantity > 1
        ? `${chargeSummary} ×${quantity}`
        : chargeSummary,
      resourceType: fromInfiniteCanvas
        ? 'infinite_canvas'
        : (isStudio ? 'image_studio' : 'storyboard'),
      resourceId: body.storyboard_id ? Number(body.storyboard_id) : undefined,
      dramaId,
      creditCost: totalCost,
      metadata: {
        generation_id: records[0]?.id,
        generation_ids: records.map(item => item?.id).filter(Boolean),
        frame_type: body.frame_type,
        image_type: imageType,
        credit_tx_ids: linkedTxIds,
        studio: isStudio,
        client_source: fromInfiniteCanvas ? CLIENT_SOURCE_INFINITE_CANVAS : undefined,
        quantity,
        aspect_ratio: jimengImageModel ? dreamAspect : body.aspect_ratio,
      },
    })
    invalidateImageOwnerMapsCache()
    const primary = records[0]
    return created(c, {
      ...primary,
      items: records,
      quantity: records.length,
      credits_balance: lastBalance,
      credit_cost: totalCost,
      client_source: fromInfiniteCanvas ? CLIENT_SOURCE_INFINITE_CANVAS : undefined,
    })
  } catch (err: any) {
    for (const txId of pendingRefundTxIds) {
      tryRefundCharge(txId, {
        ...chargeContext,
        summary: '图片生成失败退款',
        metadata: { reason: err.message },
      })
    }
    logTaskError('ImageAPI', 'generate', { error: err.message })
    return badRequest(c, sanitizeUserFacingProviderError(err.message))
  }
})

const STUDIO_IMAGE_MODELS = [
  'gpt-image-2',
  LINGLU_IMAGE_STUDIO_MODEL_25,
  JIMENG_STUDIO_IMAGE_MODEL_SEEDREAM_55,
] as const

function resolveStudioModels() {
  // Image 2 保持首位；灵鹿 Image 2.6 Sunburst；即梦 seedream 5.5
  return [...STUDIO_IMAGE_MODELS]
}

function studioModelLabel(id: string): string {
  if (isJimengSeedream55Model(id)) return JIMENG_STUDIO_IMAGE_MODEL_SEEDREAM_55_LABEL
  if (isJimengDream50ProModel(id)) return JIMENG_STUDIO_IMAGE_MODEL_LABEL
  // 无限画布 / 工作台对外展示名：不要直接显示 GPT-IMAGE2 / gpt-image-2
  if (id === 'gpt-image-2') return 'image2'
  if (isLingluStudioImageModel(id)) return LINGLU_IMAGE_STUDIO_LABEL_25
  return id
}

function normalizeRequestedImageModel(raw: string): string {
  const id = String(raw || '').trim()
  if (!id) return id
  // 旧 image2.5 / flare 名统一到 Image 2.6 Sunburst
  if (isLingluStudioImageModel(id)) return LINGLU_IMAGE_STUDIO_MODEL_25
  return id
}

function resolveImageModel(body: Record<string, unknown>, config: ReturnType<typeof getActiveConfig>) {
  const requested = normalizeRequestedImageModel(String(body.model || '').trim())
  if (isJimengDream50ProModel(requested)) {
    throw new Error('dream5.0 pro 已下线，请使用 Image 2 或 seedream 5.5')
  }
  if (!requested) return config?.model || STUDIO_IMAGE_MODELS[0]
  const configured = config?.models?.length
    ? config.models
    : (config?.model ? [config.model] : [...STUDIO_IMAGE_MODELS])
  const studioAllowed = resolveStudioModels()
  const allowed = new Set([...configured, ...studioAllowed, 'image2.5', LINGLU_IMAGE_STUDIO_MODEL_25])
  if (!allowed.has(requested) && !isLingluStudioImageModel(requested)) {
    throw new Error(`模型 ${requested} 不在当前图片服务配置中`)
  }
  return requested
}

// GET /images/studio/capabilities — 工作台能力（参考图上限等）
app.get('/studio/capabilities', async (c) => {
  const user = getAuthUser(c)
  const studioModels = resolveStudioModels()
  const defaultModel = studioModels[0] || STUDIO_IMAGE_MODELS[0]
  let config
  try {
    config = resolveImageGenerationConfig({ model: defaultModel })
  } catch {
    config = getActiveConfig('image')
  }
  const maxReferenceImages = getMaxImageReferenceCount(config)
  const canViewAll = canViewAllImageStudio(user)
  let userFilterOptions: { id: number; username: string; display_name: string }[] = []
  if (canViewAll) {
    userFilterOptions = db.select({
      id: schema.users.id,
      username: schema.users.username,
      displayName: schema.users.displayName,
      isActive: schema.users.isActive,
    })
      .from(schema.users)
      .orderBy(desc(schema.users.id))
      .all()
      .filter(row => row.isActive)
      .map(row => ({
        id: row.id,
        username: row.username,
        display_name: row.displayName || row.username,
      }))
  }
  const credit1k = getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K) || APIMART_IMAGE_1K_CREDIT_COST
  const credit2k = getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_2K) || APIMART_IMAGE_2K_CREDIT_COST
  const lingluImage25Credit1k = getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_LINGLU_IMAGE25) || LINGLU_IMAGE25_CREDIT_COST
  const lingluImage25Credit2k = getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_LINGLU_IMAGE25_2K) || LINGLU_IMAGE25_CREDIT_COST_2K
  const lingluImage25Credit4k = getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_LINGLU_IMAGE25_4K) || LINGLU_IMAGE25_CREDIT_COST_4K
  const seedream55Credit = getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_SEEDREAM_55) || SEEDREAM_55_IMAGE_CREDIT_COST
  const dream1k = getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_1K) || DREAM50_PRO_IMAGE_1K_CREDIT_COST
  const dream2k = getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_2K) || DREAM50_PRO_IMAGE_2K_CREDIT_COST
  const dream4k = getActionCost(CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_4K) || DREAM50_PRO_IMAGE_4K_CREDIT_COST
  const jimengReady = listJimengWebSessions().length > 0
  const lingluImageReady = !!getLingluImageConfig(LINGLU_IMAGE_STUDIO_MODEL_25)
  const comfyQwenOptions = canUseComfyQwen(user)
    ? [{
        id: COMFY_QWEN_IMAGE_MODEL,
        label: COMFY_QWEN_IMAGE_MODEL_LABEL,
        default: false,
        available: true,
        resolutions: COMFY_QWEN_RESOLUTIONS.map(res => ({
          id: res,
          label: res.toUpperCase(),
          credit_cost: comfyQwenCreditCost(res),
        })),
        default_resolution: COMFY_QWEN_DEFAULT_RESOLUTION,
        aspect_ratios: [...COMFY_QWEN_ASPECT_RATIOS],
        default_aspect_ratio: COMFY_QWEN_DEFAULT_ASPECT_RATIO,
        quantities: [1],
        default_quantity: 1,
        max_reference_images: COMFY_QWEN_MAX_REFERENCE_IMAGES,
        supports_reference: true,
      }]
    : []
  const comfyMinimaxOptions = canUseComfyMinimax(user)
    ? [{
        id: COMFY_MINIMAX_IMAGE_MODEL,
        label: COMFY_MINIMAX_IMAGE_MODEL_LABEL,
        default: false,
        available: true,
        resolutions: COMFY_MINIMAX_RESOLUTIONS.map(res => ({
          id: res,
          label: res.toUpperCase(),
          credit_cost: comfyMinimaxCreditCost(res),
        })),
        default_resolution: COMFY_MINIMAX_DEFAULT_RESOLUTION,
        aspect_ratios: [...COMFY_MINIMAX_ASPECT_RATIOS],
        default_aspect_ratio: COMFY_MINIMAX_DEFAULT_ASPECT_RATIO,
        quantities: [1],
        default_quantity: 1,
        max_reference_images: COMFY_MINIMAX_MAX_REFERENCE_IMAGES,
        supports_reference: true,
      }]
    : []
  const adminComfyImageOptions = [...comfyQwenOptions, ...comfyMinimaxOptions]
  return success(c, {
    max_reference_images: maxReferenceImages,
    supports_reference: config ? supportsImageReference(config.provider, defaultModel) : false,
    reference_hint: imageReferenceSupportHint(),
    provider: config?.provider || null,
    model: defaultModel,
    models: [...studioModels, ...adminComfyImageOptions.map(item => item.id)],
    model_options: [...studioModels.map(id => {
      const seedream55 = isJimengSeedream55Model(id)
      const linglu25 = isLingluStudioImageModel(id)
      return {
        id,
        label: studioModelLabel(id),
        default: id === 'gpt-image-2',
        available: seedream55 ? jimengReady : linglu25 ? lingluImageReady : true,
        resolutions: seedream55
          ? JIMENG_SEEDREAM55_RESOLUTIONS.map(res => ({
              id: res,
              label: res === '1.5k' ? '标清 1.5K' : '高清 2K',
              credit_cost: seedream55Credit,
            }))
          : linglu25
            ? LINGLU_IMAGE_RESOLUTIONS.map(res => ({
                id: res,
                label: res === '1k' ? '标清 1K' : res === '4k' ? '超清 4K' : '高清 2K',
                credit_cost: res === '4k'
                  ? lingluImage25Credit4k
                  : res === '2k'
                    ? lingluImage25Credit2k
                    : lingluImage25Credit1k,
              }))
            : STUDIO_IMAGE_RESOLUTIONS.map(res => ({
                id: res,
                label: res.toUpperCase(),
                credit_cost: res === '2k' ? credit2k : credit1k,
              })),
        default_resolution: seedream55
          ? JIMENG_SEEDREAM55_DEFAULT_RESOLUTION
          : linglu25
            ? LINGLU_IMAGE_DEFAULT_RESOLUTION
            : '1k',
        aspect_ratios: seedream55 ? [...JIMENG_IMAGE_ASPECT_OPTIONS] : ['16:9', '9:16'],
        default_aspect_ratio: seedream55 ? JIMENG_IMAGE_DEFAULT_ASPECT : '16:9',
        quantities: seedream55 ? [...JIMENG_IMAGE_QUANTITIES] : [1],
        default_quantity: JIMENG_IMAGE_DEFAULT_QUANTITY,
        max_reference_images: seedream55 ? 10 : maxReferenceImages,
        supports_reference: true,
      }
    }), ...adminComfyImageOptions],
    resolutions: STUDIO_IMAGE_RESOLUTIONS.map(id => ({
      id,
      label: id.toUpperCase(),
      credit_cost: id === '2k' ? credit2k : credit1k,
    })),
    default_resolution: '1k',
    aspect_ratios: ['16:9', '9:16'],
    default_aspect_ratio: '16:9',
    quantities: [1],
    default_quantity: 1,
    can_view_all_studio: true,
    user_filter_options: canViewAll ? userFilterOptions : [],
  })
})

// GET /images/admin/records — 管理员生图记录（含即梦通道4账号，勿用于工作台）
app.get('/admin/records', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const user = getAuthUser(c)
  const activeTeamId = resolveActiveTeamId(c, user)
  const dramaId = c.req.query('drama_id') ? Number(c.req.query('drama_id')) : undefined
  const status = c.req.query('status') || undefined
  const keyword = c.req.query('keyword') || undefined
  const limit = c.req.query('limit') ? Number(c.req.query('limit')) : undefined
  const offset = c.req.query('offset') ? Number(c.req.query('offset')) : undefined
  const userIdParam = c.req.query('user_id') ? Number(c.req.query('user_id')) : undefined
  const model = String(c.req.query('model') || '').trim() || undefined
  const studioOnlyRaw = c.req.query('studio_only')
  const studioOnly = studioOnlyRaw == null || studioOnlyRaw === ''
    ? true
    : !['0', 'false', 'no'].includes(String(studioOnlyRaw).toLowerCase())

  const result = listImageLedger({
    user,
    activeTeamId,
    dramaId: Number.isFinite(dramaId) ? dramaId : undefined,
    status,
    keyword,
    limit,
    offset,
    mineOnly: false,
    studioOnly,
    userId: userIdParam && Number.isFinite(userIdParam) && userIdParam > 0 ? userIdParam : undefined,
    includeJimengAccount: true,
    model,
  })

  return success(c, result)
})

// GET /images/showcase — 平台最新成图（只读，供新用户空页展示）
app.get('/showcase', async (c) => {
  getAuthUser(c)
  const limit = c.req.query('limit') ? Number(c.req.query('limit')) : undefined
  const offset = c.req.query('offset') ? Number(c.req.query('offset')) : undefined
  return success(c, listImageShowcase({
    limit: Number.isFinite(limit) ? limit : undefined,
    offset: Number.isFinite(offset) ? offset : undefined,
  }))
})

// GET /images/ledger — 图片生成流水
app.get('/ledger', async (c) => {
  const user = getAuthUser(c)
  const activeTeamId = resolveActiveTeamId(c, user)
  const dramaId = c.req.query('drama_id') ? Number(c.req.query('drama_id')) : undefined
  const episodeId = c.req.query('episode_id') ? Number(c.req.query('episode_id')) : undefined
  const status = c.req.query('status') || undefined
  const keyword = c.req.query('keyword') || undefined
  const limit = c.req.query('limit') ? Number(c.req.query('limit')) : undefined
  const offset = c.req.query('offset') ? Number(c.req.query('offset')) : undefined
  const mineOnlyRaw = c.req.query('mine_only')
  const userIdParam = c.req.query('user_id') ? Number(c.req.query('user_id')) : undefined
  let filterUserId: number | undefined
  if (userIdParam && Number.isFinite(userIdParam) && userIdParam > 0) {
    if (userIdParam === user.id) {
      filterUserId = userIdParam
    } else if (canViewAllImageStudio(user)) {
      filterUserId = userIdParam
    } else {
      const teamId = activeTeamId
      if (!teamId) return forbidden(c, '需要选择团队后才能查看其他成员')
      const memberIds = getTeamMemberUserIds(teamId)
      if (!memberIds.includes(user.id)) {
        return forbidden(c, '无权查看团队成员图片')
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
  const studioOnlyRaw = c.req.query('studio_only')
  const studioOnly = studioOnlyRaw != null
    && !['0', 'false', 'no'].includes(String(studioOnlyRaw).toLowerCase())

  const result = listImageLedger({
    user,
    activeTeamId,
    dramaId: Number.isFinite(dramaId) ? dramaId : undefined,
    episodeId: Number.isFinite(episodeId) ? episodeId : undefined,
    status,
    keyword,
    limit,
    offset,
    mineOnly,
    studioOnly,
    userId: filterUserId,
  })
  return success(c, result)
})

// GET /images — List by storyboard_id or drama_id（须有剧本访问权）
app.get('/', async (c) => {
  const user = getAuthUser(c)
  const storyboardId = c.req.query('storyboard_id')
  const dramaId = c.req.query('drama_id')

  if (!storyboardId && !dramaId) {
    if (user.role !== 'admin') return badRequest(c, '请指定 drama_id 或 storyboard_id')
  }

  if (dramaId) {
    const id = Number(dramaId)
    if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid drama_id')
    const { error } = assertDramaAccess(c, id, user)
    if (error) return error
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
  }

  const conditions = []
  if (storyboardId) conditions.push(eq(schema.imageGenerations.storyboardId, Number(storyboardId)))
  if (dramaId) conditions.push(eq(schema.imageGenerations.dramaId, Number(dramaId)))
  const rows = db.select().from(schema.imageGenerations)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(schema.imageGenerations.createdAt), desc(schema.imageGenerations.id))
    .all()

  return success(c, rows.map(row => formatImageRecord(row)))
})

// POST /images/:id/attach — 将已生成图片添加到角色/场景/道具分组
app.post('/:id/attach', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')

  const body = await c.req.json()
  const entityType = String(body.entity_type || body.entityType || '').trim() as 'character' | 'scene' | 'prop'
  if (!['character', 'scene', 'prop'].includes(entityType)) {
    return badRequest(c, 'entity_type 须为 character / scene / prop')
  }

  const entityIdRaw = body.entity_id ?? body.entityId
  const entityId = entityIdRaw != null && String(entityIdRaw).trim() !== ''
    ? Number(entityIdRaw)
    : undefined
  const dramaIdRaw = body.drama_id ?? body.dramaId
  const dramaId = dramaIdRaw != null && String(dramaIdRaw).trim() !== ''
    ? Number(dramaIdRaw)
    : undefined
  const createEntity = body.create_entity ?? body.createEntity ?? null

  if ((!entityId || !Number.isFinite(entityId) || entityId <= 0) && !createEntity) {
    return badRequest(c, 'entity_id 或 create_entity 必填')
  }

  try {
    const user = getAuthUser(c)
    const activeTeamId = resolveActiveTeamId(c, user)
    const result = attachGeneratedImageToEntity({
      generationId: id,
      entityType,
      entityId,
      dramaId,
      createEntity,
      groupId: body.group_id ?? body.groupId,
      groupLabel: body.group_label ?? body.groupLabel,
      setAsDefault: body.set_as_default ?? body.setAsDefault,
      user,
      activeTeamId,
    })

    const typeLabel = entityType === 'character' ? '角色' : entityType === 'scene' ? '场景' : '道具'
    logActivity(user, {
      action: 'image.attach_entity',
      summary: `图片 #${id} ${result.created_entity ? '新建并添加至' : '添加到'}${typeLabel}「${result.entity_label}」· ${result.group_label}`,
      resourceType: 'image_generation',
      resourceId: id,
      metadata: {
        entity_type: entityType,
        entity_id: result.entity_id,
        group_id: result.group_id,
        created_entity: result.created_entity,
      },
    })
    return success(c, result)
  } catch (err: any) {
    return badRequest(c, err.message || '添加失败')
  }
})

// POST /images/:id/pin — 管理员置顶
app.post('/:id/pin', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied

  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')

  const [row] = db.select().from(schema.imageGenerations)
    .where(eq(schema.imageGenerations.id, id)).all()
  if (!row) return notFound(c, '图片不存在')

  const ts = now()
  db.update(schema.imageGenerations)
    .set({ isPinned: 1, pinnedAt: ts, updatedAt: ts })
    .where(eq(schema.imageGenerations.id, id))
    .run()

  const [updated] = db.select().from(schema.imageGenerations)
    .where(eq(schema.imageGenerations.id, id)).all()
  return success(c, formatImageRecord(updated))
})

// DELETE /images/:id/pin — 管理员取消置顶
app.delete('/:id/pin', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied

  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')

  const [row] = db.select().from(schema.imageGenerations)
    .where(eq(schema.imageGenerations.id, id)).all()
  if (!row) return notFound(c, '图片不存在')

  const ts = now()
  db.update(schema.imageGenerations)
    .set({ isPinned: 0, pinnedAt: null, updatedAt: ts })
    .where(eq(schema.imageGenerations.id, id))
    .run()

  const [updated] = db.select().from(schema.imageGenerations)
    .where(eq(schema.imageGenerations.id, id)).all()
  return success(c, formatImageRecord(updated))
})

// GET /images/:id
app.get('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')
  const user = getAuthUser(c)
  const [row] = db.select().from(schema.imageGenerations)
    .where(eq(schema.imageGenerations.id, id)).all()
  if (!row) return success(c, null)
  if (!userCanAccessImageRecord(row, user)) return forbidden(c, '无权访问该图片')
  return success(c, formatImageRecord(row))
})

// DELETE /images/:id
app.delete('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')
  const user = getAuthUser(c)
  const [row] = db.select().from(schema.imageGenerations)
    .where(eq(schema.imageGenerations.id, id)).all()
  if (!row) return success(c)
  if (!userCanMutateImageRecord(row, user)) return forbidden(c, '无权删除该图片')
  db.delete(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).run()
  return success(c)
})

export default app
