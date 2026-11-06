import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-useProjectEditorShell-oLks2MNN.js`, 'utf8')
const i = s.indexOf('wss://lorosync.laper.ai')
console.log(s.slice(Math.max(0, i - 500), i + 2000))

console.log('\n\n===== paths =====')
const paths = [...s.matchAll(/["'`](\/api\/v1\/loro\/[^"'`]+)["'`]/g)].map((m) => m[1])
console.log([...new Set(paths)].join('\n'))
