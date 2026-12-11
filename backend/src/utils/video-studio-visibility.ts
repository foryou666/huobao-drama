/** 企业微短剧、婚礼微电影、一键复刻不进「生成视频」列表。标记可以附在即梦 session style 后面。 */

export const VIDEO_STUDIO_HIDDEN_STYLE_MARKS = ['viral_remake', 'wedding_film', 'enterprise_promo'] as const

export type VideoStudioHideMark = (typeof VIDEO_STUDIO_HIDDEN_STYLE_MARKS)[number]

export function videoStyleHiddenFromStudio(style?: string | null, imageUrl?: string | null): boolean {
  const raw = String(style || '')
  if (VIDEO_STUDIO_HIDDEN_STYLE_MARKS.some((mark) => raw.includes(mark))) return true
  const image = String(imageUrl || '')
  return image.includes('viral-remake') || image.includes('wedding-film') || image.includes('enterprise-promo')
}

export function appendVideoStudioHideMark(style: string | null | undefined, mark?: string | null): string | null {
  const tag = String(mark || '').trim()
  const base = String(style || '').trim()
  if (!tag) return base || null
  if (!base) return tag
  if (base.split('|').includes(tag)) return base
  return `${base}|${tag}`
}
