/**
 * 灵鹿图片 Adapter：OpenAI 兼容 /v1/images/generations|edits
 * 展示模型 Image 2.6 Sunburst → 上游 gpt-image-2.6-sunburst；body 必须带 preset=discount。
 */
import type {
  AIConfig,
  ImageGenerationRecord,
  ImageGenResponse,
  ImagePollResponse,
  ImageProviderAdapter,
  ProviderRequest,
} from './types'
import { OpenAIImageAdapter } from './openai-image'
import {
  isLingluStudioImageModel,
  lingluImageOfferPreset,
  lingluImageSizeFor,
  lingluUpstreamImageModel,
} from '../../constants/linglu-image.js'

const openai = new OpenAIImageAdapter()

function rewriteRecord(record: ImageGenerationRecord): ImageGenerationRecord {
  const upstreamModel = lingluUpstreamImageModel(record.model)
  const size = lingluImageSizeFor(record.size || undefined, record.quality || undefined)
  return {
    ...record,
    model: upstreamModel,
    size,
  }
}

function withDiscountPreset(req: ProviderRequest): ProviderRequest {
  const preset = lingluImageOfferPreset()
  const body = req.body
  if (body && typeof FormData !== 'undefined' && body instanceof FormData) {
    if (!body.has('preset')) body.append('preset', preset)
    return req
  }
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    return {
      ...req,
      body: {
        ...(body as Record<string, unknown>),
        preset,
      },
    }
  }
  return req
}

export class LingluImageAdapter implements ImageProviderAdapter {
  provider = 'linglu'

  buildGenerateRequest(config: AIConfig, record: ImageGenerationRecord): ProviderRequest {
    const next = isLingluStudioImageModel(record.model) || !record.model
      ? rewriteRecord(record)
      : {
          ...record,
          model: lingluUpstreamImageModel(record.model),
          size: lingluImageSizeFor(record.size || undefined, record.quality || undefined),
        }
    return withDiscountPreset(openai.buildGenerateRequest(config, next))
  }

  parseGenerateResponse(result: any): ImageGenResponse {
    return openai.parseGenerateResponse(result)
  }

  buildPollRequest(config: AIConfig, taskId: string): ProviderRequest {
    return openai.buildPollRequest(config, taskId)
  }

  parsePollResponse(result: any): ImagePollResponse {
    return openai.parsePollResponse(result)
  }

  extractImageUrl(result: any): string | null {
    return openai.extractImageUrl(result)
  }

  extractImageBase64(result: any): { data: string; mimeType: string } | null {
    return openai.extractImageBase64(result)
  }
}
