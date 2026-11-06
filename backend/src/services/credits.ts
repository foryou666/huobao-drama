import { desc, eq, inArray } from 'drizzle-orm'
import { db, schema, sqlite } from '../db/index.js'
import { DEFAULT_CREDIT_PRICING, DEFAULT_USER_CREDITS, CREDIT_ACTIONS, VIDEO_BILLING_SECONDS, OFFICIAL_SEEDANCE_FAST_CREDITS_PER_SECOND, OFFICIAL_SEEDANCE_FAST_HD_CREDITS_PER_SECOND, OFFICIAL_SEEDANCE_2_0_CREDITS_PER_SECOND, OFFICIAL_SEEDANCE_2_5_CREDITS_PER_SECOND, type CreditAction, isVideoCreditAction, applyMinUserVideoCreditCost, CHENGMENG_SEEDANCE_2_0_CREDIT_COST } from '../constants/credit-actions.js'
import { AISTARSLAB_DEFAULT_CREDIT_COST, isAistarslabPerModelCreditAction } from '../constants/aistarslab.js'
import { CHENGMENG_MODEL_70_CREDIT_COST, isChengmengDynamicCreditAction } from '../constants/chengmeng.js'
import { now } from '../utils/response.js'
import { getAppMeta, setAppMeta } from '../db/index.js'
import { publicizeUpstreamModelCopy } from '../constants/blobdraw.js'
import { COMFY_QWEN_CREDIT_ACTIONS, COMFY_QWEN_IMAGE_MODEL_LABEL } from '../constants/comfy-qwen.js'

const CREDIT_PRICING_MIGRATION_KEY = 'credit_pricing_defaults_v2'
const SEEDANCE_PER_SECOND_MIGRATION_KEY = 'credit_pricing_seedance_per_second_v1'
const SEEDANCE_UNIT_FLOOR_FIX_KEY = 'credit_pricing_seedance_unit_floor_fix_v1'
const OFFICIAL_SEEDANCE_FAST_50_KEY = 'credit_pricing_official_seedance_fast_50_v1'
const OFFICIAL_SEEDANCE_FAST_51_KEY = 'credit_pricing_official_seedance_fast_51_v1'
const OFFICIAL_SEEDANCE_FAST_HD_61_KEY = 'credit_pricing_official_seedance_fast_hd_61_v1'
const OFFICIAL_SEEDANCE_2_0_80_KEY = 'credit_pricing_official_seedance_2_0_80_v1'
const OFFICIAL_SEEDANCE_2_5_130_KEY = 'credit_pricing_official_seedance_2_5_130_v1'
const OFFICIAL_SEEDANCE_ALIGN_XINGYUEMENG_KEY = 'credit_pricing_official_align_xingyuemeng_v1'
const JIMENG_PRICING_LABEL_KEY = 'credit_pricing_jimeng_label_v1'
const JIMENG_PER_MODEL_PRICING_KEY = 'credit_pricing_jimeng_per_model_v1'
const JIMENG_PER_SECOND_MIGRATION_KEY = 'credit_pricing_jimeng_per_second_60_65_v3'
/** 通道4 VIP：65→80 积分/秒，并启用单笔最低 800 */
const JIMENG_VIP_80_MIN800_PRICING_KEY = 'credit_pricing_jimeng_vip_80_min800_v1'
/** 通道4 VIP：有参考视频按 130/秒（取消最低 800） */
const JIMENG_VIP_REF_VIDEO_130_PRICING_KEY = 'credit_pricing_jimeng_vip_ref_video_130_v1'
/** 通道4 Fast：标价 60 · 8 折实收 48 */
const JIMENG_FAST_80_OFF_PRICING_KEY = 'credit_pricing_jimeng_fast_80_off_v1'
const JIMENG_SEEDANCE_25_PRICING_KEY = 'credit_pricing_jimeng_seedance25_v1'
/** 通道4：对齐即梦官网实付（Fast 6 / VIP 14 / S2.5 720p 20）并开放 1080p */
const JIMENG_OFFICIAL_SYNC_20261012_KEY = 'credit_pricing_jimeng_official_sync_20261012_v1'
/** 按 VIP 未打折成本价：通道4/5 S2.5 = 130 积分/秒（39 元/30s） */
const SEEDANCE_25_COST_BASED_PRICING_KEY = 'credit_pricing_seedance25_cost_based_130_130_v3'
const AISTARSLAB_PRICING_FLAT_FIX_KEY = 'credit_pricing_aistarslab_flat_fix_v1'
const AISTARSLAB_REF_VIDEO_PRICING_LABEL_KEY = 'credit_pricing_aistarslab_ref_video_v1'
const MIN_VIDEO_CREDIT_FLOOR_KEY = 'credit_pricing_min_video_750_v1'
const XYQ_PRICING_KEY = 'credit_pricing_xyq_300_500_750_900_v1'
const COZE_PRICING_KEY = 'credit_pricing_coze_50_65_v1'
const FUNSHION_PRICING_KEY = 'credit_pricing_funshion_60_80_v1'
const FUNSHION_25_PRICING_KEY = 'credit_pricing_funshion_seedance25_90_v1'
const XINGYUEMENG_PRICING_KEY = 'credit_pricing_xingyuemeng_official_estimate_v5'
const AIGCCC_PRICING_KEY = 'credit_pricing_aigccc_480_620_v2'
const SPARK_HUB_PRICING_KEY = 'credit_pricing_spark_hub_1080p_v3'
/** 通道10：对齐即梦官网实付（本站 1:100：Fast 60 / VIP 140 / S2.5 120·200·640） */
const SPARK_HUB_JIMENG_OFFICIAL_SYNC_KEY = 'credit_pricing_spark_hub_jimeng_official_sync_20261012_v1'
/** 特价通道：0.19 元/秒 = 19 积分/秒 */
const SPECIAL_OFFER_PRICING_KEY = 'credit_pricing_special_offer_19_v1'
const SPECIAL_OFFER_2_PRICING_KEY = 'credit_pricing_special_offer_2_v1'
const BLOBDRAW_PRICING_KEY = 'credit_pricing_blobdraw_sd25_980_1480_v2'
const COMFY_H3_PRICING_KEY = 'credit_pricing_comfy_h3_hailuo3_300_v1'
const COMFY_H3_ONE_CREDIT_PRICING_KEY = 'credit_pricing_comfy_h3_hailuo3_1_v1'
/** 1:100 恢复后曾被 ×10 成 10；再压回 1 积分/条，并同步展示名 H3 */
const COMFY_H3_ONE_CREDIT_RESTORE_KEY = 'credit_pricing_comfy_h3_hailuo3_1_v2'
const BLOBDRAW_PP25_PRICING_KEY = 'credit_pricing_blobdraw_pp25_1380_v1'
const BLOBDRAW_MW25_PRICING_KEY = 'credit_pricing_blobdraw_mw25_980_v1'
const BLOBDRAW_STABLE3_PRICING_KEY = 'credit_pricing_blobdraw_stable3_980_1480_v1'
const BLOBDRAW_MM25_PRICING_KEY = 'credit_pricing_blobdraw_mm25_980_1480_v1'
const BLOBDRAW_HSS_PRICING_KEY = 'credit_pricing_blobdraw_hss_980_1480_v1'
const BLOBDRAW_DD25_PRICING_KEY = 'credit_pricing_blobdraw_dd25_4980_v1'
const BLOBDRAW_DD25_980_PRICING_KEY = 'credit_pricing_blobdraw_dd25_980_v1'
const BLOBDRAW_MINIMAX_H3_PRICING_KEY = 'credit_pricing_blobdraw_minimax_h3_980_v1'
const BLOBDRAW_WAN30_PRICING_KEY = 'credit_pricing_blobdraw_wan30_980_v1'
const BLOBDRAW_WAN30_PUBLIC_LABEL_KEY = 'credit_pricing_blobdraw_wan30_public_label_v1'

