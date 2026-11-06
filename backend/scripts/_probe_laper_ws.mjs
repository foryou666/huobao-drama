import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-useProjectEditorShell-oLks2MNN.js`, 'utf8')
// find saveNow definition
let idx = 0
let c = 0
while (c < 20) {
  const i = s.indexOf('saveNow', idx)
  if (i < 0) break
  const ctx = s.slice(Math.max(0, i - 40), i + 80)
  if (ctx.includes('saveNow:') || ctx.includes('saveNow=') || ctx.includes('saveNow,')) {
    console.log('\n@', i, ctx.replace(/\n/g, ' '))
  }
  idx = i + 7
  c++
}

// broader search in index for websocket loro
const idxFile = fs.readFileSync(`${process.env.TEMP}/laper-index.js`, 'utf8')
for (const n of [
  'lorosync.laper.ai',
  'LoroWebsocket',
  'loro-websocket',
  'EncodedUpdate',
  'doc-update',
  'doc_update',
  'awareness',
  'peerId',
  'joinRoom',
  'roomId',
]) {
  let p = 0
  let n2 = 0
  while (n2 < 3) {
    const i = idxFile.indexOf(n, p)
    if (i < 0) break
    console.log(`\n## ${n} @${i}`)
    console.log(idxFile.slice(Math.max(0, i - 100), i + 220).replace(/\n/g, ' '))
    p = i + n.length
    n2++
  }
}
