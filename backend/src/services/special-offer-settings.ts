import { getAppMeta, setAppMeta } from '../db/index.js'
import {
  DEFAULT_SPECIAL_OFFER_POLICY,
  sanitizeSpecialOfferPolicy,
  type SpecialOfferPolicy,
} from '../constants/special-offer-policy.js'

const META_KEY = 'special_offer_policy_v1'

export function getSpecialOfferPolicy(): SpecialOfferPolicy {
  try {
    const raw = getAppMeta(META_KEY)
    if (!raw) return { ...DEFAULT_SPECIAL_OFFER_POLICY, hold_minutes: [...DEFAULT_SPECIAL_OFFER_POLICY.hold_minutes], models: [...DEFAULT_SPECIAL_OFFER_POLICY.models], resolutions: [...DEFAULT_SPECIAL_OFFER_POLICY.resolutions], special2_models: [...DEFAULT_SPECIAL_OFFER_POLICY.special2_models] }
    return sanitizeSpecialOfferPolicy(JSON.parse(raw))
  } catch {
    return sanitizeSpecialOfferPolicy(null)
  }
}

export function saveSpecialOfferPolicy(raw: unknown): SpecialOfferPolicy {
  const next = sanitizeSpecialOfferPolicy(raw)
  setAppMeta(META_KEY, JSON.stringify(next))
  return next
}
