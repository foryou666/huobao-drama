<template>
  <div
    class="ip-cover"
    :class="{ compact }"
    :style="coverStyle"
    role="img"
    :aria-label="`${novel.title} 封面`"
  >
    <div class="ip-cover-spine" aria-hidden="true" />
    <div class="ip-cover-sheen" aria-hidden="true" />
    <span class="ip-cover-motif">{{ theme.motif || novel.genre }}</span>
    <div class="ip-cover-main">
      <h3 class="ip-cover-title">
        <span v-for="(line, idx) in titleLines" :key="idx">{{ line }}</span>
      </h3>
      <p class="ip-cover-author">{{ novel.author }}</p>
    </div>
    <span class="ip-cover-genre">{{ novel.genre }}</span>
  </div>
</template>

<script setup>
const props = defineProps({
  novel: { type: Object, required: true },
  compact: { type: Boolean, default: false },
})

const theme = computed(() => props.novel?.cover_theme || {})
const titleLines = computed(() => {
  const title = String(props.novel?.title || '').trim()
  if (title.length <= 6) return [title]
  const mid = Math.ceil(title.length / 2)
  return [title.slice(0, mid), title.slice(mid)]
})

function hexLuminance(hex) {
  const raw = String(hex || '').replace('#', '')
  if (raw.length < 6) return 0.2
  const r = Number.parseInt(raw.slice(0, 2), 16) / 255
  const g = Number.parseInt(raw.slice(2, 4), 16) / 255
  const b = Number.parseInt(raw.slice(4, 6), 16) / 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const coverStyle = computed(() => {
  const from = theme.value.from || '#243044'
  const to = theme.value.to || '#121722'
  const accent = theme.value.accent || '#d4a054'
  const avg = (hexLuminance(from) + hexLuminance(to)) / 2
  const ink = avg > 0.42 ? '#1a140c' : (theme.value.ink || '#f6f1e8')
  return {
    '--cover-from': from,
    '--cover-to': to,
    '--cover-ink': ink,
    '--cover-accent': accent,
  }
})
</script>

<style scoped>
.ip-cover {
  position: relative;
  aspect-ratio: 3 / 4;
  border-radius: 10px;
  overflow: hidden;
  background:
    radial-gradient(120% 80% at 20% 0%, color-mix(in srgb, var(--cover-accent) 28%, transparent), transparent 46%),
    linear-gradient(165deg, var(--cover-from) 0%, var(--cover-to) 100%);
  color: var(--cover-ink);
  box-shadow: 0 14px 28px rgba(24, 32, 48, 0.18), 0 2px 0 rgba(255,255,255,0.08) inset;
  isolation: isolate;
}
.ip-cover-spine {
  position: absolute;
  inset: 0 auto 0 0;
  width: 10px;
  background: linear-gradient(90deg, rgba(0,0,0,0.28), rgba(255,255,255,0.08) 40%, transparent);
  z-index: 2;
}
.ip-cover-sheen {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(115deg, transparent 42%, rgba(255,255,255,0.08) 50%, transparent 58%);
  pointer-events: none;
  z-index: 1;
}
.ip-cover-motif {
  position: absolute;
  top: 14px;
  right: 12px;
  font-size: 11px;
  letter-spacing: 0.16em;
  opacity: 0.72;
  font-family: var(--font-display);
}
.ip-cover-main {
  position: absolute;
  inset: 22% 14px 18%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  z-index: 2;
}
.ip-cover-title {
  margin: 0;
  color: var(--cover-ink) !important;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.45;
  letter-spacing: 0.08em;
  text-shadow: 0 2px 10px rgba(0,0,0,0.28);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ip-cover.compact .ip-cover-motif { display: none; }
.ip-cover.compact .ip-cover-title { font-size: 15px; letter-spacing: 0.05em; }
.ip-cover-author {
  margin: 12px 0 0;
  font-size: 12px;
  letter-spacing: 0.18em;
  opacity: 0.82;
}
.ip-cover-genre {
  position: absolute;
  left: 16px;
  bottom: 14px;
  font-size: 11px;
  padding: 3px 8px;
  border: 1px solid color-mix(in srgb, var(--cover-ink) 35%, transparent);
  border-radius: 999px;
  letter-spacing: 0.08em;
  z-index: 2;
}
.ip-cover.compact .ip-cover-genre { font-size: 10px; }
</style>
