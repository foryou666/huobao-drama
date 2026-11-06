import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const main = path.join(dir, 'kongcheng-ep1-spark-on-server.mjs')
const frag = path.join(dir, '_kongcheng_ep1_shots_v3.fragment.js')
let s = fs.readFileSync(main, 'utf8')
let shots = fs.readFileSync(frag, 'utf8')
// fragment uses \${ so it stays literal in file; convert to real ${ for template literals
shots = shots.replace(/\\\$\{/g, '${')
const start = s.indexOf('const SHOTS = [')
const end = s.indexOf('const EP1_SCRIPT')
if (start < 0 || end < 0) throw new Error('markers missing')
fs.writeFileSync(main, s.slice(0, start) + shots + '\n\n' + s.slice(end))
console.log('patched', shots.includes('座位锁v3'), (shots.match(/\$\{CABIN_LOCK\}/g) || []).length)
