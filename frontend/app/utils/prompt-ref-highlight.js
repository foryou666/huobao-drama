import { PROMPT_REF_TAG_RE } from './prompt-editable.js'

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 将提示词中的 @图片N / @视频N / @音频N 包裹为高亮 span（供 v-html 镜像层使用） */
export function highlightPromptRefTags(text) {
  const escaped = escapeHtml(text)
  return escaped.replace(
    PROMPT_REF_TAG_RE,
    match => `<span class="composer-prompt-ref-tag">${match}</span>`,
  )
}
