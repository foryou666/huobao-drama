import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')

// list_episodes execute
let i = s.indexOf('list_episodes:Ie({id:"list_episodes"')
console.log('=== list_episodes ===')
console.log(s.slice(i, i + 1200))

// how tool result message is built / sendAutomaticallyWhen
for (const n of [
  'sendAutomaticallyWhen',
  'lastAssistantMessageIsCompleteWithToolCalls',
  'tool-list_episodes',
  'state:"output-available"',
  'type:`tool-',
  'addToolOutput',
]) {
  let idx = 0
  let c = 0
  while (c < 3) {
    const j = s.indexOf(n, idx)
    if (j < 0) break
    console.log(`\n--- ${n} @${j} ---`)
    console.log(s.slice(Math.max(0, j - 100), j + 350).replace(/\n/g, ' '))
    idx = j + n.length
    c++
  }
}

// bd = edit_script impl?
i = s.indexOf('async function bd(')
if (i < 0) i = s.indexOf('function bd(')
console.log('\n=== bd ===', i)
console.log(s.slice(i, i + 2000))
