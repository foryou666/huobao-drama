import { db, schema } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { resolveImageTaskConfig } from './ai.js'
import { resolveImageGenerationConfig } from '../utils/image-config-routing.js'
import { now } from '../utils/response.js'
import { downloadFile, readImageAsCompressedDataUrl, saveBase64Image } from '../utils/storage.js'
import { ensureThumbnail } from '../utils/thumbnail.js'
import { getImageAdapter } from './adapters/registry'
import type { AIConfig } from './adapters/types'
import { logTaskError, logTaskPayload, logTaskProgress, logTaskStart, logTaskSuccess, logTaskWarn, redactUrl } from '../utils/task-logger.js'
import { resolveGenerationImageSize } from '../utils/image-size.js'
import { appendCharacterImageVariant, appendCharacterOutfitVariant, upsertCharacterOutfit } from '../utils/character-image-variants.js'
import { syncCharacterAsset, syncSceneAsset } from './asset-library.js'
import { recordAssetImageOwner } from './asset-image-owner.js'
import { upsertSceneAngleImage } from '../utils/scene-image-variants.js'
import { formatProviderError } from '../utils/format-provider-error.js'
import { failImageGeneration } from '../utils/generation-failure.js'
import { fetchImageProviderRequest } from '../utils/image-provider-fetch.js'
import { getMaxImageReferenceCount } from '../utils/image-reference-limits.js'
import {
  trySyncCharacterImageAfterGeneration,
  trySyncSceneImageAfterGeneration,
  trySyncStoryboardImageAfterGeneration,
} from '../utils/oss-entity-sync.js'
import { isJimengStudioImageModel } from '../constants/jimeng-web-image.js'
import { buildComfyQwenVirtualConfig, isComfyQwenProvider } from '../constants/comfy-qwen.js'
import { buildComfyMinimaxVirtualConfig, isComfyMinimaxProvider } from '../constants/comfy-minimax.js'

function resolveOutfitLabel(record: typeof schema.imageGenerations.$inferSelect): string {
  if (record.propId) {
    const [asset] = db.select().from(schema.assets).where(eq(schema.assets.id, record.propId)).all()
    if (asset?.name) return asset.name
  }
  const fromPrompt = record.prompt?.match(/换装为「(.+?)」/)?.[1]
    || record.prompt?.match(/「(.+?)」换装/)?.[1]
  return fromPrompt || record.frameType || '服装'
}

function shouldUpdateSceneHeroImage(record: typeof schema.imageGenerations.$inferSelect): boolean {
  if (!record.sceneId) return false
  if (record.storyboardId) return false
  if (record.imageType === 'scene_angle' || record.imageType === 'scene_angle_sheet') return false
  return true
}

function rememberLibraryImageOwner(record: typeof schema.imageGenerations.$inferSelect, localPath: string) {
  const txId = Number(record.creditTransactionId)
  if (!Number.isFinite(txId) || txId <= 0) return
  const [tx] = db.select({ userId: schema.creditTransactions.userId })
    .from(schema.creditTransactions)
    .where(eq(schema.creditTransactions.id, txId))
    .all()
  recordAssetImageOwner(localPath, tx?.userId)
}

function applySceneImageCompletion(record: typeof schema.imageGenerations.$inferSelect, localPath: string) {
  if (!record.sceneId) return
  if ((record.imageType === 'scene_angle' || record.imageType === 'scene_angle_sheet') && record.frameType) {
    upsertSceneAngleImage(record.sceneId, record.frameType, localPath)
    syncSceneAsset(record.sceneId)
    rememberLibraryImageOwner(record, localPath)
    return
  }
  if (!shouldUpdateSceneHeroImage(record)) return
  db.update(schema.scenes)
    .set({ imageUrl: localPath, status: 'completed', updatedAt: now() })
    .where(eq(schema.scenes.id, record.sceneId))
    .run()
  syncSceneAsset(record.sceneId)
  rememberLibraryImageOwner(record, localPath)
}

function applyCharacterImageCompletion(record: typeof schema.imageGenerations.$inferSelect, localPath: string) {
  if (!record.characterId) return
  if (record.imageType === 'character_outfit_variant' && record.frameType && record.style) {
    appendCharacterOutfitVariant(record.characterId, record.frameType, localPath, record.style)
  } else if (record.imageType === 'character_outfit' && record.frameType) {
    upsertCharacterOutfit(record.characterId, {
      outfitId: record.frameType,
      label: resolveOutfitLabel(record),
      url: localPath,
      costumeAssetId: record.propId ?? null,
      setAsDefault: true,
    })
  } else if (record.imageType === 'character_variant') {
    appendCharacterImageVariant(record.characterId, localPath, record.style || null)
  } else {
    db.update(schema.characters).set({ imageUrl: localPath, updatedAt: now() }).where(eq(schema.characters.id, record.characterId)).run()
  }
  syncCharacterAsset(record.characterId)
  rememberLibraryImageOwner(record, localPath)
}

