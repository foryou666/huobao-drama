/** 前端入口来源（无限画布 / 工作台等） */

export const CLIENT_SOURCE_INFINITE_CANVAS = 'infinite_canvas'

export function resolveClientSource(body: Record<string, unknown> | null | undefined): string | null {
  if (!body || typeof body !== 'object') return null
  const raw = body.client_source ?? body.clientSource ?? body.source
  const value = String(raw || '').trim().toLowerCase()
  if (!value) return null
  if (value === 'infinite_canvas' || value === 'infinite-canvas' || value === 'canvas') {
    return CLIENT_SOURCE_INFINITE_CANVAS
  }
  return value
}

export function isInfiniteCanvasClient(body: Record<string, unknown> | null | undefined): boolean {
  return resolveClientSource(body) === CLIENT_SOURCE_INFINITE_CANVAS
}

export function clientSourceLabel(source: string | null | undefined): string | null {
  if (!source) return null
  if (source === CLIENT_SOURCE_INFINITE_CANVAS) return '无限画布'
  return null
}
