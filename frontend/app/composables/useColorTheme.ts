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
    theme.value = next
    persistColorTheme(next, getStoredUser()?.id ?? null)
  }

  return { theme, setTheme, syncFromUser }
}
