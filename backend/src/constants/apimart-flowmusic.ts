/** APIMart Flow Music（通道一） */

export const APIMART_FLOWMUSIC_PROVIDER = 'flowmusic'
export const APIMART_FLOWMUSIC_MODEL = 'flowmusic'

/** version 存 DB；空/`flowmusic` = 默认；`lyria-3.5` = Lyria 3.5 */
export const APIMART_FLOWMUSIC_VERSIONS = [
  'flowmusic',
  'lyria-3.5',
] as const

export type ApimartFlowMusicVersion = (typeof APIMART_FLOWMUSIC_VERSIONS)[number]

export const APIMART_FLOWMUSIC_DEFAULT_VERSION: ApimartFlowMusicVersion = 'flowmusic'

export const APIMART_FLOWMUSIC_VERSION_LABELS: Record<ApimartFlowMusicVersion, string> = {
  flowmusic: 'Flow Music（推荐）',
  'lyria-3.5': 'Lyria 3.5',
}

export const APIMART_FLOWMUSIC_DEFAULT_LENGTH_SEC = 60
export const APIMART_FLOWMUSIC_MIN_LENGTH_SEC = 1
export const APIMART_FLOWMUSIC_MAX_LENGTH_SEC = 240

export function normalizeApimartFlowMusicVersion(raw?: string | null): ApimartFlowMusicVersion {
  const value = String(raw || '').trim().toLowerCase()
  // 兼容旧 MiniMax model id
  if (!value || value.startsWith('music-') || value.startsWith('v')) {
    return APIMART_FLOWMUSIC_DEFAULT_VERSION
  }
  if (value === 'lyria-3.5' || value === 'lyria3.5' || value === 'lyria') {
    return 'lyria-3.5'
  }
  if ((APIMART_FLOWMUSIC_VERSIONS as readonly string[]).includes(value)) {
    return value as ApimartFlowMusicVersion
  }
  return APIMART_FLOWMUSIC_DEFAULT_VERSION
}

export function clampApimartFlowMusicLength(raw?: unknown): number {
  const n = Number(raw)
  if (!Number.isFinite(n)) return APIMART_FLOWMUSIC_DEFAULT_LENGTH_SEC
  return Math.min(
    APIMART_FLOWMUSIC_MAX_LENGTH_SEC,
    Math.max(APIMART_FLOWMUSIC_MIN_LENGTH_SEC, Math.round(n)),
  )
}

/** 通道一历史记录（曾用 MiniMax）也算本通道 */
export function isChannelOneMusicProvider(provider?: string | null): boolean {
  const p = String(provider || '').trim().toLowerCase()
  return !p || p === APIMART_FLOWMUSIC_PROVIDER || p === 'minimax'
}
