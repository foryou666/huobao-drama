import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')
const needles = [
  'toolName',
  'onToolCall',
  'execute:',
  'agent_kind',
  'session_id',
  'project_id',
  'tools:',
  'editScript',
  'apply',
  'replace',
  'insert',
]
for (const n of needles) {
  let idx = 0
  let c = 0
  while (c < 5) {
    const i = s.indexOf(n, idx)
    if (i < 0) break
    console.log('\n---', n, i, '---')
    console.log(s.slice(Math.max(0, i - 100), i + 220).replace(/\n/g, ' '))
    idx = i + n.length
    c++
  }
}
