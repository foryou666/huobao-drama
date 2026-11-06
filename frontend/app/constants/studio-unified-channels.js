/** 生成视频(新) 上游通道（与后台可切换配置一致） */

import { OFFICIAL_CHANNEL2_SUSPEND } from './video-channels.js'

export const STUDIO_UNIFIED_CHANNELS = [
  {
    id: '2',
    label: '通道2',
    shortLabel: '2',
    provider: 'volcengine',
    providers: ['volcengine'],
    mode: 'official',
    preferenceScope: 'video-studio-ch2',
    filterScope: 'video-studio-filter',
    submitLabel: '生成视频',
    suspended: !!OFFICIAL_CHANNEL2_SUSPEND.active,
    suspendMessage: OFFICIAL_CHANNEL2_SUSPEND.message,
  },
  {
    id: '4',
    label: '通道4',
    shortLabel: '4',
    provider: 'jimeng_web',
    providers: ['jimeng_web'],
    mode: 'jimeng',
    preferenceScope: 'video-studio-ch4',
    filterScope: 'video-studio-filter',
    submitLabel: '生成视频',
    suspended: false,
  },
  {
    id: '5',
    label: '通道5',
    shortLabel: '5',
    provider: 'xyq_web',
    providers: ['xyq_web'],
    mode: 'xyq',
    preferenceScope: 'video-studio-ch5',
    filterScope: 'video-studio-filter',
    submitLabel: '生成视频',
    suspended: false,
  },
  {
    id: '10',
    label: '通道10',
    shortLabel: '10',
    provider: 'spark_hub',
    providers: ['spark_hub'],
    mode: 'spark_hub',
    preferenceScope: 'video-studio-ch10',
    filterScope: 'video-studio-filter',
    submitLabel: '生成视频',
    suspended: false,
  },
]

export const STUDIO_UNIFIED_DEFAULT_CHANNEL = '4'

/** 历史列表：按来源通道筛选（不含通道12 comfy_h3） */
export const STUDIO_HISTORY_CHANNEL_FILTERS = [
  { id: '1', label: '通道1', providers: ['chengmeng', 'minimax', 'vidu', 'ali'] },
  { id: '2', label: '通道2', providers: ['volcengine'] },
  { id: '3', label: '通道3', providers: ['aistarslab'] },
  { id: '4', label: '通道4', providers: ['jimeng_web'] },
  { id: '5', label: '通道5', providers: ['xyq_web'] },
  { id: '5-training', label: '通道5培训', providers: ['doubao_training'] },
  { id: '6', label: '通道6', providers: ['aigccc'] },
  { id: '7', label: '通道7', providers: ['coze_web'] },
  { id: '8', label: '通道8', providers: ['funshion_web'] },
  { id: '9', label: '通道9', providers: ['xingyuemeng_web'] },
  { id: '10', label: '通道10', providers: ['spark_hub'] },
  { id: '11', label: '通道11', providers: ['blobdraw'] },
  { id: 'grok', label: 'Grok', providers: ['geeknow'] },
]

/** 「全部通道」显式列出的 provider（刻意不含 comfy_h3 / 通道12） */
export const STUDIO_HISTORY_ALL_PROVIDERS = STUDIO_HISTORY_CHANNEL_FILTERS
  .flatMap((item) => (Array.isArray(item.providers) ? item.providers : []))

STUDIO_HISTORY_CHANNEL_FILTERS.unshift({
  id: 'all',
  label: '全部通道',
  providers: STUDIO_HISTORY_ALL_PROVIDERS,
})

export function getStudioUnifiedChannel(id) {
  const key = String(id || '')
  return STUDIO_UNIFIED_CHANNELS.find(item => item.id === key)
    || STUDIO_UNIFIED_CHANNELS.find(item => item.id === STUDIO_UNIFIED_DEFAULT_CHANNEL)
    || STUDIO_UNIFIED_CHANNELS[0]
}

export function getStudioHistoryChannelFilter(id) {
  const key = String(id || 'all')
  return STUDIO_HISTORY_CHANNEL_FILTERS.find(item => item.id === key)
    || STUDIO_HISTORY_CHANNEL_FILTERS[0]
}

export function studioUnifiedProviders() {
  return STUDIO_UNIFIED_CHANNELS.map(item => item.provider)
}
