/**
 * 指定用户可访问的视频通道（自定义勾选）。
 * 无配置时返回 null → 沿用 access_tier（public / full），不影响存量用户。
 */
import { getAppMeta, setAppMeta } from '../db/index.js'

export const USER_ENABLED_VIDEO_CHANNELS_META_KEY = 'user_enabled_video_channels_v1'

/** 后台可勾选的通道（与当前 VIDEO_NAV_LIMITED 对齐） */
export const VIDEO_CHANNEL_ACCESS_OPTIONS = [
  { id: 'studio', path: '/videos/studio', label: '生成视频(新)' },
  { id: 'happywan', path: '/videos/happywan', label: 'HappyWan' },
  { id: 'special', path: '/videos/special', label: '活动通道' },
  { id: 'jimeng-new', path: '/videos/jimeng-new', label: '通道4新' },
  { id: 'xyq', path: '/videos/xyq', label: '通道5' },
  { id: 'funshion-new', path: '/videos/funshion-new', label: '通道8新' },
  { id: 'xingyuemeng', path: '/videos/xingyuemeng', label: '通道9' },
  { id: 'spark-hub', path: '/videos/channel-10', label: '通道10' },
  { id: 'spark-hub-new', path: '/videos/channel-10-new', label: '通道10新' },
  { id: 'blobdraw', path: '/videos/channel-11', label: '通道11' },
  { id: 'comfy-h3', path: '/videos/channel-12', label: '通道12' },
] as const

export type VideoChannelAccessId = (typeof VIDEO_CHANNEL_ACCESS_OPTIONS)[number]['id']

const ID_SET = new Set<string>(VIDEO_CHANNEL_ACCESS_OPTIONS.map((o) => o.id))
const PATH_BY_ID = new Map<string, string>(
  VIDEO_CHANNEL_ACCESS_OPTIONS.map((o) => [o.id, o.path]),
)
const ID_BY_PATH = new Map<string, VideoChannelAccessId>(
  VIDEO_CHANNEL_ACCESS_OPTIONS.map((o) => [o.path, o.id]),
)

export type UserEnabledVideoChannelsMap = Record<string, VideoChannelAccessId[]>

function readStore(): UserEnabledVideoChannelsMap {
  try {
    const raw = getAppMeta(USER_ENABLED_VIDEO_CHANNELS_META_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as UserEnabledVideoChannelsMap
  } catch {
    return {}
  }
}

function writeStore(store: UserEnabledVideoChannelsMap) {
  setAppMeta(USER_ENABLED_VIDEO_CHANNELS_META_KEY, JSON.stringify(store))
}

export function isVideoChannelAccessId(raw: unknown): raw is VideoChannelAccessId {
  return ID_SET.has(String(raw || '').trim())
}

export function normalizeVideoChannelAccessIds(raw: unknown): VideoChannelAccessId[] {
  if (!Array.isArray(raw)) return []
  const out: VideoChannelAccessId[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    const id = String(item || '').trim()
    if (!isVideoChannelAccessId(id) || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

/** null = 未自定义，沿用 access_tier */
export function getUserEnabledVideoChannels(userId: number): VideoChannelAccessId[] | null {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) return null
  const entry = readStore()[String(uid)]
  if (entry == null) return null
  return normalizeVideoChannelAccessIds(entry)
}

/**
 * channels=null / undefined → 清除自定义（回退档位）
 * channels=[] → 不允许任何通道（极少用；保存时建议至少勾选一项）
 */
export function setUserEnabledVideoChannels(
  userId: number,
  channels: unknown,
): VideoChannelAccessId[] | null {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) throw new Error('无效用户')
  const store = readStore()
  const key = String(uid)

  if (channels == null) {
    delete store[key]
    writeStore(store)
    return null
  }

  const next = normalizeVideoChannelAccessIds(channels)
  store[key] = next
  writeStore(store)
  return next
}

export function videoChannelIdsToPaths(ids: VideoChannelAccessId[] | null | undefined): string[] | null {
  if (ids == null) return null
  const out: string[] = []
  for (const id of ids) {
    const p = PATH_BY_ID.get(id)
    if (p) out.push(p)
  }
  return out
}

export function pathToVideoChannelAccessId(path: string): VideoChannelAccessId | null {
  const clean = String(path || '').split('?')[0].replace(/\/+$/, '') || '/'
  const direct = ID_BY_PATH.get(clean)
  if (direct) return direct
  // 子路径：/videos/studio/foo → studio
  for (const opt of VIDEO_CHANNEL_ACCESS_OPTIONS) {
    if (clean === opt.path || clean.startsWith(`${opt.path}/`)) return opt.id
  }
  return null
}

export function isPathAllowedByEnabledChannels(
  path: string,
  enabled: VideoChannelAccessId[] | null,
): boolean | null {
  // null = 未自定义，调用方走旧逻辑
  if (enabled == null) return null
  const id = pathToVideoChannelAccessId(path)
  if (!id) return false
  return enabled.includes(id)
}

/** 仅「生成视频(新)」时与公开档位一致 */
export function isStudioOnlyEnabledChannels(enabled: VideoChannelAccessId[] | null): boolean | null {
  if (enabled == null) return null
  return enabled.length === 1 && enabled[0] === 'studio'
}
