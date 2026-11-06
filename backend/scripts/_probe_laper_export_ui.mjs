import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-export.js`, 'utf8')

// dump export modal options region
const i = s.indexOf('id:"script",labelKey:"export.targetScript"')
console.log('=== targets ===')
console.log(s.slice(i - 200, i + 1200))

const j = s.indexOf('oe=[{id:"hollywood"')
console.log('\n=== formats region ===')
console.log(s.slice(j - 100, j + 1500))

// find how export is invoked
for (const n of ['exportToAsianTxt', 'exportToTxt', 'handleExport', 'onExport', 'runExport', 'doExport']) {
  let idx = 0
  let c = 0
  while (c < 3) {
    const k = s.indexOf(n, idx)
    if (k < 0) break
    console.log(`\n--- ${n} @${k} ---`)
    console.log(s.slice(Math.max(0, k - 120), k + 280).replace(/\n/g, ' '))
    idx = k + n.length
    c++
  }
}