const IMAGE_12_PRICING_KEY = 'credit_pricing_image_12_v1'
const NANO_BANANA_2_PRICING_KEY = 'credit_pricing_nano_banana_19_v1'
const APIMART_IMAGE_PRICING_KEY = 'credit_pricing_apimart_25_v1'
const APIMART_IMAGE_LABEL_KEY = 'credit_pricing_apimart_label_v2'
const APIMART_IMAGE_RESOLUTION_PRICING_KEY = 'credit_pricing_apimart_1k8_2k24_v2'
/** 生图统一 0.15 元 = 15 积分/张 */
const IMAGE_015_YUAN_PRICING_KEY = 'credit_pricing_image_015_yuan_15_v2'
const RESTORE_VIDEO_AFTER_FLAT12_KEY = 'credit_pricing_restore_video_after_flat12_v1'
const SUNO_MUSIC_90_PRICING_KEY = 'credit_pricing_suno_music_90_v1'
const MINIMAX_MUSIC_200_PRICING_KEY = 'credit_pricing_minimax_music_200_v1'
const VIDEO_UPSCALE_SEEDVR2_6_PRICING_KEY = 'credit_pricing_video_upscale_seedvr2_6_v2'
const VIDEO_UPSCALE_FUNSHION_2K_PRICING_KEY = 'credit_pricing_video_upscale_funshion_2k_v1'
const VIDEO_UPSCALE_VOLC_ENHANCE_20_PRICING_KEY = 'credit_pricing_video_upscale_volc_enhance_20_v1'
const SUBTITLE_ERASE_4_PRICING_KEY = 'credit_pricing_subtitle_erase_4_v1'

const IMAGE_CREDIT_ACTIONS: CreditAction[] = [
  CREDIT_ACTIONS.IMAGE_GENERATE,
  CREDIT_ACTIONS.CHARACTER_IMAGE,
  CREDIT_ACTIONS.CHARACTER_TRANSFORM,
  CREDIT_ACTIONS.CHARACTER_OUTFIT,
  CREDIT_ACTIONS.SCENE_IMAGE,
  CREDIT_ACTIONS.GRID_GENERATE,
  CREDIT_ACTIONS.STORYBOARD_BLOCKING,
]

/** 图片类收费项统一为 IMAGE_CREDIT_COST 积分/张（一次性） */
export function applyImage12CreditPricingMigration() {
  if (getAppMeta(IMAGE_12_PRICING_KEY)) return
  for (const action of IMAGE_CREDIT_ACTIONS) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    updateCreditPricing(action, def?.defaultCost ?? 1, def?.label, def?.description)
  }
  setAppMeta(IMAGE_12_PRICING_KEY, now())
}

const CREDIT_SCALE_1YUAN_10_KEY = 'credit_scale_1yuan_10credits_v1'
const CREDIT_SCALE_RESTORE_1YUAN_100_KEY = 'credit_scale_restore_1yuan_100credits_v1'

/**
 * 本站积分恢复：1 元 10 积分 → 1 元 100 积分。
 * 一次性：余额 / 单价 / 流水 / 充值订单 / 活动日志 credit_cost ×10。
 */
export function applyCreditScaleRestore1Yuan100CreditsMigration() {
  if (getAppMeta(CREDIT_SCALE_RESTORE_1YUAN_100_KEY)) return

  const perYuan = String(getAppMeta('credits_per_yuan') || '').trim()
  const on10Scale = perYuan === '10'
    || (perYuan === '' && !!getAppMeta(CREDIT_SCALE_1YUAN_10_KEY))

  if (on10Scale) {
    const scalePositive = (n: number) => {
      const v = Math.round(Number(n) * 10)
      return Number.isFinite(v) ? Math.max(0, v) : 0
    }
    const scaleCost = (n: number) => {
      const raw = Number(n)
      if (!Number.isFinite(raw) || raw <= 0) return 0
      return Math.max(1, Math.round(raw * 10))
    }
    const scaleSigned = (n: number) => {
      const v = Math.round(Number(n) * 10)
      return Number.isFinite(v) ? v : 0
    }

    const tx = sqlite.transaction(() => {
      const ts = now()
      const users = sqlite.prepare(`SELECT id, credits_balance AS bal FROM users`).all() as { id: number; bal: number | null }[]
      const updUser = sqlite.prepare(`UPDATE users SET credits_balance = ?, updated_at = ? WHERE id = ?`)
      for (const u of users) {
        if (u.bal == null) continue
        updUser.run(scalePositive(u.bal), ts, u.id)
      }

      const prices = sqlite.prepare(`SELECT action, cost FROM credit_pricing`).all() as { action: string; cost: number }[]
      const updPrice = sqlite.prepare(`UPDATE credit_pricing SET cost = ?, updated_at = ? WHERE action = ?`)
      for (const p of prices) {
        updPrice.run(scaleCost(p.cost), ts, p.action)
      }

      const txs = sqlite.prepare(`SELECT id, amount, balance_after AS bal FROM credit_transactions`).all() as {
        id: number
        amount: number
        bal: number
      }[]
      const updTx = sqlite.prepare(`UPDATE credit_transactions SET amount = ?, balance_after = ? WHERE id = ?`)
      for (const row of txs) {
        updTx.run(scaleSigned(row.amount), scaleSigned(row.bal), row.id)
      }

      try {
        const orders = sqlite.prepare(`SELECT id, credits FROM payment_orders`).all() as { id: number; credits: number }[]
        const updOrder = sqlite.prepare(`UPDATE payment_orders SET credits = ? WHERE id = ?`)
        for (const o of orders) {
          updOrder.run(scalePositive(o.credits), o.id)
        }
      } catch {
        // ignore
      }

      try {
        const logs = sqlite.prepare(
          `SELECT id, credit_cost AS cost FROM activity_logs WHERE credit_cost IS NOT NULL AND credit_cost != 0`,
        ).all() as { id: number; cost: number }[]
        const updLog = sqlite.prepare(`UPDATE activity_logs SET credit_cost = ? WHERE id = ?`)
        for (const row of logs) {
          updLog.run(scaleSigned(row.cost), row.id)
        }
      } catch {
        // ignore
      }
    })
    tx()
    console.log('[credits] restored 1 yuan = 100 credits scale (balances / pricing / ledger ×10)')
  } else {
    console.log('[credits] skip restore 1:100 scale (not on 1:10 credit scale)')
  }

  setAppMeta(CREDIT_SCALE_RESTORE_1YUAN_100_KEY, now())
  setAppMeta('credits_per_yuan', '100')

  // 关键代码默认价写回关键通道（避免旧迁移残留）
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_5,
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_5,
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0,
    CREDIT_ACTIONS.IMAGE_GENERATE,
    CREDIT_ACTIONS.MUSIC_GENERATE_SUNO,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (!def) continue
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
}

/**
 * 本站积分缩尺：1 元 100 积分 → 1 元 10 积分。
 * 一次性：余额 / 单价 / 流水 / 充值订单积分字段 ÷10；已缩尺或新库跳过。
 */
export function applyCreditScale1Yuan10CreditsMigration() {
  if (getAppMeta(CREDIT_SCALE_1YUAN_10_KEY)) return

  const imageRow = sqlite.prepare(
    `SELECT cost FROM credit_pricing WHERE action = 'image.generate'`,
  ).get() as { cost: number } | undefined
  const imageCost = imageRow?.cost
  // 旧口径图片价为 12；新口径约 1。>=8 视为仍处 1:100 世界
  const needsScale = imageCost == null ? false : Number(imageCost) >= 8

  if (needsScale) {
    const scalePositive = (n: number) => {
      const v = Math.round(Number(n) / 10)
      return Number.isFinite(v) ? Math.max(0, v) : 0
    }
    const scaleCost = (n: number) => {
      const raw = Number(n)
      if (!Number.isFinite(raw) || raw <= 0) return 0
      return Math.max(1, Math.round(raw / 10))
    }
    const scaleSigned = (n: number) => {
      const v = Math.round(Number(n) / 10)
      return Number.isFinite(v) ? v : 0
    }

    const tx = sqlite.transaction(() => {
      const users = sqlite.prepare(`SELECT id, credits_balance AS bal FROM users`).all() as { id: number; bal: number | null }[]
      const updUser = sqlite.prepare(`UPDATE users SET credits_balance = ?, updated_at = ? WHERE id = ?`)
      const ts = now()
      for (const u of users) {
        if (u.bal == null) continue
        updUser.run(scalePositive(u.bal), ts, u.id)
      }

      const prices = sqlite.prepare(`SELECT action, cost FROM credit_pricing`).all() as { action: string; cost: number }[]
      const updPrice = sqlite.prepare(`UPDATE credit_pricing SET cost = ?, updated_at = ? WHERE action = ?`)
      for (const p of prices) {
        updPrice.run(scaleCost(p.cost), ts, p.action)
      }

      const txs = sqlite.prepare(`SELECT id, amount, balance_after AS bal FROM credit_transactions`).all() as {
        id: number
        amount: number
        bal: number
      }[]
      const updTx = sqlite.prepare(`UPDATE credit_transactions SET amount = ?, balance_after = ? WHERE id = ?`)
      for (const row of txs) {
        updTx.run(scaleSigned(row.amount), scaleSigned(row.bal), row.id)
      }

      try {
        const orders = sqlite.prepare(`SELECT id, credits FROM payment_orders`).all() as { id: number; credits: number }[]
        const updOrder = sqlite.prepare(`UPDATE payment_orders SET credits = ? WHERE id = ?`)
        for (const o of orders) {
          updOrder.run(scalePositive(o.credits), o.id)
        }
      } catch {
        // payment_orders 可能不存在于极旧库
      }
    })
    tx()
    console.log('[credits] applied 1 yuan = 10 credits scale (balances / pricing / ledger ÷10)')
  } else {
    console.log('[credits] skip 1:10 scale (already on new credit scale or empty pricing)')
  }

  setAppMeta(CREDIT_SCALE_1YUAN_10_KEY, now())
  setAppMeta('credits_per_yuan', '10')
}

