/**
 * 婚礼微电影 Skill：每条样片对应一种可生成风格。
 * 成片走通道10 参考视频复刻（新郎/新娘正脸照换脸）。
 * 样片离线预处理成 ≤15s 片段 + 逐段文字分镜（data/static/wedding-film/skills/<id>/manifest.json），
 * 下单时直接引用，不在线上切片转码。
 */

/** 单段参考视频上限（通道10 Fast） */
export const WEDDING_SKILL_SEGMENT_MAX_SEC = 15
/** 兼容旧名 */
export const WEDDING_SKILL_MAX_SEC = WEDDING_SKILL_SEGMENT_MAX_SEC
/** 整条样片最长支持（秒），超出需换更短 Skill */
export const WEDDING_SKILL_TOTAL_MAX_SEC = 300

export type WeddingSkillAspect = '9:16' | '16:9' | '21:9'

export interface WeddingFilmSkill {
  id: string
  label: string
  author: string
  summary: string
  /** frontend public/dist 下 wedding-showcase 文件名 */
  file: string
  poster: string
  aspect: WeddingSkillAspect
  tags: string[]
  /** 样片大约时长（秒），下单时会再实测 */
  duration_sec: number
}

export const WEDDING_FILM_SKILLS: WeddingFilmSkill[] = [
  {
    id: 'aigc',
    label: '红妆花烛',
    author: '站内样片',
    summary: '古装红袍喜堂气氛，适合横屏三生三世开场。',
    file: 'aigc.mp4',
    poster: 'aigc.jpg',
    aspect: '16:9',
    tags: ['古风', '横屏'],
    duration_sec: 82,
  },
  {
    id: 'mv',
    label: '民国门廊',
    author: '站内样片',
    summary: '旗袍门廊光影，偏婚礼 MV 气质。',
    file: 'hunli-mv.mp4',
    poster: 'hunli-mv.jpg',
    aspect: '16:9',
    tags: ['民国', '横屏'],
    duration_sec: 172,
  },
  {
    id: 'yuan',
    label: '宫城长卷',
    author: '站内样片',
    summary: '水墨宫城长镜头，宿命感强。',
    file: 'yuan-ding.mp4',
    poster: 'yuan-ding.jpg',
    aspect: '16:9',
    tags: ['古风', '横屏'],
    duration_sec: 289,
  },
  {
    id: 'wei',
    label: '落日江面',
    author: '站内样片',
    summary: '江面落日对望，适合收束情绪。',
    file: 'wei-dianying.mp4',
    poster: 'wei-dianying.jpg',
    aspect: '16:9',
    tags: ['现代', '横屏'],
    duration_sec: 174,
  },
  {
    id: 'chang',
    label: '喜堂烛火',
    author: '站内样片',
    summary: '穿越长河后的红烛喜堂。',
    file: 'chang-he.mp4',
    poster: 'chang-he.jpg',
    aspect: '16:9',
    tags: ['喜堂', '横屏'],
    duration_sec: 249,
  },
  {
    id: 'dy-jiaying',
    label: '嘉映 · 眼熟',
    author: '嘉映-Ai婚礼微电影',
    summary: '揭盖头红妆近景，竖屏抖音爆款节奏。',
    file: 'dy-jiaying.mp4',
    poster: 'dy-jiaying.jpg',
    aspect: '16:9',
    tags: ['抖音', '横屏', '红妆'],
    duration_sec: 17,
  },
  {
    id: 'dy-caomei',
    label: '草莓软糖 · 婚前',
    author: '草莓软糖',
    summary: '凤冠霞帔婚前微电影，电影感强。',
    file: 'dy-caomei.mp4',
    poster: 'dy-caomei.jpg',
    aspect: '16:9',
    tags: ['抖音', '横屏', '凤冠'],
    duration_sec: 56,
  },
  {
    id: 'dy-wuli',
    label: '雾里 · 七日',
    author: '雾里-AI婚礼微电影',
    summary: '自学七天手搓三生三世，古风宿命感。',
    file: 'dy-wuli.mp4',
    poster: 'dy-wuli.jpg',
    aspect: '16:9',
    tags: ['抖音', '横屏', '古风'],
    duration_sec: 50,
  },
  {
    id: 'dy-yufei',
    label: '域飞 · 成片',
    author: '域飞-Oui.Bo',
    summary: '给自己做的 AI 婚礼成片参考。',
    file: 'dy-yufei.mp4',
    poster: 'dy-yufei.jpg',
    aspect: '16:9',
    tags: ['抖音', '横屏'],
    duration_sec: 181,
  },
  {
    id: 'dy-xman',
    label: 'Xman · 四风格',
    author: 'Xman王',
    summary: '四种电影风格拼成一部婚礼短片。',
    file: 'dy-xman.mp4',
    poster: 'dy-xman.jpg',
    aspect: '21:9',
    tags: ['抖音', '宽银幕', '多风格'],
    duration_sec: 188,
  },
  {
    id: 'dy-lengfeng',
    label: '冷风 · 三生',
    author: '冷风',
    summary: '2.5 模型三生三世，成本感强、镜头干净。',
    file: 'dy-lengfeng.mp4',
    poster: 'dy-lengfeng.jpg',
    aspect: '16:9',
    tags: ['抖音', '横屏'],
    duration_sec: 26,
  },
  {
    id: 'dy-pingwanzi',
    label: '平丸子 · 宋韵',
    author: '魔法师平丸子',
    summary: '宋韵婚礼短片，六生六世大宋成婚。',
    file: 'dy-pingwanzi.mp4',
    poster: 'dy-pingwanzi.jpg',
    aspect: '16:9',
    tags: ['抖音', '横屏', '宋韵'],
    duration_sec: 66,
  },
]

