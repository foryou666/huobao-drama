import {
  getActiveConfig,
  getApimartImageConfig,
  getConfigById,
  getQilingzeImageConfig,
  type AIConfig,
} from '../services/ai.js'
import { isNanoBanana2Model } from '../constants/credit-actions.js'
import {
  buildJimengImageVirtualConfig,
  isJimengStudioImageModel,
} from '../constants/jimeng-web-image.js'
import { isLingluStudioImageModel } from '../constants/linglu-image.js'
import { getLingluImageConfig } from '../services/linglu-keys.js'

function inferModelForRouting(options: {
  model?: string | null
  configId?: number | null
}): string {
  const explicit = String(options.model || '').trim()
  if (explicit) return explicit

  const hinted = options.configId ? getConfigById(options.configId) : getActiveConfig('image')
  return hinted?.model || hinted?.models?.[0] || ''
}

/**
 * 按模型选择图片上游：
 * - nano-banana-2 → 启灵泽
 * - 即梦 Dream 5.0 Pro → 即梦 Web
 * - Image 2.6 Sunburst（灵鹿 Sunburst 特价）→ 灵鹿
 * - 其余（含 gpt-image-2）→ 固定 APIMart，失败不切换其它图片通道
 */
export function resolveImageGenerationConfig(options: {
  configId?: number | null
  model?: string | null
}): AIConfig {
  const effectiveModel = inferModelForRouting(options)

  if (isNanoBanana2Model(effectiveModel)) {
    const qilingze = getQilingzeImageConfig()
    if (!qilingze) {
      throw new Error('Nano Banana 2 需使用启灵泽通道，请在「设置 → AI 配置」中启用启灵泽图片服务')
    }
    return qilingze
  }

  if (isJimengStudioImageModel(effectiveModel)) {
    return buildJimengImageVirtualConfig(effectiveModel) as AIConfig
  }

  if (isLingluStudioImageModel(effectiveModel)) {
    const linglu = getLingluImageConfig(effectiveModel)
    if (!linglu) {
      throw new Error('Image 2.6 Sunburst 需配置灵鹿 API Key（设置 → 特价通道 / 灵鹿）')
    }
    return linglu
  }

  const apimart = getApimartImageConfig()
  if (apimart) return apimart

  if (options.configId != null) {
    const explicit = getConfigById(options.configId)
    if (explicit) return explicit
  }

  const active = getActiveConfig('image')
  if (!active) throw new Error('No active image AI config')
  return active
}
