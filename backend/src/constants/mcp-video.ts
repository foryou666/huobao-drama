/**
 * MCP / Agent-IM / 抖音复刻 出片上游：与「生成视频(新)」后台切换解耦。
 * 网页统一工作室可切到通道10；MCP 仍固定通道4（即梦）。
 *
 * 硬锁：MCP 出片一律 S 2.5 Flash · 480p（忽略 Agent 传入的 model/resolution/channel）。
 */
import {
  getStudioUnifiedUpstreamChannelMeta,
  type StudioUnifiedUpstreamChannelId,
} from './studio-unified.js'
import { JIMENG_VIDEO_MODELS } from './jimeng-web.js'

export const MCP_VIDEO_UPSTREAM_CHANNEL_ID: StudioUnifiedUpstreamChannelId = '4'

/** MCP 普通出片 / 会话出片硬锁模型 */
export const MCP_LOCKED_VIDEO_MODEL = JIMENG_VIDEO_MODELS.SEEDANCE_2_5_FLASH

/** MCP 普通出片 / 会话出片硬锁分辨率（Flash 官网页缺省是 720p，必须显式写 480p） */
export const MCP_LOCKED_VIDEO_RESOLUTION = '480p' as const

export function getMcpVideoUpstreamChannel() {
  return getStudioUnifiedUpstreamChannelMeta(MCP_VIDEO_UPSTREAM_CHANNEL_ID)
}

/** 将 /videos 请求体强制改成通道4 · Flash · 480p */
export function applyMcpVideoLock(body: Record<string, unknown>): Record<string, unknown> {
  const channel = getMcpVideoUpstreamChannel()
  delete body.official
  delete body.spark_hub
  body.jimeng = true
  body.provider = channel.provider || 'jimeng_web'
  body.model = MCP_LOCKED_VIDEO_MODEL
  body.resolution = MCP_LOCKED_VIDEO_RESOLUTION
  return body
}
