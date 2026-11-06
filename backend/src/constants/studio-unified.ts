/** 生成视频(新)：管理员可切换的上游通道（用户页不可切换） */

export const STUDIO_UNIFIED_UPSTREAM_META_KEY = 'studio_unified_upstream_channel'

export const STUDIO_UNIFIED_UPSTREAM_CHANNEL_IDS = ['2', '4', '5', '10'] as const

export type StudioUnifiedUpstreamChannelId =
  (typeof STUDIO_UNIFIED_UPSTREAM_CHANNEL_IDS)[number]

export const STUDIO_UNIFIED_DEFAULT_UPSTREAM: StudioUnifiedUpstreamChannelId = '4'

export const STUDIO_UNIFIED_UPSTREAM_CHANNELS: ReadonlyArray<{
  id: StudioUnifiedUpstreamChannelId
  label: string
  provider: string
  mode: 'official' | 'jimeng' | 'xyq' | 'spark_hub'
}> = [
  { id: '2', label: '通道2', provider: 'volcengine', mode: 'official' },
  { id: '4', label: '通道4', provider: 'jimeng_web', mode: 'jimeng' },
  { id: '5', label: '通道5', provider: 'xyq_web', mode: 'xyq' },
  { id: '10', label: '通道10', provider: 'spark_hub', mode: 'spark_hub' },
]

export function isStudioUnifiedUpstreamChannelId(
  value: unknown,
): value is StudioUnifiedUpstreamChannelId {
  return STUDIO_UNIFIED_UPSTREAM_CHANNEL_IDS.includes(String(value || '') as StudioUnifiedUpstreamChannelId)
}

export function resolveStudioUnifiedUpstreamChannelId(
  raw?: string | null,
): StudioUnifiedUpstreamChannelId {
  const key = String(raw || '').trim()
  if (isStudioUnifiedUpstreamChannelId(key)) return key
  return STUDIO_UNIFIED_DEFAULT_UPSTREAM
}

export function getStudioUnifiedUpstreamChannelMeta(id?: string | null) {
  const resolved = resolveStudioUnifiedUpstreamChannelId(id)
  return (
    STUDIO_UNIFIED_UPSTREAM_CHANNELS.find(item => item.id === resolved)
    || STUDIO_UNIFIED_UPSTREAM_CHANNELS.find(item => item.id === STUDIO_UNIFIED_DEFAULT_UPSTREAM)!
  )
}