interface GenerateImageParams {
  storyboardId?: number
  dramaId?: number
  sceneId?: number
  characterId?: number
  propId?: number
  prompt: string
  model?: string
  size?: string
  /** APIMart 等：1k / 2k / 4k，写入 quality 字段 */
  resolution?: string
  referenceImages?: string[]
  frameType?: string
  imageType?: string
  variantId?: string
  configId?: number
  creditTransactionId?: number
  /** 通道14 局域网 Qwen 队列；调用方须已校验 canUseComfyQwen */
  comfyQwen?: boolean
  /** 通道15 局域网 MiniMax H3-Image；调用方须已校验 canUseComfyMinimax */
  comfyMinimax?: boolean
  negativePrompt?: string
  seed?: number
  /** 显式宽高（局域网 Comfy 图片通道使用，优先于比例） */
  width?: number
  height?: number
}

export async function generateImage(params: GenerateImageParams): Promise<number> {
  const ts = now()
  const config = params.comfyMinimax
    ? buildComfyMinimaxVirtualConfig() as AIConfig
    : params.comfyQwen
      ? buildComfyQwenVirtualConfig() as AIConfig
      : resolveImageGenerationConfig({
        configId: params.configId,
        model: params.model,
      })

  const jimengImageModel = isJimengStudioImageModel(params.model || config.model)
  const comfyLocalImage = !!(params.comfyQwen || params.comfyMinimax)
  // 即梦 / 局域网 Comfy 原生尺寸含非 16 对齐值，不可走通用 normalize
  const size = (jimengImageModel || comfyLocalImage) && params.size
    ? String(params.size).trim()
    : await resolveGenerationImageSize({
      explicitSize: params.size,
      dramaId: params.dramaId,
      referenceImages: params.referenceImages,
      imageType: params.imageType,
    })

  const res = db.insert(schema.imageGenerations).values({
    storyboardId: params.storyboardId,
    dramaId: params.dramaId,
    sceneId: params.sceneId,
    characterId: params.characterId,
    propId: params.propId,
    prompt: params.prompt,
    model: params.model || config.model,
    provider: config.provider,
    size,
    quality: params.resolution || null,
    frameType: params.frameType,
    imageType: params.imageType,
    style: params.variantId,
    referenceImages: params.referenceImages ? JSON.stringify(params.referenceImages) : null,
    creditTransactionId: params.creditTransactionId ?? null,
    negativePrompt: params.negativePrompt || null,
    seed: params.seed ?? null,
    width: params.width ?? null,
    height: params.height ?? null,
    status: 'processing',
    createdAt: ts,
    updatedAt: ts,
  }).run()

  const lastId = Number(res.lastInsertRowid)
  logTaskStart('ImageTask', 'enqueue', {
    id: lastId,
    provider: config.provider,
    storyboardId: params.storyboardId,
    sceneId: params.sceneId,
    characterId: params.characterId,
    frameType: params.frameType,
    model: params.model || config.model,
  })
  logTaskPayload('ImageTask', 'enqueue params', {
    id: lastId,
    config: {
      provider: config.provider,
      model: config.model,
      baseUrl: config.baseUrl,
    },
    params,
  })
  processImageGeneration(lastId, config).catch(err => {
    logTaskError('ImageTask', 'process', { id: lastId, error: err.message })
    console.error(`Image generation ${lastId} failed:`, err)
  })
  return lastId
}

const activeImagePolls = new Set<number>()

function startImagePoll(
  id: number,
  config: AIConfig,
  taskId: string,
) {
  if (activeImagePolls.has(id)) {
    logTaskWarn('ImageTask', 'poll-skipped', { id, taskId, reason: 'poll already active' })
    return
  }
  activeImagePolls.add(id)
  pollImageTask(id, config, taskId)
    .catch(err => logTaskError('ImageTask', 'poll', { id, taskId, error: err.message }))
    .finally(() => activeImagePolls.delete(id))
}

