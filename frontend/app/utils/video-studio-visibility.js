export const VIDEO_STUDIO_HIDDEN_STYLE_MARKS = ['viral_remake', 'wedding_film', 'enterprise_promo']

export function videoStyleHiddenFromStudio(style, imageUrl) {
  const raw = String(style || '')
  if (VIDEO_STUDIO_HIDDEN_STYLE_MARKS.some((mark) => raw.includes(mark))) return true
  const image = String(imageUrl || '')
  return image.includes('viral-remake') || image.includes('wedding-film') || image.includes('enterprise-promo')
}
