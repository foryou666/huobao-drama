/** @图片N / @视频N / @音频N */
export const PROMPT_REF_TAG_RE = /@(?:图片|视频|音频)\d+/g

export function supportsPromptRefHighlight() {
  return typeof CSS !== 'undefined' && typeof CSS.highlights !== 'undefined' && typeof Highlight !== 'undefined'
}

export function readEditablePromptText(root) {
  if (!root) return ''
  return String(root.innerText ?? '').replace(/\r\n/g, '\n')
}

export function writeEditablePromptText(root, text) {
  if (!root) return
  root.innerText = String(text ?? '')
}

export function getEditableCaretOffset(root) {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0 || !root) return 0
  const range = sel.getRangeAt(0)
  if (!root.contains(range.startContainer)) return 0
  const pre = range.cloneRange()
  pre.selectNodeContents(root)
  pre.setEnd(range.startContainer, range.startOffset)
  return pre.toString().length
}

export function setEditableCaretOffset(root, offset) {
  const sel = window.getSelection()
  if (!sel || !root) return
  const range = document.createRange()
  let remaining = Math.max(0, Number(offset) || 0)
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node) {
    const len = node.textContent?.length ?? 0
    if (remaining <= len) {
      range.setStart(node, remaining)
      range.collapse(true)
      sel.removeAllRanges()
      sel.addRange(range)
      return
    }
    remaining -= len
    node = walker.nextNode()
  }
  range.selectNodeContents(root)
  range.collapse(false)
  sel.removeAllRanges()
  sel.addRange(range)
}

export function syncPromptRefHighlights(root) {
  if (!root || !supportsPromptRefHighlight()) return
  const ranges = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node) {
    const content = node.textContent || ''
    PROMPT_REF_TAG_RE.lastIndex = 0
    let match = PROMPT_REF_TAG_RE.exec(content)
    while (match) {
      const range = new Range()
      range.setStart(node, match.index)
      range.setEnd(node, match.index + match[0].length)
      ranges.push(range)
      match = PROMPT_REF_TAG_RE.exec(content)
    }
    node = walker.nextNode()
  }
  if (ranges.length) {
    CSS.highlights.set('prompt-ref-tags', new Highlight(...ranges))
  } else {
    CSS.highlights.delete('prompt-ref-tags')
  }
}

export function clearPromptRefHighlights() {
  if (supportsPromptRefHighlight()) {
    CSS.highlights.delete('prompt-ref-tags')
  }
}

export function pastePlainTextIntoEditable(event) {
  event.preventDefault()
  const text = event.clipboardData?.getData('text/plain') ?? ''
  if (!text) return
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return
  sel.deleteFromDocument()
  sel.getRangeAt(0).insertNode(document.createTextNode(text))
  sel.collapseToEnd()
}
