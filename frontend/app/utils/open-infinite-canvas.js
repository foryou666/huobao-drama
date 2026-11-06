/**
 * 整页离开 Nuxt。
 * 先落到短剧 dist 里的真实静态文件 /go-canvas.html（不会被 Vue Router 吃掉），
 * 再由该页 location.replace 到 nginx 静态无限画布（hash 路由）。
 */
export const INFINITE_CANVAS_GATE = '/go-canvas.html'
export const INFINITE_CANVAS_ENTRY = '/infinite-canvas/#/canvas'

/**
 * @param {{ importEpisodeId?: number|string }} [opts]
 */
export function openInfiniteCanvasHard(opts = {}) {
  if (typeof window === 'undefined') return

  // 已在静态无限画布内：勿再绕回 Nuxt / go-canvas，否则会刷新环
  const path = window.location.pathname || ''
  if (path === '/infinite-canvas' || path.startsWith('/infinite-canvas/')) {
    const ep = opts.importEpisodeId ?? opts.import_episode
    let hash = '#/canvas'
    if (ep != null && String(ep).trim()) {
      // _t 强制每次从分集页进入都重新导入（否则同 hash 不会刷新）
      hash += `?import_episode=${encodeURIComponent(String(ep).trim())}&_t=${Date.now()}`
    }
    window.location.replace(`/infinite-canvas/${hash}`)
    return
  }

  try {
    sessionStorage.removeItem('__ic_soft_bounce')
  } catch {
    /* ignore */
  }

  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister())
      })
    }
  } catch {
    /* ignore */
  }

  const url = new URL(INFINITE_CANVAS_GATE, window.location.origin)
  const ep = opts.importEpisodeId ?? opts.import_episode
  if (ep != null && String(ep).trim()) {
    url.searchParams.set('import_episode', String(ep).trim())
    url.searchParams.set('_t', String(Date.now()))
  }
  window.location.replace(url.href)
}

/** 打开无限画布并导入指定分集 */
export function openInfiniteCanvasWithEpisode(episodeId) {
  openInfiniteCanvasHard({ importEpisodeId: episodeId })
}
