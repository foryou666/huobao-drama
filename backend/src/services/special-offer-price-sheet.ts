import { CREDITS_PER_YUAN } from '../constants/credit-actions.js'
import { blobdrawVideoModelLabel } from '../constants/blobdraw.js'
import {
  SPECIAL_OFFER_CREDITS_PER_SECOND,
  SPECIAL_OFFER_YUAN_PER_SECOND,
} from '../constants/special-offer-channel.js'
import {
  resolveSpecialOffer2UserCreditCost,
  specialOffer2BillingUnit,
  specialOffer2PerSecondRate,
} from '../constants/special-offer-policy.js'
import { sparkHubDurationBounds, sparkHubVideoModelLabel } from '../constants/spark-hub.js'
import { getSpecialOfferPolicy } from './special-offer-settings.js'

export interface SpecialPriceLine {
  name: string
  price: string
  detail: string
}

export interface SpecialPriceBlock {
  id: string
  title: string
  path: string
  hint: string
  lines: SpecialPriceLine[]
}

function yuanText(credits: number): string {
  const yuan = Math.round((Number(credits) / CREDITS_PER_YUAN) * 100) / 100
  if (!Number.isFinite(yuan)) return '0'
  if (Number.isInteger(yuan)) return String(yuan)
  return yuan.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

/** 价格表顶部的特价价目。金额跟随后台加价和可售型号。 */
export function buildSpecialOfferPriceHighlights(): SpecialPriceBlock[] {
  const policy = getSpecialOfferPolicy()
  const blocks: SpecialPriceBlock[] = []

  if (policy.enabled && policy.models.length) {
    blocks.push({
      id: 'video-special',
      title: '特价通道',
      path: '/videos/special',
      hint: '按视频秒数计费',
      lines: policy.models.map((model) => {
        const bounds = sparkHubDurationBounds(model)
        return {
          name: sparkHubVideoModelLabel(model),
          price: `${SPECIAL_OFFER_YUAN_PER_SECOND} 元/秒`,
          detail: `${SPECIAL_OFFER_CREDITS_PER_SECOND} 积分/秒 · 最长 ${bounds.max} 秒`,
        }
      }),
    })
  }

  if (policy.special2_enabled && policy.special2_models.length) {
    const markup = policy.special2_markup_percent
    blocks.push({
      id: 'video-special-2',
      title: '特价通道2',
      path: '/videos/special-2',
      hint: '按型号计费，不限每日条数',
      lines: policy.special2_models.map((model) => {
        if (specialOffer2BillingUnit(model) === 'second') {
          const rate = specialOffer2PerSecondRate(model, markup) || 0
          return {
            name: blobdrawVideoModelLabel(model),
            price: `${yuanText(rate)} 元/秒`,
            detail: `${rate} 积分/秒`,
          }
        }
        const cost = resolveSpecialOffer2UserCreditCost(model, undefined, markup)
        return {
          name: blobdrawVideoModelLabel(model),
          price: `${yuanText(cost)} 元/条`,
          detail: `${cost} 积分/条`,
        }
      }),
    })
  }

  return blocks
}
