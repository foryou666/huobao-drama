import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.dirname(fileURLToPath(import.meta.url))
const xml = fs.readFileSync(path.join(root, '_heiress_docx/word/document.xml'), 'utf8')
const texts = [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1])
const full = texts
  .join('')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))

const out = path.join(root, '_heiress_script.txt')
fs.writeFileSync(out, full, 'utf8')
console.log('len', full.length)
console.log(full.slice(0, 2000))
console.log('--- markers ---')
const markers = [...full.matchAll(/第\s*([0-9一二三四五六七八九十百零〇两]+)\s*集/g)]
console.log('count', markers.length)
console.log([...new Set(markers.map((m) => m[0]))].slice(0, 50).join(' | '))
