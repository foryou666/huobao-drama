/** APIMart Suno 配乐生成 */

export const APIMART_SUNO_PROVIDER = 'apimart'
export const APIMART_SUNO_MODEL = 'suno'

/** 上游已下线 v5.5 及更早；现仅支持 v6 系列 */
export const APIMART_SUNO_VERSIONS = [
  'v6',
  'v6-wild',
  'v6-mini',
] as const

export type ApimartSunoVersion = typeof APIMART_SUNO_VERSIONS[number]

export const APIMART_SUNO_DEFAULT_VERSION: ApimartSunoVersion = 'v6'

export const APIMART_SUNO_VERSION_LABELS: Record<ApimartSunoVersion, string> = {
  v6: 'Suno v6（推荐）',
  'v6-wild': 'Suno v6 Wild',
  'v6-mini': 'Suno v6 Mini',
}

/** 旧版映射到 v6，避免前端/历史记录仍传 v5.5 被上游拒 */
const LEGACY_SUNO_VERSION_MAP: Record<string, ApimartSunoVersion> = {
  'v3.5': 'v6',
  v4: 'v6',
  'v4.5': 'v6',
  'v4.5+': 'v6',
  'v4.5-all': 'v6',
  v5: 'v6',
  'v5.5': 'v6',
}

export function normalizeApimartSunoVersion(raw?: string | null): ApimartSunoVersion {
  const value = String(raw || '').trim()
  if ((APIMART_SUNO_VERSIONS as readonly string[]).includes(value)) {
    return value as ApimartSunoVersion
  }
  if (LEGACY_SUNO_VERSION_MAP[value]) return LEGACY_SUNO_VERSION_MAP[value]
  return APIMART_SUNO_DEFAULT_VERSION
}
