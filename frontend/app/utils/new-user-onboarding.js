/** 新用户 / 空项目引导（localStorage，不影响服务端） */

const DISMISS_KEY = 'yg-onboarding-dismissed-v1'
const WELCOME_TOAST_KEY = 'yg-welcome-toast-shown-v1'

export function isOnboardingDismissed() {
  if (typeof localStorage === 'undefined') return true
  return localStorage.getItem(DISMISS_KEY) === '1'
}

export function dismissOnboarding() {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(DISMISS_KEY, '1')
}

export function shouldShowWelcomeToast() {
  if (typeof localStorage === 'undefined') return false
  return localStorage.getItem(WELCOME_TOAST_KEY) !== '1'
}

export function markWelcomeToastShown() {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(WELCOME_TOAST_KEY, '1')
}

/** 示例提示词（一键填入） */
export const NEWBIE_EXAMPLE_PROMPTS = [
  '近景，年轻女孩站在雨夜霓虹街道，微微抬头，头发被风吹起，电影感光影，浅景深',
  '中景跟拍，男子快步走进咖啡馆，推开门铃响起，暖黄室内光与室外冷调对比',
  '航拍远景，日出时分海浪拍打礁石，金色阳光铺满海面，空灵氛围',
]
