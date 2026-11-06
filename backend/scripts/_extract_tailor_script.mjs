import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.dirname(fileURLToPath(import.meta.url))
const xml = fs.readFileSync(path.join(root, '_tailor_docx/word/document.xml'), 'utf8')
const texts = [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1])
const full = texts
  .join('')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))

const out = path.join(root, '_tailor_script.txt')
fs.writeFileSync(out, full, 'utf8')
console.log('len', full.length)
const markers = [...full.matchAll(/第\s*([0-9一二三四五六七八九十百零〇两]+)\s*集/g)]
console.log('episode markers', markers.length)
console.log([...new Set(markers.map((m) => m[0]))].join(' | '))
console.log('---head---')
console.log(full.slice(0, 2500))
