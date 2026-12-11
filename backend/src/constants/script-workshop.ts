import { CREDITS_PER_YUAN } from './credit-actions.js'

/** 剧本工场三档（对外展示名） */
export const SCRIPT_WORKSHOP_TIERS = {
  junior: {
    key: 'junior',
    label: '初级',
    priceYuan: 498,
    blurb: '适合题材验证与快速测出，结构完整、开场冲突清晰',
    produce: '标准化剧本供给 + AI 辅助润色',
    scene: '预算友好，先跑通题材与受众',
  },
  middle: {
    key: 'middle',
    label: '中级',
    priceYuan: 998,
    blurb: '剧情密度更高，人物动机与反转更完整',
    produce: '专业编剧打磨 + AI 辅助',
    scene: '兼顾测出率与成片完成度',
  },
  senior: {
    key: 'senior',
    label: '高级',
    priceYuan: 1998,
    blurb: '高情绪密度与本土化适配，适合重点项目',
    produce: '资深编剧主创 + AI 辅助',
    scene: '重视专业打磨与商业改编空间',
  },
} as const

export type ScriptWorkshopTierKey = keyof typeof SCRIPT_WORKSHOP_TIERS

export const SCRIPT_WORKSHOP_TIER_KEYS = Object.keys(SCRIPT_WORKSHOP_TIERS) as ScriptWorkshopTierKey[]

export function isScriptWorkshopTier(value: unknown): value is ScriptWorkshopTierKey {
  return typeof value === 'string' && value in SCRIPT_WORKSHOP_TIERS
}

export function scriptWorkshopCredits(tier: ScriptWorkshopTierKey): number {
  return SCRIPT_WORKSHOP_TIERS[tier].priceYuan * CREDITS_PER_YUAN
}

export const SCRIPT_WORKSHOP_ORDER_STATUS = {
  PENDING_RIGHTS: 'pending_rights',
  FULFILLED: 'fulfilled',
  CANCELLED: 'cancelled',
} as const

export type ScriptWorkshopOrderStatus =
  typeof SCRIPT_WORKSHOP_ORDER_STATUS[keyof typeof SCRIPT_WORKSHOP_ORDER_STATUS]

export const SCRIPT_WORKSHOP_PENDING_HINT = '请等待人工确权下发剧本'

/** StoryPlay 样本分类 → 本站档位 */
export const STORYPLAY_CAT_TO_TIER: Record<string, ScriptWorkshopTierKey> = {
  直出本: 'junior',
  跑量本: 'middle',
  速通本: 'senior',
}
