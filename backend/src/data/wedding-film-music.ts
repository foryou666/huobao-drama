/**
 * 婚礼微电影配乐：无 / 和原片一样 / AI 生成相似曲调 / 内置曲库。
 * 原片音乐与内置曲库离线准备，线上只做裁剪混音。
 */

export const WEDDING_MUSIC_MODES = ['none', 'original', 'ai', 'library'] as const
export type WeddingMusicMode = (typeof WEDDING_MUSIC_MODES)[number]

export const WEDDING_MUSIC_MODE_LABELS: Record<WeddingMusicMode, string> = {
  none: '无背景音乐',
  original: '和原片背景音乐一样',
  ai: 'AI 自动生成类似曲调',
  library: '选择内置背景音乐',
}

export function normalizeWeddingMusicMode(raw: unknown): WeddingMusicMode {
  const value = String(raw || '').trim().toLowerCase()
  return (WEDDING_MUSIC_MODES as readonly string[]).includes(value) ? value as WeddingMusicMode : 'none'
}

export interface WeddingMusicTrack {
  id: string
  label: string
  mood: string
  /** data/static 下的相对路径 */
  path: string
}

/** 文件由 backend/scripts/generate-wedding-music-library.ts 在服务器上一次性生成 */
export const WEDDING_MUSIC_LIBRARY: WeddingMusicTrack[] = [
  { id: 'guofeng-pipa', label: '古风 · 琵琶古筝', mood: '温柔深情，适合前世相遇', path: 'static/wedding-film/music/guofeng-pipa.mp3' },
  { id: 'zhongshi-xiqing', label: '中式 · 喜庆', mood: '笛笙扬琴，适合拜堂红妆', path: 'static/wedding-film/music/zhongshi-xiqing.mp3' },
  { id: 'minguo-jazz', label: '民国 · 老上海爵士', mood: '复古浪漫，留声机质感', path: 'static/wedding-film/music/minguo-jazz.mp3' },
  { id: 'modern-piano', label: '现代 · 钢琴弦乐', mood: '温暖感动，渐入高潮', path: 'static/wedding-film/music/modern-piano.mp3' },
  { id: 'epic-strings', label: '史诗 · 宏大弦乐', mood: '宿命轮回，情绪饱满', path: 'static/wedding-film/music/epic-strings.mp3' },
  { id: 'folk-guitar', label: '民谣 · 木吉他', mood: '阳光甜蜜，户外婚礼', path: 'static/wedding-film/music/folk-guitar.mp3' },
]

export function getWeddingMusicTrack(id: unknown) {
  const key = String(id || '').trim()
  return WEDDING_MUSIC_LIBRARY.find((track) => track.id === key) || null
}

/** AI 作曲提示：按样片气质写，只要纯音乐，不模仿任何具体歌曲 */
const SKILL_MUSIC_PROMPTS: Record<string, string> = {
  aigc: '古风婚礼纯音乐，古筝与箫，红烛喜堂，温柔而庄重',
  mv: '民国风婚礼纯音乐，钢琴与小提琴，复古浪漫，门廊光影',
  yuan: '水墨古风纯音乐，古琴与弦乐，宫城长卷，宿命感',
  wei: '现代电影感纯音乐，钢琴与弦乐，落日江面，深情收束',
  chang: '中式婚礼纯音乐，笛子与弦乐，穿越千年后喜堂重逢',
  'dy-jiaying': '古风婚礼纯音乐，琵琶与古筝，揭盖头的心动瞬间',
  'dy-caomei': '中式婚礼纯音乐，凤冠霞帔，古筝与弦乐，电影感',
  'dy-wuli': '古风宿命感纯音乐，箫与古琴，三生三世',
  'dy-yufei': '现代婚礼纯音乐，钢琴与弦乐，温暖感动',
  'dy-xman': '史诗电影感纯音乐，弦乐与无词合唱，跨越时代的爱情',
  'dy-lengfeng': '古风婚礼纯音乐，古筝与弦乐，三生三世，深情',
  'dy-pingwanzi': '宋韵古风婚礼纯音乐，古琴与笛，雅致温婉',
}

export function weddingSkillMusicPrompt(skillId: string) {
  const base = SKILL_MUSIC_PROMPTS[skillId] || '婚礼纯音乐，钢琴与弦乐，温暖深情，电影感'
  return `${base}。纯器乐，无人声，不要模仿任何现有歌曲。`
}

export const WEDDING_MUSIC_DISCLAIMER_VERSION = '2026-11-06'

export const WEDDING_MUSIC_DISCLAIMER = [
  '「和原片背景音乐一样」使用的是样片原作者作品里的音乐，版权归原权利人所有，本平台没有取得任何授权。',
  '内置背景音乐和 AI 生成的音乐，本平台不保证其版权归属，也不保证可以商用。',
  '成片里的音乐仅限个人留念。不得用于商业用途；公开发布到抖音、视频号等平台前，请自行取得音乐授权，或选择「无背景音乐」后自行配乐。',
  '因成片中的音乐引起的任何版权纠纷、索赔、平台静音、限流或下架，全部由您本人承担，本平台不承担任何责任。',
]
