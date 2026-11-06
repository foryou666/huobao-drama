import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')
const j = s.indexOf('function El(')
console.log('=== El ===')
console.log(s.slice(j, j + 1500))

// Tl message transform
const t = s.indexOf('function Tl(')
console.log('\n=== Tl ===')
console.log(s.slice(t, t + 800))

// agentKind values
for (const n of ['screenplay', 'cinema', 'agentKind', 'agent_kind']) {
  let idx = 0
  let c = 0
  while (c < 4) {
    const i = s.indexOf(n, idx)
    if (i < 0) break
    if (n === 'screenplay' || n === 'cinema') {
      console.log(`\n--- ${n} @${i} ---`)
      console.log(s.slice(Math.max(0, i - 60), i + 120).replace(/\n/g, ' '))
    }
    idx = i + n.length
    c++
  }
}
