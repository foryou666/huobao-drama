import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const t = fs.readFileSync(path.join(root, 'backend/scripts/_kongcheng_script.txt'), 'utf8')
const lines = t.split(/\r?\n/)
const eps = []
let cur = null
for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(/^第\s*(\d+)\s*集\s*$/)
  if (m) {
    if (cur) eps.push(cur)
    cur = { n: +m[1], start: i + 1, dialogues: [], actions: 0, scenes: [] }
    continue
  }
  if (!cur) continue
  const sm = lines[i].match(/^(\d+)、(.+?)\s+(内|外)\/(日|夜)/)
  if (sm) cur.scenes.push({ no: sm[1], loc: sm[2], tod: sm[4] })
  if (lines[i].startsWith('△')) { cur.actions++; continue }
  const d = lines[i].match(/^(.+?)：(.+)$/)
  if (d && !/^第/.test(d[1]) && !/^\d+、/.test(d[1]) && !d[1].includes('出场')) {
    cur.dialogues.push({ who: d[1].replace(/[（(].*/, '').trim(), line: d[2].trim(), raw: lines[i] })
  }
}
if (cur) eps.push(cur)
for (let i = 0; i < eps.length; i++) {
  eps[i].end = i + 1 < eps.length ? eps[i + 1].start - 1 : lines.length
}
console.log('total_eps', eps.length)
console.log(eps.map((e) => `ep${String(e.n).padStart(2)} dlg=${String(e.dialogues.length).padStart(3)} act=${String(e.actions).padStart(3)} scenes=${e.scenes.map((s) => s.loc).join('|')}`).join('\n'))
const rem = eps.filter((e) => e.n >= 6)
const totalDlg = rem.reduce((a, e) => a + e.dialogues.length, 0)
console.log('remaining_eps', rem.length, 'total_dlg', totalDlg, 'est_shots_15s', Math.ceil(totalDlg / 6))

// dump ep6-15 dialogue for planning
fs.writeFileSync(
  path.join(root, 'backend/scripts/_kongcheng_ep_dialogue_index.json'),
  JSON.stringify(
    eps.map((e) => ({
      n: e.n,
      start: e.start,
      end: e.end,
      scenes: e.scenes,
      dialogues: e.dialogues,
      actions: e.actions,
    })),
    null,
    2,
  ),
)
console.log('wrote dialogue index')
