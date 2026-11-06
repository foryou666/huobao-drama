import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.dirname(fileURLToPath(import.meta.url))
const full = fs.readFileSync(path.join(root, '_tailor_script.txt'), 'utf8')
const start = full.indexOf('第1集 夺店')
if (start < 0) throw new Error('cannot find 第1集 夺店')
const body = full.slice(start)

// Real episode heads: 第N集 + short title (2-12 CJK), not "第N集末"
const re = /第\s*(\d+)\s*集\s*([\u4e00-\u9fffA-Za-z0-9·（）()]{1,24}?)(?=本集钩子|【场景|△|出场：)/g
const matches = [...body.matchAll(re)]
console.log('heads', matches.length)
const seen = new Set()
const unique = []
for (const m of matches) {
  const n = Number(m[1])
  if (seen.has(n)) continue
  seen.add(n)
  unique.push({ n, title: m[2], index: m.index, raw: m[0] })
}
unique.sort((a, b) => a.index - b.index)
for (const u of unique) console.log(u.n, u.title, u.raw)

const missing = []
for (let i = 1; i <= 41; i++) if (!seen.has(i)) missing.push(i)
console.log('missing', missing)

const episodes = unique.map((u, i) => {
  const next = unique[i + 1]
  const content = body.slice(u.index, next ? next.index : body.length).trim()
  return {
    episode_number: u.n,
    title: `第${u.n}集 ${u.title}`.trim(),
    content,
    char_count: content.length,
  }
})
const out = path.join(root, '_tailor_episodes.json')
fs.writeFileSync(out, JSON.stringify({ episodes }, null, 2), 'utf8')
console.log('wrote', out, 'eps', episodes.length, 'chars', episodes.reduce((n, e) => n + e.char_count, 0))
