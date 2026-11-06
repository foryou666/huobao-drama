/**
 * 剧本助手：本地抽出附件文本，走 JSON 对话接口，避开 multipart 解析失败。
 */

const TEXT_EXTS = new Set([
  '.txt', '.md', '.markdown', '.json', '.csv', '.tsv',
  '.log', '.html', '.htm', '.xml', '.srt', '.vtt', '.lrc',
])

function extOf(name) {
  const m = String(name || '').toLowerCase().match(/(\.[a-z0-9]+)$/)
  return m?.[1] || ''
}

function stripXml(xml) {
  return String(xml || '')
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function u16(view, offset) {
  return view.getUint16(offset, true)
}

function u32(view, offset) {
  return view.getUint32(offset, true)
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器无法解压 docx')
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const buf = await new Response(stream).arrayBuffer()
  return new Uint8Array(buf)
}

async function extractDocxText(buf) {
  const bytes = new Uint8Array(buf)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  while (offset + 30 < bytes.length) {
    if (bytes[offset] !== 0x50 || bytes[offset + 1] !== 0x4b || bytes[offset + 2] !== 0x03 || bytes[offset + 3] !== 0x04) {
      const next = bytes.indexOf(0x50, offset + 1)
      if (next < 0) break
      offset = next
      continue
    }
    const flags = u16(view, offset + 6)
    const method = u16(view, offset + 8)
    let compSize = u32(view, offset + 18)
    const nameLen = u16(view, offset + 26)
    const extraLen = u16(view, offset + 28)
    const nameStart = offset + 30
    const name = new TextDecoder('utf-8').decode(bytes.subarray(nameStart, nameStart + nameLen))
    let dataStart = nameStart + nameLen + extraLen
    if (name.replace(/\\/g, '/') === 'word/document.xml') {
      if ((flags & 8) && !compSize) {
        const marker = [0x50, 0x4b, 0x07, 0x08]
        let end = dataStart
        while (end + 4 <= bytes.length) {
          if (
            bytes[end] === marker[0]
            && bytes[end + 1] === marker[1]
            && bytes[end + 2] === marker[2]
            && bytes[end + 3] === marker[3]
          ) {
            compSize = end - dataStart
            break
          }
          end += 1
        }
        if (!compSize) throw new Error('docx 结构无法解析')
      }
      const payload = bytes.subarray(dataStart, dataStart + compSize)
      let xmlBytes = payload
      if (method === 8) xmlBytes = await inflateRaw(payload)
      else if (method !== 0) throw new Error('暂不支持该 docx 压缩方式')
      const xml = new TextDecoder('utf-8').decode(xmlBytes)
      const text = stripXml(xml)
      if (!text) throw new Error('docx 未读到文本内容')
      return text
    }
    offset = dataStart + (compSize || 0)
  }
  throw new Error('未找到 Word 正文')
}

export async function extractScriptAssistantLocalFile(file) {
  const filename = String(file?.name || 'file').trim() || 'file'
  const ext = extOf(filename)
  if (ext === '.doc') throw new Error('暂不支持 .doc，请另存为 .docx 或 .txt')
  if (ext === '.pdf') throw new Error('暂不支持 PDF，请导出为 .txt / .docx 后再上传')
  const buf = await file.arrayBuffer()
  if (!buf || !buf.byteLength) throw new Error(`${filename} 文件为空`)
  const head = new Uint8Array(buf.slice(0, 4))
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04
  let text = ''
  if (ext === '.docx' || (isZip && !TEXT_EXTS.has(ext))) {
    text = await extractDocxText(buf)
  } else if (TEXT_EXTS.has(ext) || ext === '') {
    text = new TextDecoder('utf-8', { fatal: false }).decode(buf)
    if (/[\u0000-\u0008]/.test(text.slice(0, 200))) {
      throw new Error(`暂不支持该格式：${ext || filename}`)
    }
  } else {
    throw new Error(`暂不支持该格式：${ext || filename}`)
  }
  text = String(text || '').replace(/\u0000/g, '').trim()
  if (!text) throw new Error(`${filename} 未读到文本内容`)
  if (text.length > 40000) text = `${text.slice(0, 40000)}\n…（已截断）`
  return { filename, text }
}
