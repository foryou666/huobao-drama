import fs from 'node:fs'

const html = fs.readFileSync(`${process.env.TEMP}/laper.html`, 'utf8')
const assets = [...html.matchAll(/\/assets\/[A-Za-z0-9_.-]+\.js/g)].map((m) => m[0])
const uniq = [...new Set(assets)]
const hits = uniq.filter((p) => /loro|sync|crdt|collab|yjs|provider/i.test(p))
console.log('loro-ish assets', hits.join('\n'))
console.log('total assets', uniq.length)

// also search downloaded shell for WebSocket send patterns near loro
const s = fs.readFileSync(`${process.env.TEMP}/laper-useProjectEditorShell-oLks2MNN.js`, 'utf8')
for (const n of ['new WebSocket', '.send(', 'binaryType', 'arraybuffer', 'Uint8Array', 'ws://', 'wss://']) {
  let idx = 0
  let c = 0
  while (c < 5) {
    const i = s.indexOf(n, idx)
    if (i < 0) break
    console.log(`\n${n} @${i}`)
    console.log(s.slice(Math.max(0, i - 80), i + 180).replace(/\n/g, ' '))
    idx = i + n.length
    c++
  }
}