async function processImageGeneration(id: number, config: AIConfig) {
  try {
    const rows = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
    const record = rows[0]
    if (!record) return

    if (isComfyQwenProvider(config.provider)) {
      const { enqueueComfyQwenImageGeneration } = await import('./comfy-qwen-queue.js')
      enqueueComfyQwenImageGeneration(id)
      return
    }
    if (isComfyMinimaxProvider(config.provider)) {
      const { enqueueComfyMinimaxImageGeneration } = await import('./comfy-minimax-queue.js')
      enqueueComfyMinimaxImageGeneration(id)
      return
    }

    if (String(config.provider || '').toLowerCase() === 'jimeng_web') {
      const { processJimengWebImageGeneration } = await import('./jimeng-web-image.js')
      await processJimengWebImageGeneration(id)
      return
    }

    const adapter = getImageAdapter(config.provider)
    logTaskProgress('ImageTask', 'build-request', {
      id,
      provider: config.provider,
      storyboardId: record.storyboardId,
      sceneId: record.sceneId,
      characterId: record.characterId,
      frameType: record.frameType,
    })

    // 使用 Adapter 构建请求
    const maxRefs = getMaxImageReferenceCount(config)
    const resolvedReferenceImages = await normalizeReferenceImages(record.referenceImages, maxRefs)
    const recordPayload = {
      id: record.id,
      model: record.model,
      prompt: record.prompt,
      size: record.size,
      frameType: record.frameType,
      referenceImages: resolvedReferenceImages ? JSON.stringify(resolvedReferenceImages) : null,
    }
    const { config: activeConfig, request, result } = await fetchImageProviderRequest({
      config,
      taskId: id,
      logLabel: 'apimart-generate-retry',
      buildRequest: (cfg) => adapter.buildGenerateRequest(cfg, recordPayload),
    })
    const { url, method, headers, body } = request
    logTaskProgress('ImageTask', 'request', {
      id,
      provider: config.provider,
      method,
      url: redactUrl(url),
      model: record.model,
      referenceCount: resolvedReferenceImages.length,
    })
    logTaskPayload('ImageTask', 'request payload', {
      id,
      method,
      url,
      headers,
      body: body instanceof FormData ? '[FormData]' : body,
    })
    logTaskPayload('ImageTask', 'response payload', {
      id,
      provider: config.provider,
      result,
    })

    const { isAsync, taskId, imageUrl } = adapter.parseGenerateResponse(result)

    if (!isAsync && imageUrl) {
      logTaskProgress('ImageTask', 'sync-complete', { id, imageUrl })
      // 同步模式：直接下载图片
      await handleImageComplete(id, config.provider, imageUrl)
      return
    }

    if (!isAsync && !imageUrl) {
      // 同步模式但无 URL（Gemini 等返回 base64）
      const b64 = adapter.extractImageBase64(result)
      if (b64) {
        logTaskProgress('ImageTask', 'sync-base64-complete', { id, mimeType: b64.mimeType })
        await handleImageCompleteBase64(id, config.provider, b64.data, b64.mimeType)
        return
      }
      throw new Error('No image URL or base64 data in response')
    }

    // 异步模式：更新 taskId，开始轮询
    db.update(schema.imageGenerations)
      .set({ taskId, status: 'processing', updatedAt: now() })
      .where(eq(schema.imageGenerations.id, id))
      .run()
    logTaskProgress('ImageTask', 'poll-start', { id, taskId, provider: config.provider })
    startImagePoll(id, activeConfig, taskId!)
  } catch (err: any) {
    const message = formatProviderError(err.message)
    logTaskError('ImageTask', 'process', { id, provider: config.provider, error: message })
    failImageGeneration(id, message)
  }
}

async function normalizeReferenceImages(raw: string | null | undefined, maxCount = getMaxImageReferenceCount()): Promise<string[]> {
  if (!raw) return []
  let refs: string[] = []
  try {
    refs = JSON.parse(raw)
  } catch {
    refs = []
  }

  const deduped = Array.from(
    new Set(
      refs
        .map((item) => String(item || '').trim())
        .filter(Boolean),
    ),
  )

  const normalized = await Promise.all(deduped.map(async (value) => {
    if (value.startsWith('data:image/')) return value
    if (value.startsWith('static/') || value.startsWith('/static/')) {
      const localPath = value.startsWith('/static/') ? value.slice(1) : value
      try {
        return await readImageAsCompressedDataUrl(localPath, {
          maxWidth: 768,
          maxHeight: 768,
          quality: 68,
        })
      } catch (err) {
        logTaskWarn('ImageTask', 'reference-read-failed', { path: localPath, error: (err as Error).message })
        return null
      }
    }
    return value
  }))

  return normalized.filter((item): item is string => !!item).slice(0, Math.max(0, maxCount))
}

