import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')
const i = s.indexOf('https://chat.laper.ai/v1/chat')
console.log('=== chat url context ===')
console.log(s.slice(i - 500, i + 1200))
console.log('\n=== prepareSendMessagesRequest ===')
const j = s.indexOf('prepareSendMessagesRequest')
console.log(s.slice(j, j + 2000))
console.log('\n=== agentKind body ===')
const k = s.indexOf('agent_kind:l.current.agentKind')
console.log(s.slice(k - 300, k + 1200))
