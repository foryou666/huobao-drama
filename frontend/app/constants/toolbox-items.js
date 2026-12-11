/** 公开用户「全部工具」可见项（不含价格表） */
const PUBLIC_TOOLBOX_KEYS = new Set([
  '/wedding-film',
  'infinite-canvas',
  '/tts/runninghub',
  '/tts/runninghub-ref',
  '/music',
  '/music/suno',
  '/video-upscale',
  '/subtitle-erase',
  '/tools/viral-remake',
  '/script-assistant',
  '/ip-library',
])

/** 全员下线：一键出片 / 解说工作流 / 编剧大师 */
const HIDDEN_TOOLBOX_PATHS = new Set([
  '/auto-produce',
  '/narration',
  '/script-master',
])

/** 全部工具是否展示「价格表」（先隐藏，需要时改 true） */
export const TOOLBOX_SHOW_PRICING = false

/** 顶部「全部工具」下拉菜单项 */
export function buildToolboxNavItems(opts = {}) {
  const items = [
    ...(TOOLBOX_SHOW_PRICING
      ? [{ to: '/pricing', label: '价格表' }]
      : []),
    { to: '/wedding-film', label: '婚礼微电影' },
    { to: '/ip-library', label: '剧本工场' },
    {
      to: '/tools/viral-remake',
      label: '一键复刻视频',
    },
    {
      // 按钮硬跳（见 layout openInfiniteCanvasHard），不走 NuxtLink
      action: 'infinite-canvas',
      label: '无限画布',
    },
    {
      to: '/tts/runninghub',
      label: '旁白配音',
    },
    {
      to: '/tts/runninghub-ref',
      label: '旁白配音(参考音色)',
    },
    {
      to: '/music',
      label: '音乐生成通道一(Flow)',
    },
    {
      to: '/music/suno',
      label: '音乐生成通道二(Suno)',
    },
    {
      to: '/video-upscale',
      label: '视频高清',
    },
    {
      to: '/subtitle-erase',
      label: '去字幕',
    },
    {
      to: '/director',
      label: '3D 导演台',
    },
    {
      to: '/script-assistant',
      label: '剧本助手',
    },
  ]
  if (opts.canUseReview) {
    items.unshift({
      to: '/review',
      label: '在线审片',
    })
  }
  const visible = items.filter((item) => !item.to || !HIDDEN_TOOLBOX_PATHS.has(item.to))
  if (opts.studioOnly && !opts.isAdmin) {
    return visible.filter((item) => {
      if (item.action === 'infinite-canvas') return PUBLIC_TOOLBOX_KEYS.has('infinite-canvas')
      return item.to && PUBLIC_TOOLBOX_KEYS.has(item.to)
    })
  }
  return visible
}
