/** Map video_generations.provider → 导航上的通道短名 */

const PROVIDER_CHANNEL_LABEL = {
  volcengine: '通道2',
  aistarslab: '通道3',
  jimeng_web: '通道4',
  xyq_web: '通道5',
  doubao_training: '通道5培训',
  aigccc: '通道6',
  coze_web: '通道7',
  funshion_web: '通道8',
  xingyuemeng_web: '通道9',
  spark_hub: '通道10',
  blobdraw: '通道11',
  comfy_h3: '通道12',
  geeknow: 'Grok',
  chengmeng: '通道1',
  minimax: '通道1',
  vidu: '通道1',
  ali: '通道1',
}

/**
 * @param {string | null | undefined} provider
 * @returns {string}
 */
export function studioChannelLabel(provider) {
  const key = String(provider || '').trim()
  if (!key) return '未知通道'
  return PROVIDER_CHANNEL_LABEL[key] || key
}
