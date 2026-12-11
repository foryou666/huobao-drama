export type ColorTheme = 'light' | 'dark'

/** v2：全员默认深色；旧版 light 记忆不再沿用。 */
export const COLOR_THEME_STORAGE_KEY = 'yingguang-color-theme:v2'
export const COLOR_THEME_USER_KEY_PREFIX = 'yingguang-color-theme:v2:u:'

const DEFAULT_THEME: ColorTheme = 'dark'
const LIGHT_ONLY_CHANNEL_HOSTS = new Set(['b.yingguangai.com', '1314.yingguangai.com'])

function isLightOnlyChannelDocument(): boolean {
  if (typeof location === 'undefined') return false
  return LIGHT_ONLY_CHANNEL_HOSTS.has(location.hostname.toLowerCase())
}

function isTheme(value: unknown): value is ColorTheme {
  return value === 'light' || value === 'dark'
}

function readJsonUser(): { id?: number } | null {
  try {
    const raw = localStorage.getItem('hg_auth_user')
    if (!raw) return null
    const parsed = JSON.parse(raw) as { id?: number }
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function applyColorTheme(theme: ColorTheme) {
  if (typeof document === 'undefined') return
  document.documentElement.setAttribute('data-theme', theme)
  document.documentElement.style.colorScheme = theme
}

export function readSavedColorTheme(userId?: number | null): ColorTheme | null {
  if (typeof localStorage === 'undefined') return null
  if (userId != null) {
    const perUser = localStorage.getItem(COLOR_THEME_USER_KEY_PREFIX + userId)
    if (isTheme(perUser)) return perUser
  }
  const device = localStorage.getItem(COLOR_THEME_STORAGE_KEY)
  return isTheme(device) ? device : null
}

export function persistColorTheme(theme: ColorTheme, userId?: number | null) {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(COLOR_THEME_STORAGE_KEY, theme)
  if (userId != null) {
    localStorage.setItem(COLOR_THEME_USER_KEY_PREFIX + userId, theme)
  }
  applyColorTheme(theme)
}

export function resolveColorTheme(opts?: { userId?: number | null }): ColorTheme {
  if (isLightOnlyChannelDocument()) return 'light'
  const userId = opts?.userId ?? readJsonUser()?.id ?? null
  return readSavedColorTheme(userId) || DEFAULT_THEME
}

export function bootColorThemeFromStorage() {
  applyColorTheme(resolveColorTheme())
}

/** Inline head script — keep in sync with resolveColorTheme()（用户 key 优先于设备 key）。 */
export const COLOR_THEME_BOOT_SCRIPT = `(function(){try{var h=(location.hostname||'').toLowerCase();if(h==='b.yingguangai.com'||h==='1314.yingguangai.com'){document.documentElement.setAttribute('data-theme','light');document.documentElement.style.colorScheme='light';return}var t=null;var u=null;try{u=JSON.parse(localStorage.getItem('hg_auth_user')||'null')}catch(e){}if(u&&u.id){var uk=localStorage.getItem('yingguang-color-theme:v2:u:'+u.id);if(uk==='dark'||uk==='light')t=uk}if(!t){var d=localStorage.getItem('yingguang-color-theme:v2');if(d==='dark'||d==='light')t=d}if(!t)t='dark';document.documentElement.setAttribute('data-theme',t);document.documentElement.style.colorScheme=t}catch(e){}})();`