async function pollImageTask(id: number, config: AIConfig, taskId: string) {
  const adapter = getImageAdapter(config.provider)
  const startedAt = Date.now()
  const maxDurationMs = 600_000

  for (let i = 0; i < 120; i++) {
    if (Date.now() - startedAt >= maxDurationMs) {
      const message = 'Timeout: Polling exceeded 10 minutes'
      logTaskError('ImageTask', 'poll-timeout', { id, taskId, error: message })
      failImageGeneration(id, message)
      return
    }
    await new Promise(r => setTimeout(r, 5000))
    if (Date.now() - startedAt >= maxDurationMs) {
      const message = 'Timeout: Polling exceeded 10 minutes'
      logTaskError('ImageTask', 'poll-timeout', { id, taskId, error: message })
      failImageGeneration(id, message)
      return
    }
    try {
      const { url, method, headers } = adapter.buildPollRequest(config, taskId)
      logTaskProgress('ImageTask', 'poll-request', {
        id,
        taskId,
        provider: config.provider,
        method,
        url: redactUrl(url),
        attempt: i + 1,
      })
      const remainingMs = Math.max(1_000, maxDurationMs - (Date.now() - startedAt))
      const resp = await fetch(url, {
        method,
        headers,
        signal: AbortSignal.timeout(Math.min(remainingMs, 60_000)),
      })
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '')
        logTaskWarn('ImageTask', 'poll-http-error', {
          id,
          taskId,
          attempt: i + 1,
          status: resp.status,
          error: errText.slice(0, 200),
        })
        continue
      }
      const result = await resp.json() as any

      const pollResp = adapter.parsePollResponse(result)

      if (pollResp.status === 'completed' && pollResp.imageUrl) {
        logTaskSuccess('ImageTask', 'poll-complete', { id, taskId, imageUrl: pollResp.imageUrl })
        await handleImageComplete(id, config.provider, pollResp.imageUrl)
        return
      }
      if (pollResp.status === 'completed' && adapter.provider === 'gemini') {
        // Gemini 可能返回 base64
        const b64 = adapter.extractImageBase64(result)
        if (b64) {
          logTaskSuccess('ImageTask', 'poll-base64-complete', { id, taskId, mimeType: b64.mimeType })
          await handleImageCompleteBase64(id, config.provider, b64.data, b64.mimeType)
          return
        }
      }
      if (pollResp.status === 'failed') {
        const errMsg = pollResp.error || 'Generation failed'
        logTaskError('ImageTask', 'poll-failed', { id, taskId, error: errMsg })
        failImageGeneration(id, errMsg)
        return
      }
    } catch (err: any) {
      if (i === 119 || Date.now() - startedAt >= maxDurationMs) {
        const message = `Timeout: ${err.message}`
        logTaskError('ImageTask', 'poll-timeout', { id, taskId, error: err.message })
        failImageGeneration(id, message)
        return
      }
      logTaskWarn('ImageTask', 'poll-retry', { id, taskId, attempt: i + 1, error: err.message })
    }
  }
}

async function handleImageComplete(id: number, provider: string, imageUrl: string) {
  const rows = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
  const record = rows[0]
  const localPath = await downloadFile(imageUrl, 'images', { dramaId: record?.dramaId })

  db.update(schema.imageGenerations)
    .set({ imageUrl, localPath, status: 'completed', updatedAt: now() })
    .where(eq(schema.imageGenerations.id, id))
    .run()
  logTaskSuccess('ImageTask', 'downloaded', { id, provider, localPath })
  void ensureThumbnail(localPath).catch(() => {})

  // 更新关联表
  if (record?.storyboardId) {
    const sbUpdate: Record<string, any> = { updatedAt: now() }
    if (record.frameType === 'first_frame') sbUpdate.firstFrameImage = localPath
    else if (record.frameType === 'last_frame') sbUpdate.lastFrameImage = localPath
    else if (record.frameType === 'blocking') sbUpdate.blockingImage = localPath
    else sbUpdate.composedImage = localPath
    db.update(schema.storyboards).set(sbUpdate).where(eq(schema.storyboards.id, record.storyboardId)).run()
  }
  if (record?.characterId) applyCharacterImageCompletion(record, localPath)
  applySceneImageCompletion(record, localPath)
  applyDramaCoverCompletion(record, localPath)
  if (record) {
    await trySyncCharacterImageAfterGeneration(record, localPath)
    await trySyncSceneImageAfterGeneration(record, localPath)
    await trySyncStoryboardImageAfterGeneration(record, localPath)
  }
}

