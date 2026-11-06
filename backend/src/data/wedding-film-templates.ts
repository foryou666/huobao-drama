/**
 * 婚礼微电影模板。
 * 剧情是原创的多世相遇，信物是一片银杏叶。不要套用他人影视角色和情节。
 * 用户只上传新郎、新娘各一张正脸照；名字可空，空则旁白里用「新郎 / 新娘」。
 */

export const WEDDING_FILM_ASPECT = '16:9'
export const WEDDING_FILM_DURATION_SEC = 10
export const WEDDING_FILM_RESOLUTION = '480p'
export const WEDDING_FILM_STYLE = 'wedding_film'

export interface WeddingShotTemplate {
  era: string
  title: string
  /** 含 {{groom}} {{bride}} */
  narration: string
  look: string
  action: string
}

export interface WeddingTemplate {
  id: 'three_lives' | 'six_lives'
  label: string
  summary: string
  shots: WeddingShotTemplate[]
}

const THREE: WeddingShotTemplate[] = [
  {
    era: '明朝',
    title: '灯市初遇',
    narration: '第一世，灯海初见。{{groom}}把一片银杏叶递给{{bride}}。',
    look: '明朝江南夜市，灯笼暖光。男子青衫，女子浅色袄裙，发髻整齐。男子把一片银杏叶放进女子掌心。',
    action: '男子把银杏叶轻轻放进女子掌心，女子低头看着叶子。',
  },
  {
    era: '明朝',
    title: '桥上约定',
    narration: '他们约定，叶子还在，人就还在。',
    look: '明朝石拱桥，夜色。男子青衫，女子袄裙，一片银杏叶别在女子发间。',
    action: '两人对视，女子抬手轻轻碰了碰发间的叶子。',
  },
  {
    era: '民国',
    title: '月台重逢',
    narration: '第二世，汽笛响前，叶子又回到{{bride}}手里。',
    look: '民国火车站月台。男子长衫，女子旗袍，手提小皮箱。男子摊开掌心，里面是一片银杏叶。',
    action: '女子看见掌心的叶子，停下脚步。',
  },
  {
    era: '民国',
    title: '车门将关',
    narration: '火车开走了，约定还在。',
    look: '民国火车车门。男子在门外，女子在门内，长衫与旗袍，叶子夹在两人交握的掌心。',
    action: '车门将关，两人只握住对方的手，没有说话。',
  },
  {
    era: '现代',
    title: '梧桐重逢',
    narration: '这一世，叶子先到。',
    look: '现代城市梧桐道，白天。男子深色西装，女子白色连衣裙。地上有一片银杏叶。',
    action: '女子弯腰捡起银杏叶，抬头看见男子。',
  },
  {
    era: '现代',
    title: '婚礼',
    narration: '三生三世，终于把日子写成婚礼。',
    look: '现代婚礼礼堂。男子黑色礼服，女子婚纱，婚纱肩上别着一小片银杏叶。',
    action: '两人交换戒指，额头轻轻相贴。',
  },
]

const SIX: WeddingShotTemplate[] = [
  {
    era: '上古',
    title: '江边',
    narration: '第一世，江边。{{groom}}把银杏叶放进{{bride}}掌心。',
    look: '上古江岸，晨雾。两人麻布简衣、长发。男子把一片银杏叶放在女子掌心。',
    action: '男子递出银杏叶，女子接住。',
  },
  {
    era: '唐朝',
    title: '夜市',
    narration: '第二世，灯下又遇见同一片叶子。',
    look: '唐朝夜市，灯笼。男子圆领袍，女子齐胸襦裙。一片银杏叶在两人掌心之间。',
    action: '两人同时看着中间那片叶子。',
  },
  {
    era: '宋朝',
    title: '书院',
    narration: '第三世，书案上还压着那片叶子。',
    look: '宋朝书院窗下。男子直裰，女子褙子。书案上压着一片银杏叶。',
    action: '女子指尖碰到书上的叶子，男子坐在对面。',
  },
  {
    era: '明朝',
    title: '雨巷',
    narration: '第四世，一把伞挡住雨，叶子没有湿。',
    look: '明朝雨巷。男子青衫撑油纸伞，女子袄裙。伞下两人看着一片银杏叶。',
    action: '两人共撑一把伞，叶子躺在女子掌心。',
  },
  {
    era: '民国',
    title: '月台',
    narration: '第五世，列车要开了，叶子夹在交握的手里。',
    look: '民国火车站月台。男子长衫，女子旗袍。列车将启，叶子夹在交握的掌心。',
    action: '两人在车门边握住手，叶子在掌心。',
  },
  {
    era: '现代',
    title: '婚礼',
    narration: '六生六世，终于把日子写成婚礼。',
    look: '现代婚礼礼堂。男子黑色礼服，女子婚纱，婚纱肩上别着一小片银杏叶。',
    action: '两人交换戒指，额头轻轻相贴。',
  },
]

export const WEDDING_TEMPLATES: WeddingTemplate[] = [
  {
    id: 'three_lives',
    label: '三生三世',
    summary: '明朝初遇、民国重逢、现代婚礼。同一片银杏叶贯穿三世。',
    shots: THREE,
  },
  {
    id: 'six_lives',
    label: '六生六世',
    summary: '上古、唐、宋、明、民国，收到今天的婚礼。每世只留一个相遇。',
    shots: SIX,
  },
]

export function getWeddingTemplate(id: string) {
  return WEDDING_TEMPLATES.find((item) => item.id === id) || null
}

export function fillWeddingNames(line: string, groom: string, bride: string) {
  return line.replaceAll('{{groom}}', groom).replaceAll('{{bride}}', bride)
}

export function buildWeddingImagePrompt(shot: WeddingShotTemplate) {
  return [
    '横屏 16:9 电影剧照，仿真人摄影，浅景深，暖色电影光。',
    '画面中一男一女同框。男性的五官、脸型、肤色必须与第一张参考图为同一个人；女性必须与第二张参考图为同一个人。只改变发型与服装，不要换脸。',
    `时代与服装：${shot.look}`,
    `动作：${shot.action}`,
    '不要文字，不要字幕，不要水印，不要第三张清晰正脸。',
  ].join('')
}

export function buildWeddingVideoPrompt(shot: WeddingShotTemplate) {
  return [
    '16:9 横屏，仿真人电影感。@图片1 是本镜定妆首帧，@图片2 是新郎正脸，@图片3 是新娘正脸。',
    '人物必须与参考脸为同一对新人，服装和发型跟定妆图。',
    `镜头缓慢轻推，动作很小：${shot.action}`,
    '人物闭口，不要对白口型。不要字幕，不要水印，不要切到无关的人。',
  ].join('')
}
