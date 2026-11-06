import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-useProjectEditorShell-oLks2MNN.js`, 'utf8')

for (const n of [
  'history/save',
  'saveNow',
  'function save',
  'commitVersion',
  'export({mode:"snapshot"',
  'snapshot:',
  'reconnectWs',
  'syncStatus',
]) {
  let idx = 0
  let c = 0
  while (c < 4) {
    const i = s.indexOf(n, idx)
    if (i < 0) break
    console.log(`\n=== ${n} @${i} ===`)
    console.log(s.slice(Math.max(0, i - 120), i + 400).replace(/\n/g, ' '))
    idx = i + n.length
    c++
  }
}

// also search index for room join / update push
const idx = fs.readFileSync(`${process.env.TEMP}/laper-index.js`, 'utf8')
for (const n of [
  'loro/room',
  '/api/v1/sync',
  'pushUpdate',
  'sendUpdate',
  'binaryUpdate',
  'ephemeral',
]) {
  const i = idx.indexOf(n)
  console.log(`\n## index ${n}`, i)
  if (i >= 0) console.log(idx.slice(Math.max(0, i - 100), i + 250).replace(/\n/g, ' '))
}
