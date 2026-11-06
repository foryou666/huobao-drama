import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')
// find agentKind assignments
for (const n of ['agentKind:', 'agent_kind:', 'setAgentKind', '"screenplay"', '"cinema"', "'screenplay'", "'cinema'"]) {
  let idx = 0
  let c = 0
  while (c < 8) {
    const i = s.indexOf(n, idx)
    if (i < 0) break
    console.log(`\n=== ${n} @${i} ===`)
    console.log(s.slice(Math.max(0, i - 80), i + 160).replace(/\n/g, ' '))
    idx = i + n.length
    c++
  }
}