/** nano-banana-2 图片定价 19 积分/张（一次性） */
export function applyNanoBanana2CreditPricingMigration() {
  if (getAppMeta(NANO_BANANA_2_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.IMAGE_GENERATE_NANO_BANANA_2)
  if (def) {
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(NANO_BANANA_2_PRICING_KEY, now())
}

/** APIMart 图片通道定价 25 积分/张（一次性） */
export function applyApimartImageCreditPricingMigration() {
  if (getAppMeta(APIMART_IMAGE_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.IMAGE_GENERATE_APIMART)
  if (def) {
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(APIMART_IMAGE_PRICING_KEY, now())
}

/** Image 2：1K=8 / 2K=24 积分（一次性写入分项定价） */
export function applyApimartImageResolutionPricingMigration() {
  if (getAppMeta(APIMART_IMAGE_RESOLUTION_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.IMAGE_GENERATE_APIMART,
    CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K,
    CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_2K,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(APIMART_IMAGE_RESOLUTION_PRICING_KEY, now())
}

/** 生图统一 0.15 元 = 15 积分/张（须在 1:100 恢复之后） */
export function applyImage015YuanCreditPricingMigration() {
  if (getAppMeta(IMAGE_015_YUAN_PRICING_KEY)) return
  const cost = 15
  for (const action of [
    ...IMAGE_CREDIT_ACTIONS,
    CREDIT_ACTIONS.IMAGE_GENERATE_NANO_BANANA_2,
    CREDIT_ACTIONS.IMAGE_GENERATE_APIMART,
    CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K,
    CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_2K,
    CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_1K,
    CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_2K,
    CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_4K,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    updateCreditPricing(
      action,
      cost,
      def?.label,
      def?.description || `生图 0.15 元等值（${cost} 积分/张）`,
    )
  }
  setAppMeta(IMAGE_015_YUAN_PRICING_KEY, now())
}

/** 积分明细展示：隐藏上游名称，统一为「图片生成」 */
export function migrateApimartPricingDisplayLabel() {
  if (getAppMeta(APIMART_IMAGE_LABEL_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.IMAGE_GENERATE_APIMART)
  if (!def) return
  const [row] = db.select().from(schema.creditPricing)
    .where(eq(schema.creditPricing.action, CREDIT_ACTIONS.IMAGE_GENERATE_APIMART))
    .all()
  if (row) {
    updateCreditPricing(def.action, row.cost ?? def.defaultCost, def.label, def.description)
  }
  setAppMeta(APIMART_IMAGE_LABEL_KEY, now())
}

/** 误将视频也改为 12 积分后，按默认值恢复视频定价（一次性） */
export function restoreVideoCreditPricingAfterFlat12() {
  if (getAppMeta(RESTORE_VIDEO_AFTER_FLAT12_KEY)) return
  const defaultMap = new Map(DEFAULT_CREDIT_PRICING.map(item => [item.action, item]))
  const rows = db.select().from(schema.creditPricing).all()
  for (const row of rows) {
    if (!isVideoCreditAction(row.action)) continue
    const def = defaultMap.get(row.action as CreditAction)
    if (def && def.defaultCost > 0) {
      updateCreditPricing(row.action, def.defaultCost, def.label, def.description)
      continue
    }
    if ((row.cost ?? 0) !== 12) continue
    if (isAistarslabPerModelCreditAction(row.action)) {
      updateCreditPricing(row.action, AISTARSLAB_DEFAULT_CREDIT_COST, row.label ?? undefined, row.description ?? undefined)
      continue
    }
    if (isChengmengDynamicCreditAction(row.action)) {
      const cost = row.action === CREDIT_ACTIONS.VIDEO_GENERATE_CHENGMENG_SEEDANCE_2_0
        || row.action === 'video.generate.chengmeng.77'
        || row.action === 'video.generate.chengmeng.49'
        || row.action === 'video.generate.chengmeng.32'
        ? CHENGMENG_SEEDANCE_2_0_CREDIT_COST
        : CHENGMENG_MODEL_70_CREDIT_COST
      updateCreditPricing(row.action, cost, row.label ?? undefined, row.description ?? undefined)
    }
  }
  setAppMeta(RESTORE_VIDEO_AFTER_FLAT12_KEY, now())
}

/** 将库内已有视频定价项抬升到最低 750（一次性迁移 + 后续由 updateCreditPricing 保底） */
export function clampVideoCreditPricingToMinimum() {
  if (getAppMeta(MIN_VIDEO_CREDIT_FLOOR_KEY)) return
  const rows = db.select().from(schema.creditPricing).all()
  for (const row of rows) {
    if (!isVideoCreditAction(row.action)) continue
    if ((row.cost ?? 0) <= 0) continue
    const next = applyMinUserVideoCreditCost(row.cost ?? 0, row.action)
    if (next !== row.cost) {
      updateCreditPricing(row.action, next, row.label ?? undefined, row.description ?? undefined)
    }
  }
  setAppMeta(MIN_VIDEO_CREDIT_FLOOR_KEY, now())
}

/** S通道5：四档本站按条定价 300 / 500 / 750 / 900（一次性写入） */
export function applyXyqCreditPricingMigration() {
  if (getAppMeta(XYQ_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_MINI_TRIAL,
    CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_MINI,
    CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_SEEDANCE_2_0,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(XYQ_PRICING_KEY, now())
}

/** S通道7：Fast 50 / 满血 65 积分/秒 */
export function applyCozeCreditPricingMigration() {
  if (getAppMeta(COZE_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_COZE_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_COZE_SEEDANCE_2_0,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(COZE_PRICING_KEY, now())
}

/** S通道8：Fast 60 / 满血 80 积分/秒（480p 参考价） */
export function applyFunshionCreditPricingMigration() {
  if (getAppMeta(FUNSHION_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(FUNSHION_PRICING_KEY, now())
}

/** S通道8：接入 Seedance 2.5（480p 90 积分/秒），并刷新 Fast/2.0 分辨率计费文案 */
export function applyFunshionSeedance25CreditPricingMigration() {
  if (getAppMeta(FUNSHION_25_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_5)
  if (def) {
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0,
  ]) {
    const item = DEFAULT_CREDIT_PRICING.find(row => row.action === action)
    const [row] = db.select().from(schema.creditPricing).where(eq(schema.creditPricing.action, action)).all()
    if (item && row) {
      updateCreditPricing(action, row.cost ?? item.defaultCost, item.label, item.description)
    }
  }
  setAppMeta(FUNSHION_25_PRICING_KEY, now())
}

/** S通道9：按星月梦上游价表（时长×清晰度）一口价；管理端单价仅作参考 */
export function applyXingyuemengCreditPricingMigration() {
  if (getAppMeta(XINGYUEMENG_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_5,
    CREDIT_ACTIONS.VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_0_MINI,
    CREDIT_ACTIONS.VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_0_PRO,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(XINGYUEMENG_PRICING_KEY, now())
}

/** S通道6：Fast 480 / 满血 620 积分/条 */
export function applyAigcccCreditPricingMigration() {
  if (getAppMeta(AIGCCC_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_AIGCCC_MINI,
    CREDIT_ACTIONS.VIDEO_GENERATE_AIGCCC_PRO,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(AIGCCC_PRICING_KEY, now())
}

/** 通道10：星火社区独立价表（2.0/2.5 按上游实付约 2 倍校准） */
export function applySparkHubCreditPricingMigration() {
  if (getAppMeta(SPARK_HUB_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_5,
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0,
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0_MINI,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(SPARK_HUB_PRICING_KEY, now())
}

/** 通道10：对齐即梦官网实付（矩阵按秒×时长；管理端参考 5s·480p） */
export function applySparkHubJimengOfficialSync20261012Pricing() {
  if (getAppMeta(SPARK_HUB_JIMENG_OFFICIAL_SYNC_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_5,
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0,
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0_MINI,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(SPARK_HUB_JIMENG_OFFICIAL_SYNC_KEY, now())
}

/** 特价通道：统一 19 积分/秒（0.19 元/秒） */
export function applySpecialOfferCreditPricingMigration() {
  if (!getAppMeta(SPECIAL_OFFER_PRICING_KEY)) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_SPECIAL)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
    setAppMeta(SPECIAL_OFFER_PRICING_KEY, now())
  }
  applySpecialOffer2CreditPricingMigration()
}

/** 特价通道2：占位价，实际按提交时的成本加价扣费 */
export function applySpecialOffer2CreditPricingMigration() {
  if (getAppMeta(SPECIAL_OFFER_2_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_SPECIAL2)
  if (def) {
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(SPECIAL_OFFER_2_PRICING_KEY, now())
}

/** 通道11：BlobDraw Seedance 2.5 按条一口价 */
export function applyBlobdrawCreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_10,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_30,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(BLOBDRAW_PRICING_KEY, now())
}

/** 通道11：改挂 PP-2.5-900，本站 1380；旧 10图/30图仅保留对账 */
export function applyBlobdrawPp25CreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_PP25_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_PP25_900,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_10,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_30,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(BLOBDRAW_PP25_PRICING_KEY, now())
}

/** 通道11：改挂 mw-sd-2.5-3010，本站 980；PP / 10图 / 30图仅保留对账 */
export function applyBlobdrawMw25CreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_MW25_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MW25_3010,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_PP25_900,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_10,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_30,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(BLOBDRAW_MW25_PRICING_KEY, now())
}

/** 通道11：对接稳定推荐 PP / mj（980）与满血 ww（1480）；mw 下线 */
export function applyBlobdrawStable3CreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_STABLE3_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_PP25_900,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MJ25_900,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_WW25_301010,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MW25_3010,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_10,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_30,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(BLOBDRAW_STABLE3_PRICING_KEY, now())
}

/** 通道11：hss-seedance-2.0-933 为 980（9.8元），hss-seedance-2.5-301010 满血 1480 */
export function applyBlobdrawHssCreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_HSS_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_HSS20_933,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_HSS25_301010,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(BLOBDRAW_HSS_PRICING_KEY, now())
}

/** 通道11：改挂 mm-2.5-900（980）/ mm-2.5-301010（1480）；PP/mj/ww 下线 */
export function applyBlobdrawMm25CreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_MM25_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MM25_900,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MM25_301010,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_PP25_900,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MJ25_900,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_WW25_301010,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MW25_3010,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_10,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_30,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(BLOBDRAW_MM25_PRICING_KEY, now())
}

/** 通道11：改挂 DD-2.5-3010（Seedance2.5-DD）初版刊例 */
export function applyBlobdrawDd25CreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_DD25_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_DD25_3010,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MM25_900,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MM25_301010,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_HSS20_933,
    CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_HSS25_301010,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(BLOBDRAW_DD25_PRICING_KEY, now())
}

/** 通道11：Seedance2.5-DD 本站价改为 980 积分（9.8 元） */
export function applyBlobdrawDd25_980CreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_DD25_980_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(
    item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_DD25_3010,
  )
  if (def) {
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(BLOBDRAW_DD25_980_PRICING_KEY, now())
}

/** 通道11：上新 MiniMax-H3，本站 980 积分（9.8 元） */
export function applyBlobdrawMinimaxH3CreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_MINIMAX_H3_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(
    item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MINIMAX_H3,
  )
  if (def) {
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(BLOBDRAW_MINIMAX_H3_PRICING_KEY, now())
}

/** 通道11：上新 wan3.0-video，本站 980 积分（9.8 元） */
export function applyBlobdrawWan30CreditPricingMigration() {
  if (getAppMeta(BLOBDRAW_WAN30_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(
    item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_WAN30,
  )
  if (def) {
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(BLOBDRAW_WAN30_PRICING_KEY, now())
}

/** 积分明细/定价表：wan3.0-video 改为对外名 s2.5 ww */
export function applyBlobdrawWan30PublicLabelMigration() {
  if (getAppMeta(BLOBDRAW_WAN30_PUBLIC_LABEL_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(
    item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_WAN30,
  )
  const [row] = db.select().from(schema.creditPricing)
    .where(eq(schema.creditPricing.action, CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_WAN30))
    .all()
  if (def) {
    updateCreditPricing(
      def.action,
      row?.cost ?? def.defaultCost,
      def.label,
      def.description,
    )
  }
  setAppMeta(BLOBDRAW_WAN30_PUBLIC_LABEL_KEY, now())
}

/** 通道12：局域网 Comfy MiniMax Hailuo 3 按条 300 */
export function applyComfyH3CreditPricingMigration() {
  if (getAppMeta(COMFY_H3_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_COMFY_H3_HAILUO3)
  if (def) {
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(COMFY_H3_PRICING_KEY, now())
}

/** 通道12：改为每次 1 积分 */
export function applyComfyH3OneCreditPricingMigration() {
  if (getAppMeta(COMFY_H3_ONE_CREDIT_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_COMFY_H3_HAILUO3)
  if (def) {
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(COMFY_H3_ONE_CREDIT_PRICING_KEY, now())
}

/** 通道12：1:100 后压回 1 积分/条，展示名改为 H3 */
export function applyComfyH3OneCreditRestorePricingMigration() {
  if (getAppMeta(COMFY_H3_ONE_CREDIT_RESTORE_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_COMFY_H3_HAILUO3)
  if (def) {
    updateCreditPricing(def.action, 1, def.label, def.description)
  }
  setAppMeta(COMFY_H3_ONE_CREDIT_RESTORE_KEY, now())
}

/** 从旧即梦统一定价项复制单价到分项模型定价 */
function migrateJimengPerModelPricing() {
  if (getAppMeta(JIMENG_PER_MODEL_PRICING_KEY)) return
  const [legacy] = db.select().from(schema.creditPricing)
    .where(eq(schema.creditPricing.action, CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG))
    .all()
  const legacyCost = legacy?.cost ?? 0
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0,
  ]) {
    const [row] = db.select().from(schema.creditPricing).where(eq(schema.creditPricing.action, action)).all()
    if (row && row.cost === 0 && legacyCost > 0) {
      db.update(schema.creditPricing)
        .set({ cost: legacyCost, updatedAt: now() })
        .where(eq(schema.creditPricing.action, action))
        .run()
    }
  }
  setAppMeta(JIMENG_PER_MODEL_PRICING_KEY, now())
}

/** 将即梦定价项标签与导航「视频生成(即梦)」对齐 */
function migrateJimengPricingLabel() {
  if (getAppMeta(JIMENG_PRICING_LABEL_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG)
  if (!def) return
  const [row] = db.select().from(schema.creditPricing)
    .where(eq(schema.creditPricing.action, CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG))
    .all()
  if (row) {
    db.update(schema.creditPricing)
      .set({
        label: def.label,
        description: def.description,
        updatedAt: now(),
      })
      .where(eq(schema.creditPricing.action, CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG))
      .run()
  }
  setAppMeta(JIMENG_PRICING_LABEL_KEY, now())
}

/** 修正 VIP 通道曾被误设为「单价乘数」的过低定价，恢复为按条 fallback 默认值 */
function migrateAistarslabPricingFlat() {
  if (getAppMeta(AISTARSLAB_PRICING_FLAT_FIX_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_AISTARSLAB)
  if (!def) return
  const [row] = db.select().from(schema.creditPricing)
    .where(eq(schema.creditPricing.action, CREDIT_ACTIONS.VIDEO_GENERATE_AISTARSLAB))
    .all()
  if (row && row.cost > 0 && row.cost < 500) {
    db.update(schema.creditPricing)
      .set({
        cost: AISTARSLAB_DEFAULT_CREDIT_COST,
        label: def.label,
        description: def.description,
        updatedAt: now(),
      })
      .where(eq(schema.creditPricing.action, CREDIT_ACTIONS.VIDEO_GENERATE_AISTARSLAB))
      .run()
  }
  setAppMeta(AISTARSLAB_PRICING_FLAT_FIX_KEY, now())
}

/** 同步 VIP 通道定价说明：参考视频 ×1.5 计入用户扣费 */
function migrateAistarslabRefVideoPricingLabel() {
  if (getAppMeta(AISTARSLAB_REF_VIDEO_PRICING_LABEL_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_AISTARSLAB)
  if (!def) return
  const [row] = db.select().from(schema.creditPricing)
    .where(eq(schema.creditPricing.action, CREDIT_ACTIONS.VIDEO_GENERATE_AISTARSLAB))
    .all()
  if (row) {
    db.update(schema.creditPricing)
      .set({
        label: def.label,
        description: def.description,
        updatedAt: now(),
      })
      .where(eq(schema.creditPricing.action, CREDIT_ACTIONS.VIDEO_GENERATE_AISTARSLAB))
      .run()
  }
  setAppMeta(AISTARSLAB_REF_VIDEO_PRICING_LABEL_KEY, now())
}

/** 将官方 Seedance 定价从「按次总价」迁移为「每秒单价」（仅当单价 ≥500 时视为旧数据） */
export function migrateSeedancePricingToPerSecond() {
  if (getAppMeta(SEEDANCE_PER_SECOND_MIGRATION_KEY)) return
  const ts = now()
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0,
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST,
  ]) {
    const [row] = db.select().from(schema.creditPricing).where(eq(schema.creditPricing.action, action)).all()
    if (!row || row.cost < 500) continue
    const perSecond = Math.max(1, Math.round(row.cost / VIDEO_BILLING_SECONDS))
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    db.update(schema.creditPricing)
      .set({
        cost: perSecond,
        description: def?.description || row.description,
        updatedAt: ts,
      })
      .where(eq(schema.creditPricing.action, action))
      .run()
  }
  setAppMeta(SEEDANCE_PER_SECOND_MIGRATION_KEY, ts)
}

/**
 * 修复：全局「视频最低 750」曾误抬升通道2「每秒单价」为 750。
 * 恢复为默认每秒单价（100），与按秒计费语义一致。
 */
export function fixSeedancePerSecondUnitFloor() {
  if (getAppMeta(SEEDANCE_UNIT_FLOOR_FIX_KEY)) return
  const ts = now()
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE,
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0,
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (!def) continue
    const [row] = db.select().from(schema.creditPricing).where(eq(schema.creditPricing.action, action)).all()
    // 仅纠正被抬到保底价的「单价」（≥750 的按秒项几乎一定是误伤）
    if (row && (row.cost ?? 0) >= 750) {
      updateCreditPricing(action, def.defaultCost, def.label, def.description)
    } else if (!row) {
      updateCreditPricing(action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(SEEDANCE_UNIT_FLOOR_FIX_KEY, ts)
}

/** Suno 配乐：按次 90 积分（历史迁移，保留） */
export function applySunoMusic90Pricing() {
  if (getAppMeta(SUNO_MUSIC_90_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.MUSIC_GENERATE_SUNO)
  updateCreditPricing(
    CREDIT_ACTIONS.MUSIC_GENERATE_SUNO,
    def?.defaultCost ?? 90,
    def?.label || 'Suno 配乐',
    def?.description || 'APIMart Suno 配乐生成（按次，默认 90 积分；一次通常返回 2 条候选）',
  )
  setAppMeta(SUNO_MUSIC_90_PRICING_KEY, now())
}

/** 配乐：按次 200 积分（历史迁移键名保留） */
export function applyMinimaxMusic200Pricing() {
  if (getAppMeta(MINIMAX_MUSIC_200_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.MUSIC_GENERATE_SUNO)
  updateCreditPricing(
    CREDIT_ACTIONS.MUSIC_GENERATE_SUNO,
    def?.defaultCost ?? 200,
    def?.label || '配乐生成',
    def?.description || 'APIMart 配乐（Flow Music / Suno，按次，默认 200 积分）',
  )
  setAppMeta(MINIMAX_MUSIC_200_PRICING_KEY, now())
}

/** 视频超分：暂定 6 积分/秒（15s=90） */
export function applyVideoUpscaleSeedvr26Pricing() {
  if (getAppMeta(VIDEO_UPSCALE_SEEDVR2_6_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_UPSCALE_SEEDVR2)
  const cost = def?.defaultCost ?? 6
  updateCreditPricing(
    CREDIT_ACTIONS.VIDEO_UPSCALE_SEEDVR2,
    cost,
    def?.label || '视频超分',
    def?.description || `工具箱 · 视频超分（按源视频秒数，默认 ${cost} 积分/秒；15s=90）`,
  )
  setAppMeta(VIDEO_UPSCALE_SEEDVR2_6_PRICING_KEY, now())
}

/** 通道8 橙星超分 2K：按次 40 积分 */
export function applyVideoUpscaleFunshion2kPricing() {
  if (getAppMeta(VIDEO_UPSCALE_FUNSHION_2K_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_UPSCALE_FUNSHION_2K)
  const cost = def?.defaultCost ?? 40
  updateCreditPricing(
    CREDIT_ACTIONS.VIDEO_UPSCALE_FUNSHION_2K,
    cost,
    def?.label || '通道8超分2K',
    def?.description || `通道8 · 橙星后处理超分固定 2K（按次，默认 ${cost} 积分）`,
  )
  setAppMeta(VIDEO_UPSCALE_FUNSHION_2K_PRICING_KEY, now())
}

/** 火山画质增强大模型：20 积分/秒（相对上游约 5 元/源分钟，本站约 12 元/源分钟） */
export function applyVideoUpscaleVolcEnhance20Pricing() {
  if (getAppMeta(VIDEO_UPSCALE_VOLC_ENHANCE_20_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_UPSCALE_VOLC_ENHANCE)
  const cost = def?.defaultCost ?? 20
  updateCreditPricing(
    CREDIT_ACTIONS.VIDEO_UPSCALE_VOLC_ENHANCE,
    cost,
    def?.label || '视频超分·火山大模型',
    def?.description || `工具箱 · 火山 AI MediaKit 画质增强大模型版（按源视频秒数，默认 ${cost} 积分/秒）`,
  )
  setAppMeta(VIDEO_UPSCALE_VOLC_ENHANCE_20_PRICING_KEY, now())
}

/** 去字幕/去水印：暂定 4 积分/秒 */
export function applySubtitleErase4Pricing() {
  if (getAppMeta(SUBTITLE_ERASE_4_PRICING_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.SUBTITLE_ERASE)
  const cost = def?.defaultCost ?? 4
  updateCreditPricing(
    CREDIT_ACTIONS.SUBTITLE_ERASE,
    cost,
    def?.label || '去字幕/去水印',
    def?.description || `工具箱 · RunningHub 去字幕/去水印（按源视频秒数，默认 ${cost} 积分/秒）`,
  )
  setAppMeta(SUBTITLE_ERASE_4_PRICING_KEY, now())
}

/** 通道2 Fast：统一按秒 50 积分 */
export function applyOfficialSeedanceFast50Pricing() {
  if (getAppMeta(OFFICIAL_SEEDANCE_FAST_50_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST)
  const cost = def?.defaultCost ?? OFFICIAL_SEEDANCE_FAST_CREDITS_PER_SECOND
  updateCreditPricing(
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST,
    cost,
    def?.label || '官方 Seedance 2.0 Fast（通道2）',
    def?.description || `通道2 锁定 Fast 480p，${cost} 积分/秒`,
  )
  setAppMeta(OFFICIAL_SEEDANCE_FAST_50_KEY, now())
}

/** 通道2 Fast：统一按秒 51 积分 */
export function applyOfficialSeedanceFast51Pricing() {
  if (getAppMeta(OFFICIAL_SEEDANCE_FAST_51_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST)
  const cost = def?.defaultCost ?? OFFICIAL_SEEDANCE_FAST_CREDITS_PER_SECOND
  updateCreditPricing(
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST,
    cost,
    def?.label || '官方 Seedance 2.0 Fast 普通（通道2）',
    def?.description || `通道2 Fast · 普通 480p，${cost} 积分/秒`,
  )
  setAppMeta(OFFICIAL_SEEDANCE_FAST_51_KEY, now())
}

/** 通道2 Fast 超分 720p：61 积分/秒 */
export function applyOfficialSeedanceFastHd61Pricing() {
  if (getAppMeta(OFFICIAL_SEEDANCE_FAST_HD_61_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST_HD)
  const cost = def?.defaultCost ?? OFFICIAL_SEEDANCE_FAST_HD_CREDITS_PER_SECOND
  updateCreditPricing(
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST_HD,
    cost,
    def?.label || '官方 Seedance 2.0 Fast 超分（通道2）',
    def?.description || `通道2 Fast · 超分 720p，${cost} 积分/秒`,
  )
  setAppMeta(OFFICIAL_SEEDANCE_FAST_HD_61_KEY, now())
}

/** 通道2 Seedance 2.0（标准版 · 480p）：80 积分/秒 */
export function applyOfficialSeedanceStandard80Pricing() {
  if (getAppMeta(OFFICIAL_SEEDANCE_2_0_80_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0)
  const cost = def?.defaultCost ?? OFFICIAL_SEEDANCE_2_0_CREDITS_PER_SECOND
  updateCreditPricing(
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0,
    cost,
    def?.label || '官方 Seedance 2.0',
    def?.description || `通道2 · Seedance 2.0 480p，${cost} 积分/秒`,
  )
  setAppMeta(OFFICIAL_SEEDANCE_2_0_80_KEY, now())
}

/** 通道2 Seedance 2.5：130 积分/秒 */
export function applyOfficialSeedance25Pricing() {
  if (getAppMeta(OFFICIAL_SEEDANCE_2_5_130_KEY)) return
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_5)
  const cost = def?.defaultCost ?? OFFICIAL_SEEDANCE_2_5_CREDITS_PER_SECOND
  updateCreditPricing(
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_5,
    cost,
    def?.label || '官方 Seedance 2.5（通道2）',
    def?.description || `通道2 · Seedance 2.5（4–30 秒），${cost} 积分/秒`,
  )
  setAppMeta(OFFICIAL_SEEDANCE_2_5_130_KEY, now())
}

/** 通道2：对齐通道9 时长×分辨率一口价，并写入 Mini */
export function applyOfficialChannel2AlignXingyuemengPricing() {
  if (getAppMeta(OFFICIAL_SEEDANCE_ALIGN_XINGYUEMENG_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0,
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_MINI,
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST_HD,
    CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_5,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (!def) continue
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(OFFICIAL_SEEDANCE_ALIGN_XINGYUEMENG_KEY, now())
}

export interface ChargeContext {
  summary?: string
  dramaId?: number
  episodeId?: number
  resourceType?: string
  resourceId?: number
  quantity?: number
  /** 按条/按次一口价（优先于单价 × quantity） */
  flatCost?: number
  metadata?: Record<string, unknown>
}

export interface ChargeResult {
  ok: boolean
  cost: number
  balance: number
  transactionId?: number
  message?: string
}

/** 通道4 VIP：80 积分/秒（覆盖 15s 上游 210）；短时长另有代码层最低 800 */
export function applyJimengVip80Min800Pricing() {
  if (getAppMeta(JIMENG_VIP_80_MIN800_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (!def) continue
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(JIMENG_VIP_80_MIN800_PRICING_KEY, now())
}

/** 通道4 VIP：有参考视频 130/秒；刷新文案并取消最低 800 */
export function applyJimengVipRefVideo130Pricing() {
  if (getAppMeta(JIMENG_VIP_REF_VIDEO_130_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (!def) continue
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(JIMENG_VIP_REF_VIDEO_130_PRICING_KEY, now())
}

/** 通道4 Fast：60→48（8折），并刷新兼容项文案 */
export function applyJimengFast80OffPricing() {
  if (getAppMeta(JIMENG_FAST_80_OFF_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (!def) continue
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(JIMENG_FAST_80_OFF_PRICING_KEY, now())
}

/** 通道4：对齐即梦官网实付（Fast 6 / VIP 14 / S2.5 720p=20；480p/1080p 由代码按分辨率换算） */
export function applyJimengOfficialSync20261012Pricing() {
  if (getAppMeta(JIMENG_OFFICIAL_SYNC_20261012_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_5,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (!def) continue
    updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
  }
  setAppMeta(JIMENG_OFFICIAL_SYNC_20261012_KEY, now())
}

/** 通道4：按秒计费（Fast VIP 标价 60·实收 48 / VIP 80 积分/秒） */
export function migrateJimengPricingToPerSecond() {
  if (getAppMeta(JIMENG_PER_SECOND_MIGRATION_KEY)) return
  const ts = now()
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST,
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (!def) continue
    const [row] = db.select().from(schema.creditPricing).where(eq(schema.creditPricing.action, action)).all()
    if (row) {
      db.update(schema.creditPricing)
        .set({
          cost: def.defaultCost,
          label: def.label,
          description: def.description,
          updatedAt: ts,
        })
        .where(eq(schema.creditPricing.action, action))
        .run()
    } else {
      db.insert(schema.creditPricing).values({
        action: def.action,
        label: def.label,
        description: def.description,
        cost: def.defaultCost,
        updatedAt: ts,
      }).run()
    }
  }
  setAppMeta(JIMENG_PER_SECOND_MIGRATION_KEY, ts)
}

/** 通道4：补齐 Seedance 2.5 按秒定价项 */
function migrateJimengSeedance25Pricing() {
  if (getAppMeta(JIMENG_SEEDANCE_25_PRICING_KEY)) return
  const ts = now()
  const action = CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_5
  const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
  if (!def) return
  const [row] = db.select().from(schema.creditPricing).where(eq(schema.creditPricing.action, action)).all()
  if (!row) {
    db.insert(schema.creditPricing).values({
      action: def.action,
      label: def.label,
      description: def.description,
      cost: def.defaultCost,
      updatedAt: ts,
    }).run()
  } else if (!row.cost || row.cost <= 0) {
    db.update(schema.creditPricing)
      .set({
        cost: def.defaultCost,
        label: def.label,
        description: def.description,
        updatedAt: ts,
      })
      .where(eq(schema.creditPricing.action, action))
      .run()
  }
  setAppMeta(JIMENG_SEEDANCE_25_PRICING_KEY, ts)
}

/** 通道4/5 S 2.5：按 VIP 未打折成本价重定价（均为 130 积分/秒 = 39 元/30s），覆盖旧默认 */
function migrateSeedance25CostBasedPricing() {
  if (getAppMeta(SEEDANCE_25_COST_BASED_PRICING_KEY)) return
  for (const action of [
    CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_5,
    CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_SEEDANCE_2_5,
  ]) {
    const def = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
    if (def) {
      updateCreditPricing(def.action, def.defaultCost, def.label, def.description)
    }
  }
  setAppMeta(SEEDANCE_25_COST_BASED_PRICING_KEY, now())
}

export function seedCreditPricing() {
  migrateSeedancePricingToPerSecond()
  fixSeedancePerSecondUnitFloor()
  migrateJimengPricingLabel()
  migrateAistarslabPricingFlat()
  migrateAistarslabRefVideoPricingLabel()
  const ts = now()
  for (const item of DEFAULT_CREDIT_PRICING) {
    const [existing] = db.select().from(schema.creditPricing).where(eq(schema.creditPricing.action, item.action)).all()
    if (existing) continue
    db.insert(schema.creditPricing).values({
      action: item.action,
      label: item.label,
      description: item.description,
      cost: item.defaultCost,
      updatedAt: ts,
    }).run()
  }
  migrateJimengPerModelPricing()
  migrateJimengPricingToPerSecond()
  migrateJimengSeedance25Pricing()
  migrateSeedance25CostBasedPricing()
  applyAigcccCreditPricingMigration()
}

/** 一次性将已有库中的积分单价同步到最新默认值（不覆盖管理员后续手动调整前的首次迁移） */
export function applyCreditPricingDefaultsIfNeeded() {
  seedCreditPricing()
  if (getAppMeta(CREDIT_PRICING_MIGRATION_KEY)) return

  for (const item of DEFAULT_CREDIT_PRICING) {
    updateCreditPricing(item.action, item.defaultCost, item.label, item.description)
  }
  setAppMeta(CREDIT_PRICING_MIGRATION_KEY, now())
}

export function getActionCost(action: string, quantity = 1): number {
  const [row] = db.select().from(schema.creditPricing).where(eq(schema.creditPricing.action, action)).all()
  const unit = row?.cost ?? DEFAULT_CREDIT_PRICING.find(item => item.action === action)?.defaultCost ?? 0
  const total = Math.max(0, unit * Math.max(1, quantity))
  return applyMinUserVideoCreditCost(total, action)
}

export function getUserBalance(userId: number): number {
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  return user?.creditsBalance ?? 0
}

export function listCreditPricing() {
  seedCreditPricing()
  const rows = db.select().from(schema.creditPricing).all()
  const labelMap = new Map(DEFAULT_CREDIT_PRICING.map(item => [item.action, item]))
  return rows
    .map(row => ({
      action: row.action,
      label: publicizeUpstreamModelCopy(row.label || labelMap.get(row.action as CreditAction)?.label || row.action),
      description: publicizeUpstreamModelCopy(row.description || labelMap.get(row.action as CreditAction)?.description || ''),
      cost: row.cost,
      updated_at: row.updatedAt,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
}

export function updateCreditPricing(action: string, cost: number, label?: string, description?: string) {
  const normalized = applyMinUserVideoCreditCost(Math.max(0, Math.floor(cost)), action)
  const ts = now()
  const [existing] = db.select().from(schema.creditPricing).where(eq(schema.creditPricing.action, action)).all()
  const fallback = DEFAULT_CREDIT_PRICING.find(item => item.action === action)
  if (existing) {
    db.update(schema.creditPricing).set({
      cost: normalized,
      label: label ?? existing.label,
      description: description ?? existing.description,
      updatedAt: ts,
    }).where(eq(schema.creditPricing.action, action)).run()
  } else {
    db.insert(schema.creditPricing).values({
      action,
      label: label || fallback?.label || action,
      description: description || fallback?.description || '',
      cost: normalized,
      updatedAt: ts,
    }).run()
  }
}

export function chargeCredits(userId: number, action: string, context: ChargeContext = {}): ChargeResult {
  const quantity = Math.max(1, context.quantity ?? 1)
  let cost = context.flatCost != null && Number.isFinite(context.flatCost)
    ? Math.max(0, Math.floor(context.flatCost))
    : getActionCost(action, quantity)
  cost = applyMinUserVideoCreditCost(cost, action)
  if (cost <= 0) {
    return { ok: true, cost: 0, balance: getUserBalance(userId) }
  }

  return db.transaction(() => {
    const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
    if (!user) return { ok: false, cost, balance: 0, message: '用户不存在' }

    const balance = user.creditsBalance ?? 0
    if (balance < cost) {
      return {
        ok: false,
        cost,
        balance,
        message: `本站积分不足：本次需要 ${cost} 积分，当前余额 ${balance} 积分（与上游厂商余额无关）`,
      }
    }

    const newBalance = balance - cost
    const ts = now()
    db.update(schema.users)
      .set({ creditsBalance: newBalance, updatedAt: ts })
      .where(eq(schema.users.id, userId))
      .run()

    const res = db.insert(schema.creditTransactions).values({
      userId,
      amount: -cost,
      balanceAfter: newBalance,
      type: 'charge',
      action,
      summary: context.summary || null,
      dramaId: context.dramaId ?? null,
      episodeId: context.episodeId ?? null,
      resourceType: context.resourceType || null,
      resourceId: context.resourceId ?? null,
      metadata: context.metadata ? JSON.stringify(context.metadata) : null,
      createdAt: ts,
    }).run()

    return {
      ok: true,
      cost,
      balance: newBalance,
      transactionId: Number(res.lastInsertRowid),
    }
  })
}

export interface RefundResult {
  ok: boolean
  cost: number
  balance: number
  transactionId?: number
  message?: string
  alreadyRefunded?: boolean
}

function parseTransactionMetadata(raw: string | null | undefined): Record<string, unknown> {
  if (!raw?.trim()) return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function findRefundForCharge(chargeTransactionId: number) {
  const refunds = db.select().from(schema.creditTransactions)
    .where(eq(schema.creditTransactions.type, 'refund'))
    .all()
  return refunds.find(row => parseTransactionMetadata(row.metadata).charge_tx_id === chargeTransactionId) || null
}

/** 将扣费交易退回用户余额（幂等：同一 charge 只退一次） */
export function refundCreditTransaction(
  chargeTransactionId: number,
  context: ChargeContext & { metadata?: Record<string, unknown> } = {},
): RefundResult | null {
  if (!chargeTransactionId) return null

  const existingRefund = findRefundForCharge(chargeTransactionId)
  if (existingRefund) {
    return {
      ok: true,
      cost: Math.abs(existingRefund.amount),
      balance: existingRefund.balanceAfter,
      transactionId: existingRefund.id,
      alreadyRefunded: true,
    }
  }

  const [charge] = db.select().from(schema.creditTransactions)
    .where(eq(schema.creditTransactions.id, chargeTransactionId))
    .all()
  if (!charge) return { ok: false, cost: 0, balance: 0, message: '扣费记录不存在' }
  if (charge.type !== 'charge') return { ok: false, cost: 0, balance: 0, message: '非扣费交易，无法退款' }

  const refundAmount = Math.abs(charge.amount)
  if (refundAmount <= 0) {
    return { ok: true, cost: 0, balance: getUserBalance(charge.userId) }
  }

  return db.transaction(() => {
    const [user] = db.select().from(schema.users).where(eq(schema.users.id, charge.userId)).all()
    if (!user) return { ok: false, cost: refundAmount, balance: 0, message: '用户不存在' }

    const balance = (user.creditsBalance ?? 0) + refundAmount
    const ts = now()
    db.update(schema.users)
      .set({ creditsBalance: balance, updatedAt: ts })
      .where(eq(schema.users.id, charge.userId))
      .run()

    const res = db.insert(schema.creditTransactions).values({
      userId: charge.userId,
      amount: refundAmount,
      balanceAfter: balance,
      type: 'refund',
      action: charge.action,
      summary: context.summary || `退款：${charge.summary || charge.action}`,
      dramaId: context.dramaId ?? charge.dramaId ?? null,
      episodeId: context.episodeId ?? charge.episodeId ?? null,
      resourceType: context.resourceType ?? charge.resourceType ?? null,
      resourceId: context.resourceId ?? charge.resourceId ?? null,
      metadata: JSON.stringify({
        charge_tx_id: chargeTransactionId,
        ...(context.metadata || {}),
      }),
      createdAt: ts,
    }).run()

    return {
      ok: true,
      cost: refundAmount,
      balance,
      transactionId: Number(res.lastInsertRowid),
    }
  })
}

function operatorMeta(operatorId: number) {
  const [op] = db.select().from(schema.users).where(eq(schema.users.id, operatorId)).all()
  return {
    operator_id: operatorId,
    operator_name: op?.displayName || op?.username || `用户#${operatorId}`,
  }
}

export function grantCredits(
  userId: number,
  amount: number,
  operatorId: number,
  summary?: string,
): ChargeResult {
  const delta = Math.floor(amount)
  if (delta <= 0) return { ok: false, cost: 0, balance: getUserBalance(userId), message: '充值积分必须大于 0' }

  return db.transaction(() => {
    const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
    if (!user) return { ok: false, cost: 0, balance: 0, message: '用户不存在' }

    const balance = (user.creditsBalance ?? 0) + delta
    const ts = now()
    db.update(schema.users)
      .set({ creditsBalance: balance, updatedAt: ts })
      .where(eq(schema.users.id, userId))
      .run()

    const res = db.insert(schema.creditTransactions).values({
      userId,
      amount: delta,
      balanceAfter: balance,
      type: 'grant',
      action: 'admin.grant',
      summary: summary || `管理员充值 ${delta} 积分`,
      metadata: JSON.stringify(operatorMeta(operatorId)),
      createdAt: ts,
    }).run()

    return { ok: true, cost: -delta, balance, transactionId: Number(res.lastInsertRowid) }
  })
}

export function deductCredits(
  userId: number,
  amount: number,
  operatorId: number,
  summary?: string,
): ChargeResult {
  const delta = Math.floor(amount)
  if (delta <= 0) return { ok: false, cost: 0, balance: getUserBalance(userId), message: '扣减积分必须大于 0' }

  return db.transaction(() => {
    const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
    if (!user) return { ok: false, cost: 0, balance: 0, message: '用户不存在' }

    const balance = user.creditsBalance ?? 0
    if (balance < delta) {
      return {
        ok: false,
        cost: delta,
        balance,
        message: `积分不足：需扣减 ${delta} 积分，当前余额 ${balance} 积分`,
      }
    }

    const newBalance = balance - delta
    const ts = now()
    db.update(schema.users)
      .set({ creditsBalance: newBalance, updatedAt: ts })
      .where(eq(schema.users.id, userId))
      .run()

    const res = db.insert(schema.creditTransactions).values({
      userId,
      amount: -delta,
      balanceAfter: newBalance,
      type: 'charge',
      action: 'admin.deduct',
      summary: summary || `管理员扣减 ${delta} 积分`,
      metadata: JSON.stringify(operatorMeta(operatorId)),
      createdAt: ts,
    }).run()

    return { ok: true, cost: delta, balance: newBalance, transactionId: Number(res.lastInsertRowid) }
  })
}

export function clearCredits(
  userId: number,
  operatorId: number,
  summary?: string,
): ChargeResult {
  return db.transaction(() => {
    const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
    if (!user) return { ok: false, cost: 0, balance: 0, message: '用户不存在' }

    const balance = user.creditsBalance ?? 0
    if (balance <= 0) {
      return { ok: true, cost: 0, balance: 0 }
    }

    const ts = now()
    db.update(schema.users)
      .set({ creditsBalance: 0, updatedAt: ts })
      .where(eq(schema.users.id, userId))
      .run()

    const res = db.insert(schema.creditTransactions).values({
      userId,
      amount: -balance,
      balanceAfter: 0,
      type: 'charge',
      action: 'admin.clear',
      summary: summary || `管理员清零积分（原余额 ${balance}）`,
      metadata: JSON.stringify({ ...operatorMeta(operatorId), cleared_balance: balance }),
      createdAt: ts,
    }).run()

    return { ok: true, cost: balance, balance: 0, transactionId: Number(res.lastInsertRowid) }
  })
}

export function grantCreditsFromPayment(
  userId: number,
  amount: number,
  meta: {
    orderNo: string
    provider: string
    amountYuan: number
    transactionId?: string | null
    source?: string
  },
): ChargeResult {
  const delta = Math.floor(amount)
  if (delta <= 0) return { ok: false, cost: 0, balance: getUserBalance(userId), message: '充值积分必须大于 0' }

  const existing = db.select().from(schema.creditTransactions)
    .where(eq(schema.creditTransactions.type, 'recharge'))
    .all()
    .find(row => {
      try {
        const parsed = row.metadata ? JSON.parse(row.metadata) : null
        return parsed?.order_no === meta.orderNo
      } catch {
        return false
      }
    })
  if (existing) {
    return { ok: true, cost: -delta, balance: existing.balanceAfter, transactionId: existing.id }
  }

  return db.transaction(() => {
    const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
    if (!user) return { ok: false, cost: 0, balance: 0, message: '用户不存在' }

    const balance = (user.creditsBalance ?? 0) + delta
    const ts = now()
    db.update(schema.users)
      .set({ creditsBalance: balance, updatedAt: ts })
      .where(eq(schema.users.id, userId))
      .run()

    const action = meta.provider === 'alipay' ? 'payment.alipay' : 'payment.wechat'
    const providerLabel = meta.provider === 'alipay' ? '支付宝' : '微信'
    const displayYuan = Number.isInteger(meta.amountYuan) ? String(meta.amountYuan) : meta.amountYuan.toFixed(2)

    const res = db.insert(schema.creditTransactions).values({
      userId,
      amount: delta,
      balanceAfter: balance,
      type: 'recharge',
      action,
      summary: `${providerLabel}支付充值 ${displayYuan} 元（${delta} 积分）`,
      metadata: JSON.stringify({
        order_no: meta.orderNo,
        provider: meta.provider,
        amount_yuan: meta.amountYuan,
        transaction_id: meta.transactionId || null,
        source: meta.source || 'notify',
      }),
      createdAt: ts,
    }).run()

    return { ok: true, cost: -delta, balance, transactionId: Number(res.lastInsertRowid) }
  })
}

const ADMIN_CREDIT_ACTIONS = new Set(['admin.grant', 'admin.deduct', 'admin.clear'])
const ADMIN_CREDIT_ACTION_LABELS: Record<string, string> = {
  'admin.grant': '管理员充值',
  'admin.deduct': '管理员扣减',
  'admin.clear': '管理员清零',
  [COMFY_QWEN_CREDIT_ACTIONS['1k']]: `${COMFY_QWEN_IMAGE_MODEL_LABEL} · 1K`,
  [COMFY_QWEN_CREDIT_ACTIONS['2k']]: `${COMFY_QWEN_IMAGE_MODEL_LABEL} · 2K`,
}

export function listCreditTransactions(opts: {
  userId?: number
  userIds?: number[]
  actions?: string[]
  adminOnly?: boolean
  limit?: number
  offset?: number
}) {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200)
  const offset = Math.max(opts.offset ?? 0, 0)
  const actionFilter = opts.adminOnly
    ? [...ADMIN_CREDIT_ACTIONS]
    : (opts.actions?.length ? opts.actions : null)

  // 显式空数组 = 无可见用户（如空团队），不能当成「全员」
  if (Array.isArray(opts.userIds) && opts.userIds.length === 0) {
    return { items: [], total: 0, limit, offset }
  }

  let query = db.select().from(schema.creditTransactions).orderBy(desc(schema.creditTransactions.createdAt))
  if (opts.userIds?.length) {
    query = query.where(inArray(schema.creditTransactions.userId, opts.userIds)) as typeof query
  } else if (opts.userId) {
    query = query.where(eq(schema.creditTransactions.userId, opts.userId)) as typeof query
  }
  let rows = query.all()
  if (actionFilter?.length) {
    const allowed = new Set(actionFilter)
    rows = rows.filter((row) => allowed.has(row.action))
  }

  // 管理员加减明细：不展示「给自己加减」的记录
  if (opts.adminOnly) {
    rows = rows.filter((row) => {
      try {
        const meta = row.metadata ? JSON.parse(row.metadata) : null
        const oid = Number(meta?.operator_id)
        if (Number.isFinite(oid) && oid > 0 && oid === row.userId) return false
      } catch { /* ignore */ }
      return true
    })
  }

  const slice = rows.slice(offset, offset + limit)
  const targetUserIds = [...new Set(slice.map(row => row.userId))]
  const operatorIds: number[] = []
  for (const row of slice) {
    try {
      const meta = row.metadata ? JSON.parse(row.metadata) : null
      const oid = Number(meta?.operator_id)
      if (Number.isFinite(oid) && oid > 0) operatorIds.push(oid)
    } catch { /* ignore */ }
  }
  const lookupIds = [...new Set([...targetUserIds, ...operatorIds])]
  const users = lookupIds.length
    ? db.select().from(schema.users).all().filter(u => lookupIds.includes(u.id))
    : []
  const userMap = new Map(users.map(u => [u.id, u]))
  const pricing = new Map(listCreditPricing().map(item => [item.action, item.label]))

  return {
    items: slice.map(row => {
      let meta: Record<string, unknown> | null = null
      try {
        meta = row.metadata ? JSON.parse(row.metadata) : null
      } catch {
        meta = null
      }
      const u = userMap.get(row.userId)
      const isAdminAction = ADMIN_CREDIT_ACTIONS.has(row.action)
      const operatorIdRaw = Number(meta?.operator_id)
      const operatorId = Number.isFinite(operatorIdRaw) && operatorIdRaw > 0
        ? operatorIdRaw
        : (isAdminAction ? null : row.userId)
      const operatorUser = operatorId != null ? userMap.get(operatorId) : null
      const operatorName = operatorUser?.displayName
        || operatorUser?.username
        || (typeof meta?.operator_name === 'string' ? meta.operator_name : null)
        || (operatorId != null ? `用户#${operatorId}` : null)
        || (isAdminAction ? '管理员' : (u?.displayName || u?.username || null))

      const baseLabel = publicizeUpstreamModelCopy(
        ADMIN_CREDIT_ACTION_LABELS[row.action]
        || pricing.get(row.action)
        || row.action,
      )
      let metaOut = meta
      if (metaOut && typeof metaOut === 'object') {
        metaOut = { ...metaOut }
        if (metaOut.model != null) metaOut.model = publicizeUpstreamModelCopy(String(metaOut.model))
      }
      return {
        id: row.id,
        user_id: row.userId,
        username: u?.username,
        display_name: u?.displayName || u?.username,
        operator_id: operatorId,
        operator_name: operatorName,
        amount: row.amount,
        balance_after: row.balanceAfter,
        type: row.type,
        action: row.action,
        action_label: row.type === 'refund'
          ? `${baseLabel}（退款）`
          : baseLabel,
        summary: publicizeUpstreamModelCopy(row.summary),
        drama_id: row.dramaId,
        episode_id: row.episodeId,
        resource_type: row.resourceType,
        resource_id: row.resourceId,
        metadata: metaOut,
        created_at: row.createdAt,
      }
    }),
    total: rows.length,
    limit,
    offset,
  }
}

export function ensureUserCredits(userId: number) {
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  if (!user) return
  if (user.creditsBalance == null) {
    db.update(schema.users)
      .set({ creditsBalance: DEFAULT_USER_CREDITS, updatedAt: now() })
      .where(eq(schema.users.id, userId))
      .run()
  }
}
