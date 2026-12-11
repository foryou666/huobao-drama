/**
 * 用户可见文案：Seedance → S（如 Seedance 2.0 Fast VIP → S 2.0 Fast VIP）
 * 不改动内部 model id / API 字段。
 * 硬规则：永远不要把上游真实型号（doubao_seedance_* 等）直接或「半脱敏」露给用户。
 */

const SAFE_FALLBACK_LABEL = '视频模型'

/** 内部 id → 对外展示名（宁可多映射，不可回退到 id） */
const PUBLIC_VIDEO_MODEL_LABELS = {
  doubao_seedance_2: 'S 2.0',
  doubao_seedance_2_fast: 'S 2.0 Fast',
  doubao_seedance_2_mini: 'S 2.0 Mini',
  doubao_seedance_2_5: 'S 2.5',
  'seedance-2.0': 'S 2.0',
  'seedance-2.0-fast': 'S 2.0 Fast',
  'seedance-2.5': 'S 2.5',
  mini: 'S 2.0 fast',
  pro: 'S 2.0满血',
  'wan3.0-video': 's2.5 ww',
  'wan-3.0-video': 's2.5 ww',
  'minimax-hailuo-3': 'H3',
  'minimax-h3-wudou': 'minimax-h3 wudou',
  'minimax-h3 wudou': 'minimax-h3 wudou',
}

/** 是否像会泄露给用户的上游/内部型号 */
export function isLeakedUpstreamModelText(text) {
  const s = String(text || '').trim()
  if (!s) return false
  if (/doubao[_-]/i.test(s)) return true
  if (/gpt-image-|high_aes_|jimeng_|blobdraw|iblob|spark[_-]?hub|wan3\.0-video|minimax-hailuo|comfy_/i.test(s)) return true
  if (/^video\.generate\./i.test(s)) return true
  // 纯 snake_case 技术 id（含半脱敏后的 doubao_S_2）
  if (/^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/i.test(s)) return true
  return false
}

function stripResolutionSuffix(text) {
  return String(text || '')
    .replace(/\s*·?\s*480\s*[Pp]\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function lookupPublicLabel(modelId) {
  const key = String(modelId || '').trim()
  if (!key) return ''
  if (PUBLIC_VIDEO_MODEL_LABELS[key]) return PUBLIC_VIDEO_MODEL_LABELS[key]
  const lower = key.toLowerCase()
  if (PUBLIC_VIDEO_MODEL_LABELS[lower]) return PUBLIC_VIDEO_MODEL_LABELS[lower]
  if (/wan3\.0-vt|wan-3\.0-vt/i.test(key)) return key
  if (/wan3\.0-video|(?:^|[^a-z])wan3\.0(?!-vt)|^s2\.5\s*ww$/i.test(key)) return 's2.5 ww'
  if (/doubao_seedance_2_5|seedance_2_5|seedance-2\.5(?!\s*bo)/i.test(key) && !/bo|dd|hss|mm|mw|mj|pp/i.test(key)) {
    return 'S 2.5'
  }
  if (/doubao_seedance_2_fast|seedance_2_fast|seedance-2\.0-fast/i.test(key)) return 'S 2.0 Fast'
  if (/doubao_seedance_2_mini|seedance_2_mini/i.test(key)) return 'S 2.0 Mini'
  if (/doubao_seedance_2(?!_)/i.test(key) || /^seedance[_-]?2(?:\.0)?$/i.test(key)) return 'S 2.0'
  return ''
}

/**
 * 把「Seedance」换成「S」，并保证不返回会泄露的内部 id。
 */
export function toSeedanceDisplayLabel(text) {
  const raw = String(text ?? '')
  if (!raw) return raw
  const mapped = lookupPublicLabel(raw)
  if (mapped) return mapped
  if (isLeakedUpstreamModelText(raw)) return SAFE_FALLBACK_LABEL
  const next = raw
    .replace(/seedance/gi, 'S')
    .replace(/S(?=\d)/g, 'S ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (isLeakedUpstreamModelText(next)) return SAFE_FALLBACK_LABEL
  return next
}

/**
 * 列表/标签用：永远返回可对用户展示的模型名，禁止回退到真实 id。
 * @param {string|null|undefined} modelId 内部 model
 * @param {string|null|undefined} preferredLabel API/本地已给的展示名（可空）
 */
export function publicVideoModelLabel(modelId, preferredLabel) {
  const preferred = stripResolutionSuffix(preferredLabel)
  if (preferred) {
    if (/wan3\.0/i.test(preferred) && !/wan3\.0-vt|wan-3\.0-vt/i.test(preferred)) return 's2.5 ww'
    if (isLeakedUpstreamModelText(preferred)) {
      const fromPref = lookupPublicLabel(preferred)
      if (fromPref) return fromPref
    } else {
      const shown = toSeedanceDisplayLabel(preferred)
      if (shown && !isLeakedUpstreamModelText(shown)) return shown
    }
  }
  const mapped = lookupPublicLabel(modelId)
  if (mapped) return mapped
  const rawId = String(modelId || '').trim()
  if (rawId && !isLeakedUpstreamModelText(rawId)) {
    const fromId = toSeedanceDisplayLabel(rawId)
    if (fromId && !isLeakedUpstreamModelText(fromId) && fromId !== SAFE_FALLBACK_LABEL) return fromId
  }
  return SAFE_FALLBACK_LABEL
}

/**
 * 通道3 线路标题：去掉 480P，再做 Seedance→S。
 * 例：视频-Seedance2.0-480P-推荐1 → 视频-S 2.0-推荐1
 */
export function toAistarslabChannelDisplayTitle(text) {
  const original = String(text ?? '').trim()
  if (!original) return original
  if (isLeakedUpstreamModelText(original) && !/[\u4e00-\u9fff]/.test(original)) {
    return publicVideoModelLabel(original, '')
  }
  let value = original.replace(/480\s*[Pp]/g, '')
  value = value.replace(/[-—_·]{2,}/g, '-').replace(/^[-—_·\s]+|[-—_·\s]+$/g, '')
  value = value.replace(/\s{2,}/g, ' ').trim()
  const shown = toSeedanceDisplayLabel(value || original)
  return shown || SAFE_FALLBACK_LABEL
}
