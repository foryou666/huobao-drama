import {
  lingluBillingUnit,
  lingluModelSpec,
  lingluUserYuan,
  lingluVideoModelLabel,
  resolveLingluUserCreditCost,
  resolveLingluUserCreditCostPerSecond,
} from '../constants/linglu.js'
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

/** 价格表顶部的活动通道价目。金额跟随后台可售型号。 */
export function buildSpecialOfferPriceHighlights(): SpecialPriceBlock[] {
  const policy = getSpecialOfferPolicy()
  const blocks: SpecialPriceBlock[] = []

  if (policy.enabled && policy.models.length) {
    blocks.push({
      id: 'video-special',
      title: '活动通道',
      path: '/videos/special',
      hint: 'Seedance 按条上游×2；Magi / minimax-h3 / wan-3 上游+10%；minimax-h3按条 2 元/条；minimax-h3 wudou 150积分/条',
      lines: policy.models.map((model) => {
        const spec = lingluModelSpec(model)
        const billing = lingluBillingUnit(model)
        if (model === 'minimax-h3-wudou') {
          return {
            name: lingluVideoModelLabel(model),
            price: '1.5元/条',
            detail: '150积分',
          }
        }
        if (billing === 'per_second') {
          const price = spec.resolutions
            .map(res => `${res} ${lingluUserYuan(model, res, 1)}元/秒`)
            .join(' / ')
          const credits = spec.resolutions
            .map(res => `${res} ${resolveLingluUserCreditCostPerSecond(model, res)}积分/秒`)
            .join(' / ')
          return {
            name: lingluVideoModelLabel(model),
            price,
            detail: credits,
          }
        }
        const price = spec.resolutions
          .map(res => `${res} ${lingluUserYuan(model, res)}元`)
          .join(' / ')
        const credits = spec.resolutions
          .map(res => `${res} ${resolveLingluUserCreditCost(model, res)}积分`)
          .join(' / ')
        return {
          name: lingluVideoModelLabel(model),
          price: `${price}/条`,
          detail: credits,
        }
      }),
    })
  }

  return blocks
}
