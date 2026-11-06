import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.dirname(fileURLToPath(import.meta.url))
const xml = fs.readFileSync(path.join(root, '_kongcheng_docx/word/document.xml'), 'utf8')
const paras = xml.split(/<\/w:p>/)
const lines = []
for (const p of paras) {
  const texts = [...p.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1])
  if (!texts.length) {
    lines.push('')
    continue
  }
  lines.push(
    texts
      .join('')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))),
  )
}
const full = lines.join('\n').replace(/\n{3,}/g, '\n\n')
fs.writeFileSync(path.join(root, '_kongcheng_script.txt'), full, 'utf8')
console.log('len', full.length, 'lines', lines.length)
const markers = [...full.matchAll(/第\s*([0-9一二三四五六七八九十百零〇两]{1,8})\s*集/g)]
console.log('markers', markers.length)
console.log([...new Set(markers.map((m) => m[0]))].slice(0, 80).join(' | '))
console.log('\n===== HEAD 2500 =====\n')
console.log(full.slice(0, 2500))
const idx1 = full.search(/第\s*1\s*集|第一集/)
const idx2 = full.search(/第\s*2\s*集|第二集/)
console.log('\n===== EP1 slice =====')
console.log('idx1', idx1, 'idx2', idx2)
if (idx1 >= 0) {
  const ep1 = full.slice(idx1, idx2 > idx1 ? idx2 : idx1 + 4000)
  fs.writeFileSync(path.join(root, '_kongcheng_script_ep1.txt'), ep1, 'utf8')
  console.log(ep1.slice(0, 3500))
}