function applyDramaCoverCompletion(record: typeof schema.imageGenerations.$inferSelect | undefined, localPath: string) {
  if (!record?.dramaId) return
  if (record.imageType !== 'drama_cover') return
  db.update(schema.dramas)
    .set({ thumbnail: localPath, updatedAt: now() })
    .where(eq(schema.dramas.id, record.dramaId))
    .run()
  // 同步画布板缩略图（若有）
  const boards = db.select().from(schema.canvasBoards)
    .where(eq(schema.canvasBoards.dramaId, record.dramaId)).all()
  for (const board of boards) {
    db.update(schema.canvasBoards)
      .set({ thumbnail: localPath, updatedAt: now() })
      .where(eq(schema.canvasBoards.id, board.id))
      .run()
  }
}

async function handleImageCompleteBase64(id: number, provider: string, base64Data: string, mimeType: string) {
  const rows = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
  const record = rows[0]
  const localPath = await saveBase64Image(base64Data, mimeType, 'images', { dramaId: record?.dramaId })

  db.update(schema.imageGenerations)
    .set({ localPath, status: 'completed', updatedAt: now() })
    .where(eq(schema.imageGenerations.id, id))
    .run()
  logTaskSuccess('ImageTask', 'saved-base64', { id, provider, mimeType, localPath })
  void ensureThumbnail(localPath).catch(() => {})

  // 更新关联表
  if (record?.storyboardId) {
    const sbUpdate: Record<string, any> = { updatedAt: now() }
    if (record.frameType === 'first_frame') sbUpdate.firstFrameImage = localPath
    else if (record.frameType === 'last_frame') sbUpdate.lastFrameImage = localPath
    else if (record.frameType === 'blocking') sbUpdate.blockingImage = localPath
    else sbUpdate.composedImage = localPath
    db.update(schema.storyboards).set(sbUpdate).where(eq(schema.storyboards.id, record.storyboardId)).run()
  }
  if (record?.characterId) applyCharacterImageCompletion(record, localPath)
  applySceneImageCompletion(record, localPath)
  applyDramaCoverCompletion(record, localPath)
  if (record) {
    await trySyncCharacterImageAfterGeneration(record, localPath)
    await trySyncSceneImageAfterGeneration(record, localPath)
    await trySyncStoryboardImageAfterGeneration(record, localPath)
  }
}

/** 局域网 worker 回传的图片：落盘并走与上游 base64 相同的关联更新 */
export async function completeImageGenerationFromBuffer(id: number, provider: string, data: ArrayBuffer, mimeType: string) {
  await handleImageCompleteBase64(id, provider, Buffer.from(data).toString('base64'), mimeType)
  const [row] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
  return row?.localPath || null
}

/** 服务重启后恢复 processing 任务的轮询（绝不重新 POST 创建） */
export function resumeProcessingImageTasks() {
  const rows = db.select()
    .from(schema.imageGenerations)
    .where(eq(schema.imageGenerations.status, 'processing'))
    .all()

  for (const row of rows) {
    // 局域网队列任务由 worker 拉取，不轮询上游
    if (isComfyQwenProvider(row.provider) || isComfyMinimaxProvider(row.provider)) continue
    if (!row.taskId) {
      logTaskWarn('ImageTask', 'resume-skipped', {
        id: row.id,
        provider: row.provider,
        reason: 'processing without task_id — mark failed to prevent duplicate upstream charge',
      })
      failImageGeneration(
        row.id,
        '任务未获得上游 ID（可能服务重启中断）。已停止以免重复扣费，请在前端手动重新提交。',
      )
      continue
    }
    if (!row.provider) {
      logTaskWarn('ImageTask', 'resume-skipped', { id: row.id, reason: 'no provider' })
      continue
    }
    const config = resolveImageTaskConfig(row)
    if (!config) {
      logTaskWarn('ImageTask', 'resume-skipped', { id: row.id, reason: 'no config' })
      continue
    }
    logTaskProgress('ImageTask', 'resume-poll', {
      id: row.id,
      taskId: row.taskId,
      provider: row.provider,
      configId: config.id,
    })
    startImagePoll(row.id, config, row.taskId)
  }
}
