/**
 * 剧本助手附件：抽取纯文本，拼进对话 prompt；图片落盘供看图分析
 */
import zlib from 'node:zlib'
import mammoth from 'mammoth'
import {
  compressLocalImageFile,
  getAbsolutePath,
  saveUploadedFile,
} from '../utils/storage.js'

export const SCRIPT_ASSISTANT_MAX_FILES = 5
export const SCRIPT_ASSISTANT_MAX_FILE_BYTES = 8 * 1024 * 1024
export const SCRIPT_ASSISTANT_EXTRACT_MAX_CHARS = 40000

const TEXT_EXTS = new Set([
  '.txt', '.md', '.markdown', '.json', '.csv', '.tsv',
  '.log', '.html', '.htm', '.xml', '.srt', '.vtt', '.lrc',
])

export const SCRIPT_ASSISTANT_IMAGE_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.heic',
])

export type ScriptAssistantAttachment = {
  filename: string
  text?: string
  kind?: 'text' | 'image'
  url?: string
  mime?: string
}

export function isScriptAssistantImageFilename(filename: string, mime?: string) {
  const ext = extOf(filename)
  if (SCRIPT_ASSISTANT_IMAGE_EXTS.has(ext)) return true
  return /^image\//i.test(String(mime || ''))
}

function extOf(name: string) {
  const m = String(name || '').toLowerCase().match(/(\.[a-z0-9]+)$/)
  return m?.[1] || ''
}

function looksLikeZip(buf: Buffer) {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04
}

function extractDocxXmlViaZip(buf: Buffer): string | null {
  let offset = 0
  while (offset + 30 < buf.length) {
    if (buf[offset] !== 0x50 || buf[offset + 1] !== 0x4b || buf[offset + 2] !== 0x03 || buf[offset + 3] !== 0x04) {
      const next = buf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), offset + 1)
      if (next < 0) break
      offset = next
      continue
    }
    const flags = buf.readUInt16LE(offset + 6)
    const method = buf.readUInt16LE(offset + 8)
    let compSize = buf.readUInt32LE(offset + 18)
    const nameLen = buf.readUInt16LE(offset + 26)
    const extraLen = buf.readUInt16LE(offset + 28)
    const name = buf.slice(offset + 30, offset + 30 + nameLen).toString('utf8').replace(/\\/g, '/')
    const dataStart = offset + 30 + nameLen + extraLen
    if (name === 'word/document.xml') {
      if ((flags & 8) && !compSize) {
        const marker = Buffer.from([0x50, 0x4b, 0x07, 0x08])
        const found = buf.indexOf(marker, dataStart)
        if (found < dataStart) return null
        compSize = found - dataStart
      }
      const payload = buf.slice(dataStart, dataStart + compSize)
      try {
        if (method === 0) return payload.toString('utf8')
        if (method === 8) return zlib.inflateRawSync(payload).toString('utf8')
      } catch {
        return null
      }
      return null
    }
    offset = dataStart + (compSize || 0)
  }
  return null
}

function stripXml(xml: string) {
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

export async function extractScriptAssistantFileText(opts: {
  filename: string
  buffer: Buffer
}): Promise<{ filename: string; text: string }> {
  const filename = String(opts.filename || 'file').trim() || 'file'
  const buf = opts.buffer
  if (!buf?.length) throw new Error(`${filename} 文件为空`)
  if (buf.length > SCRIPT_ASSISTANT_MAX_FILE_BYTES) {
    throw new Error(`${filename} 超过 ${Math.round(SCRIPT_ASSISTANT_MAX_FILE_BYTES / 1024 / 1024)}MB`)
  }

  const ext = extOf(filename)
  let text = ''
  const asDocx = ext === '.docx' || (looksLikeZip(buf) && ext !== '.zip')

  if (asDocx) {
    try {
      const result = await mammoth.extractRawText({ buffer: buf })
      text = String(result?.value || '').trim()
    } catch {
      text = ''
    }
    if (!text) {
      const xml = extractDocxXmlViaZip(buf)
      text = xml ? stripXml(xml) : ''
    }
  } else if (TEXT_EXTS.has(ext) || ext === '') {
    text = buf.toString('utf8')
  } else if (ext === '.doc') {
    throw new Error('暂不支持 .doc，请另存为 .docx 或 .txt')
  } else if (ext === '.pdf') {
    throw new Error('暂不支持 PDF，请导出为 .txt / .docx 后再上传')
  } else if (isScriptAssistantImageFilename(filename)) {
    throw new Error(`${filename} 是图片，请走图片上传`)
  } else {
    // 兜底按 utf8 试读
    text = buf.toString('utf8')
    if (/[\u0000-\u0008]/.test(text.slice(0, 200))) {
      throw new Error(`暂不支持该格式：${ext || filename}`)
    }
  }

  text = text.replace(/\u0000/g, '').trim()
  if (!text) throw new Error(`${filename} 未读到文本内容`)
  if (text.length > SCRIPT_ASSISTANT_EXTRACT_MAX_CHARS) {
    text = `${text.slice(0, SCRIPT_ASSISTANT_EXTRACT_MAX_CHARS)}\n…（已截断）`
  }
  return { filename, text }
}

export function formatAttachmentsForPrompt(
  files: Array<{ filename: string; text?: string }>,
): string {
  const textFiles = files.filter((f) => String(f.text || '').trim())
  if (!textFiles.length) return ''
  return textFiles.map((f, i) => (
    `【附件${i + 1}：${f.filename}】\n${f.text}`
  )).join('\n\n')
}

export async function saveScriptAssistantImage(opts: {
  filename: string
  buffer: Buffer
}): Promise<{ filename: string; kind: 'image'; url: string; mime: string }> {
  const filename = String(opts.filename || 'image.png').trim() || 'image.png'
  const buf = opts.buffer
  if (!buf?.length) throw new Error(`${filename} 文件为空`)
  if (buf.length > SCRIPT_ASSISTANT_MAX_FILE_BYTES) {
    throw new Error(`${filename} 超过 ${Math.round(SCRIPT_ASSISTANT_MAX_FILE_BYTES / 1024 / 1024)}MB`)
  }
  const copy = Buffer.from(buf)
  const relative = await saveUploadedFile(
    copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength) as ArrayBuffer,
    'script-assistant',
    filename,
  )
  return {
    filename,
    kind: 'image',
    url: relative,
    mime: 'image/jpeg',
  }
}

export async function scriptAssistantImageToDataUrl(relativePath: string): Promise<string | null> {
  const abs = getAbsolutePath(relativePath)
  const compressed = await compressLocalImageFile(abs, {
    maxWidth: 1280,
    maxHeight: 1280,
    quality: 76,
    maxBytes: 1.5 * 1024 * 1024,
  })
  if (!compressed?.buffer?.length) return null
  return `data:${compressed.contentType || 'image/jpeg'};base64,${compressed.buffer.toString('base64')}`
}

export { stripXml }