export type WeddingSkillWindow = {
  index: number
  start_sec: number
  duration_sec: number
}

/** 把样片按 ≤15s 切段；末段不足 4 秒并入上一段 */
export function planWeddingSkillWindows(
  totalSec: number,
  segmentMaxSec = WEDDING_SKILL_SEGMENT_MAX_SEC,
): WeddingSkillWindow[] {
  const total = Math.max(0, Number(totalSec) || 0)
  if (!(total > 0)) return []
  const maxSeg = Math.max(4, Math.min(15, Math.round(segmentMaxSec) || 15))
  const minKeep = 4
  if (total <= maxSeg + 0.05) {
    return [{ index: 1, start_sec: 0, duration_sec: total }]
  }
  const windows: Array<{ start_sec: number; duration_sec: number }> = []
  let start = 0
  while (start < total - 0.05) {
    const remain = total - start
    if (remain <= maxSeg + 0.05) {
      if (remain < minKeep && windows.length) {
        const last = windows[windows.length - 1]
        // 并入上一段时也不能超过单段上限，否则上游挂参考视频会失败
        if (last.duration_sec + remain <= maxSeg + 0.05) {
          last.duration_sec += remain
        } else {
          windows.push({ start_sec: start, duration_sec: remain })
        }
      } else {
        windows.push({ start_sec: start, duration_sec: remain })
      }
      break
    }
    windows.push({ start_sec: start, duration_sec: maxSeg })
    start += maxSeg
  }
  return windows.map((item, index) => ({
    index: index + 1,
    start_sec: Math.round(item.start_sec * 10) / 10,
    duration_sec: Math.round(item.duration_sec * 10) / 10,
  }))
}

export function encodeWeddingSkillSeg(startSec: number, durationSec: number) {
  return `seg:${startSec}:${durationSec}`
}

export function parseWeddingSkillSeg(raw: string | null | undefined) {
  const m = String(raw || '').trim().match(/^seg:([0-9.]+):([0-9.]+)$/)
  if (!m) return null
  const start = Number(m[1])
  const duration = Number(m[2])
  if (!(start >= 0) || !(duration > 0)) return null
  return { start_sec: start, duration_sec: duration }
}

export function getWeddingFilmSkill(id: string) {
  return WEDDING_FILM_SKILLS.find((item) => item.id === String(id || '').trim()) || null
}

export function weddingSkillPosterUrl(skill: WeddingFilmSkill) {
  return `/wedding-showcase/${skill.poster}`
}

export function weddingSkillVideoUrl(skill: WeddingFilmSkill) {
  return `/wedding-showcase/${skill.file}`
}

export function buildWeddingSkillPrompt(segmentPrompt?: string | null) {
  const storyboard = String(segmentPrompt || '').trim()
  return [
    '严格跟随@视频1的镜头运动、节奏、构图、场景与人物动作，不要改写原片分镜顺序。',
    '用@图片1替换画面中的新郎/男主正脸，用@图片2替换新娘/女主正脸；五官与参考图为同一人，只允许换脸，不要换成别人。',
    '保留原片服装、发型、时代与光影；人物可轻微表情，不要夸张口型对白。',
    storyboard ? `本段分镜（新郎=@图片1，新娘=@图片2）：${storyboard}` : '',
    '不要字幕，不要水印，不要花字，不要额外旁白字幕条。',
  ].join('')
}
