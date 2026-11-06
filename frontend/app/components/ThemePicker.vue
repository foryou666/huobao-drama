<template>
  <div class="theme-picker" role="group" aria-label="界面颜色">
    <button
      type="button"
      class="theme-swatch is-light"
      :class="{ active: theme === 'light' }"
      :aria-pressed="theme === 'light'"
      title="浅色"
      @click="setTheme('light')"
    />
    <button
      type="button"
      class="theme-swatch is-dark"
      :class="{ active: theme === 'dark' }"
      :aria-pressed="theme === 'dark'"
      title="深色"
      @click="setTheme('dark')"
    />
  </div>
</template>

<script setup>
const { theme, setTheme } = useColorTheme()
</script>

<style scoped>
.theme-picker {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  background: none;
  border: none;
  flex-shrink: 0;
}
.theme-swatch {
  width: 12px;
  height: 12px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--text-0) 22%, var(--border));
  cursor: pointer;
  transition: box-shadow 0.15s var(--ease-out);
}
.theme-swatch.is-light {
  background: #f4f4f4;
}
.theme-swatch.is-dark {
  background: #1a1a1a;
}
.theme-swatch:hover {
  border-color: var(--text-2);
}
.theme-swatch.active {
  box-shadow: 0 0 0 1.5px var(--accent);
}
</style>
