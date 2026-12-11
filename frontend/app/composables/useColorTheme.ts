import {
  applyColorTheme,
  persistColorTheme,
  resolveColorTheme,
  type ColorTheme,
} from '~/utils/color-theme'
import { getStoredUser } from '~/utils/auth-token'

const theme = ref<ColorTheme>('dark')

export function useColorTheme() {
  function syncFromUser(user?: { id?: number; created_at?: string | null } | null) {
    const next = resolveColorTheme({
      userId: user?.id ?? getStoredUser()?.id ?? null,
    })
    theme.value = next
    applyColorTheme(next)
  }

  function setTheme(next: ColorTheme) {
    if (typeof location !== 'undefined' && (location.hostname.toLowerCase() === 'b.yingguangai.com' || location.hostname.toLowerCase() === '1314.yingguangai.com')) {
      theme.value = 'light'
      applyColorTheme('light')
      return
    }
    theme.value = next
    persistColorTheme(next, getStoredUser()?.id ?? null)
  }

  return { theme, setTheme, syncFromUser }
}
