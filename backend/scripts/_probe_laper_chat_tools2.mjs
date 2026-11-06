import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')

const re = /id:"([a-z_]+)"/g
const ids = new Set()
let m
while ((m = re.exec(s))) ids.add(m[1])
const likely = [...ids].filter((x) =>
  /script|replace|insert|edit|read|grep|find|episode|scene|node|entity|outline|write|delete|append|list|get_|set_/i.test(x),
)
console.log('likely tools:\n' + likely.sort().join('\n'))

const needles = [
  '/v1/chat',
  'chat.laper.ai',
  'DefaultChatTransport',
  'prepareSendMessagesRequest',
  'api:',
  'replace_text',
  'replace_nodes',
  'edit_script',
  'write_script',
  'update_nodes',
  'insert_nodes',
  'delete_nodes',
  'read_script',
  'grep_script',
  'find_node',
  'edit_entity',
  'onToolCall',
  'addToolResult',
  'addToolOutput',
]
for (const n of needles) {
  let idx = 0
  let c = 0
  while (c < 2) {
    const i = s.indexOf(n, idx)
    if (i < 0) break
    console.log(`\n=== ${n} @${i} ===`)
    console.log(s.slice(Math.max(0, i - 120), i + 280).replace(/\n/g, ' '))
    idx = i + n.length
    c++
  }
}

// Find Ie({id:"..." blocks for write tools
const writeTools = [
  'replace_text',
  'replace_section',
  'insert_nodes',
  'delete_nodes',
  'update_node',
  'edit_script_nodes',
  'write_plate',
  'apply_script_edit',
  'replace_nodes',
  'set_node_text',
  'edit_nodes',
]
for (const t of writeTools) {
  const i = s.indexOf(`id:"${t}"`)
  if (i >= 0) {
    console.log(`\n### TOOL ${t} ###`)
    console.log(s.slice(i, i + 500).replace(/\n/g, ' '))
  }
}
