import { bootColorThemeFromStorage } from '~/utils/color-theme'

export default defineNuxtPlugin(() => {
  bootColorThemeFromStorage()
})
