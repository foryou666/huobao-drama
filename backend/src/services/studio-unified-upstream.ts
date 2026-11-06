import { getAppMeta, setAppMeta } from '../db/index.js'
import {
  STUDIO_UNIFIED_UPSTREAM_CHANNELS,
  STUDIO_UNIFIED_UPSTREAM_META_KEY,
  getStudioUnifiedUpstreamChannelMeta,
  isStudioUnifiedUpstreamChannelId,
  resolveStudioUnifiedUpstreamChannelId,
  type StudioUnifiedUpstreamChannelId,
} from '../constants/studio-unified.js'

export function getStudioUnifiedUpstreamChannelId(): StudioUnifiedUpstreamChannelId {
  migrateStudioUnifiedDefaultToChannel4IfNeeded()
  return resolveStudioUnifiedUpstreamChannelId(getAppMeta(STUDIO_UNIFIED_UPSTREAM_META_KEY))
}

/** 产品默认从通道10改为通道4：仅当库中仍是旧默认/未配置时迁移，不覆盖管理员已选的 2/5 */
function migrateStudioUnifiedDefaultToChannel4IfNeeded() {
  if (getAppMeta('studio_unified_default_ch4_migrated')) return
  const current = getAppMeta(STUDIO_UNIFIED_UPSTREAM_META_KEY)
  if (!current || current === '10') {
    setAppMeta(STUDIO_UNIFIED_UPSTREAM_META_KEY, '4')
  }
  setAppMeta('studio_unified_default_ch4_migrated', new Date().toISOString())
}

export function getStudioUnifiedUpstreamChannel() {
  return getStudioUnifiedUpstreamChannelMeta(getStudioUnifiedUpstreamChannelId())
}

export function setStudioUnifiedUpstreamChannelId(raw: unknown) {
  const id = String(raw || '').trim()
  if (!isStudioUnifiedUpstreamChannelId(id)) {
    throw new Error('仅支持切换到通道 2 / 4 / 5 / 10')
  }
  setAppMeta(STUDIO_UNIFIED_UPSTREAM_META_KEY, id)
  return getStudioUnifiedUpstreamChannelMeta(id)
}

export function listStudioUnifiedUpstreamChannels() {
  const activeId = getStudioUnifiedUpstreamChannelId()
  return STUDIO_UNIFIED_UPSTREAM_CHANNELS.map(item => ({
    ...item,
    active: item.id === activeId,
  }))
}

export function getStudioUnifiedOptionsPayload() {
  const active = getStudioUnifiedUpstreamChannel()
  return {
    upstream_channel: active.id,
    upstream_label: active.label,
    upstream_provider: active.provider,
    upstream_mode: active.mode,
    channels: listStudioUnifiedUpstreamChannels(),
  }
}
