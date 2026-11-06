import fs from 'node:fs'

const files = [
  'laper-useProjectEditorShell-oLks2MNN.js',
  'laper-index.js',
  'laper-chat-panel.js',
]
for (const f of files) {
  const s = fs.readFileSync(`${process.env.TEMP}/${f}`, 'utf8')
  console.log('\n####', f)
  for (const n of [
    'loro/update',
    'loro/push',
    'importUpdate',
    'export({mode:"update"',
    'export({mode:"updates"',
    'Websocket',
    'WebSocket',
    'wss://lorosync',
    'Room',
    'syncProvider',
    'LoroSync',
    'connectRoom',
  ]) {
    const i = s.indexOf(n)
    if (i >= 0) {
      console.log(n, i)
      console.log(s.slice(Math.max(0, i - 80), i + 200).replace(/\n/g, ' ').slice(0, 280))
    }
  }
}
