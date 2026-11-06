/**
 * 训练营第9天 · 复刻爆款练习包（管理员实操 4 条，学员一键预填）
 */
export type RemakeCoursePack = {
  id: string
  title: string
  summary: string
  /** 参考原片（static/...） */
  source_path: string
  /** 抖音原片分享链（学员可复制对照） */
  douyin_url?: string | null
  /** 参考图 */
  images: Array<{ path: string; label: string }>
  /** 用户补充说明（预填到复刻页） */
  user_note: string
  /** 可选：示范成片（已完成的管理员成片） */
  demo_result_path?: string | null
  duration_sec?: number
}

/** 相对 STORAGE_ROOT / 站点 static 的路径 */
export const VIRAL_REMAKE_COURSE_PACKS: RemakeCoursePack[] = [
  {
    id: 'd9_1',
    title: '练习1 · 单人换角',
    summary: '一张参考图替换主角，跟准原片运镜。',
    source_path: 'static/course/day9/pack1/source.mp4',
    douyin_url: 'https://v.douyin.com/hVCHELtj918/',
    images: [
      { path: 'static/course/day9/pack1/img1.png', label: '替换主角' },
    ],
    user_note: '用@图片1替换视频中的主角；严格跟随原片镜头运动与节奏；画面不要任何文字、字幕。',
    demo_result_path: 'static/course/day9/pack1/demo.mp4',
    duration_sec: 10,
  },
  {
    id: 'd9_2',
    title: '练习2 · 换人+换产品+改台词',
    summary: '女生与手中产品各一张参考图；改口播台词。',
    source_path: 'static/course/day9/pack2/source.mp4',
    douyin_url: 'https://v.douyin.com/jfgJySvkgNI/',
    images: [
      { path: 'static/course/day9/pack2/img1.png', label: '替换女生' },
      { path: 'static/course/day9/pack2/img2.png', label: '替换手中产品' },
    ],
    user_note:
      '@图片1 替换视频中的女生 @图片2 替换视频中女生手中的产品，视频中不要任何文字、字幕。 台词换为：什么！雨伞全部9块9！错过后悔~ 快来直播间看看吧。',
    demo_result_path: 'static/course/day9/pack2/demo.mp4',
    duration_sec: 9,
  },
  {
    id: 'd9_3',
    title: '练习3 · 单人换角（短片）',
    summary: '另一条短片：一张图替换主角，巩固跟镜换人。',
    source_path: 'static/course/day9/pack3/source.mp4',
    douyin_url: 'https://v.douyin.com/csBry95xypE/',
    images: [
      { path: 'static/course/day9/pack3/img1.png', label: '替换主角' },
    ],
    user_note: '用@图片1替换视频中的主角；严格跟随原片镜头运动与节奏；画面不要任何文字、字幕。',
    demo_result_path: 'static/course/day9/pack3/demo.mp4',
    duration_sec: 7,
  },
  {
    id: 'd9_4',
    title: '练习4 · 换人+换背景',
    summary: '人物与背景各一张参考图；去掉原片文字（原片超15秒已截前15秒）。',
    source_path: 'static/course/day9/pack4/source.mp4',
    douyin_url: 'https://v.douyin.com/_w9lTP5I8KE/',
    images: [
      { path: 'static/course/day9/pack4/img1.png', label: '替换女生' },
      { path: 'static/course/day9/pack4/img2.png', label: '替换背景' },
    ],
    user_note: '@图片1 替换视频中女生，@图片2 替换视频中的背景。 去除视频中文字。',
    demo_result_path: 'static/course/day9/pack4/demo.mp4',
    duration_sec: 15,
  },
]

export function getViralRemakeCoursePack(id: string): RemakeCoursePack | undefined {
  return VIRAL_REMAKE_COURSE_PACKS.find((p) => p.id === String(id || '').trim())
}
