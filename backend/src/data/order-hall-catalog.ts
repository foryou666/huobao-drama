/** 接单大厅目录。项目只由运营后台发布；承制方先过入驻评级，再按项目单独试稿。 */

export const IMAGE_MAX_BYTES = 10 * 1024 * 1024
export const VIDEO_MAX_BYTES = 500 * 1024 * 1024
export const MAX_TRIAL_FILES = 9
export const MAX_ATTACHMENTS = 12
export const MAX_EPISODES = 300

export const CATEGORIES = [
  { id: 'short_produce', label: '短剧承制' },
  { id: 'short_edit', label: '短剧剪辑' },
  { id: 'comic_drama', label: '漫剧制作' },
] as const

export const MODES = [
  { id: 'guarantee', label: '保底', desc: '全部分集验收通过后，按单价一次结清保底收益' },
  { id: 'per_episode', label: '按集结算', desc: '每验收通过一集，立即结算这一集' },
  { id: 'one_off', label: '一次性结算', desc: '全部交付验收通过后，按总价一次结清' },
  { id: 'share', label: '分成', desc: '上线后按月录入利润或流水，按比例分给承制方' },
] as const

export const PRICE_UNITS = [
  { id: 'minute', label: '每分钟' },
  { id: 'episode', label: '每集' },
] as const

export const SHARE_BASES = [
  { id: 'profit', label: '利润分成' },
  { id: 'revenue', label: '流水分成' },
] as const

export const LEVELS = [
  { id: 'C', label: 'C 级 · 见习', rank: 1, desc: '入驻试稿通过，可接门槛为 C 的项目' },
  { id: 'B', label: 'B 级 · 标准', rank: 2, desc: '画面稳定、角色一致，可接常规批量项目' },
  { id: 'A', label: 'A 级 · 优选', rank: 3, desc: '有完整交付记录，可接重点与分成项目' },
  { id: 'S', label: 'S 级 · 头部', rank: 4, desc: '爆款或长期稳定交付，可接全部项目' },
] as const

export const ASPECT_RATIOS = [
  { id: '9:16', label: '竖屏 9:16' },
  { id: '16:9', label: '横屏 16:9' },
  { id: '9:16 / 16:9', label: '竖横双版' },
] as const

export const SPECIALTIES = [
  '都市情感', '古风', '玄幻', '悬疑', '科幻', '末世', '甜宠', '萌宝', '年代', '3D国漫', 'AI真人', '品牌广告',
] as const

export const PROJECT_STATUSES = [
  { id: 'draft', label: '草稿' },
  { id: 'open', label: '报名中' },
  { id: 'reviewing', label: '试稿评审中' },
  { id: 'in_production', label: '制作中' },
  { id: 'completed', label: '已完结' },
  { id: 'closed', label: '已关闭' },
] as const

export const APPLICATION_STATUSES = [
  { id: 'applied', label: '已报名 · 待交试稿' },
  { id: 'submitted', label: '试稿已提交' },
  { id: 'awarded', label: '已中标' },
  { id: 'not_selected', label: '未入选' },
  { id: 'withdrawn', label: '已撤回' },
] as const

export const PRODUCER_STATUSES = [
  { id: 'draft', label: '未申请' },
  { id: 'pending', label: '评级中' },
  { id: 'rated', label: '已评级' },
  { id: 'rejected', label: '未通过' },
  { id: 'suspended', label: '暂停接单' },
] as const

export const DELIVERY_STATUSES = [
  { id: 'submitted', label: '待验收' },
  { id: 'accepted', label: '验收通过' },
  { id: 'rejected', label: '需返修' },
] as const

export const SETTLEMENT_KINDS = [
  { id: 'guarantee', label: '保底结算' },
  { id: 'per_episode', label: '单集结算' },
  { id: 'one_off', label: '一次性结算' },
  { id: 'share', label: '分成入账' },
  { id: 'bonus', label: '奖励' },
  { id: 'deduction', label: '扣款' },
] as const

export const OPEN_APPLICATION_STATUSES = new Set(['applied', 'submitted'])

export function levelRank(level: string | null | undefined) {
  return LEVELS.find((item) => item.id === level)?.rank ?? 0
}

export function orderHallMeta() {
  return {
    categories: CATEGORIES,
    modes: MODES,
    price_units: PRICE_UNITS,
    share_bases: SHARE_BASES,
    levels: LEVELS,
    aspect_ratios: ASPECT_RATIOS,
    specialties: SPECIALTIES,
    project_statuses: PROJECT_STATUSES,
    application_statuses: APPLICATION_STATUSES,
    producer_statuses: PRODUCER_STATUSES,
    delivery_statuses: DELIVERY_STATUSES,
    settlement_kinds: SETTLEMENT_KINDS,
  }
}
