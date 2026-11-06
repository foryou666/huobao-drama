import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')

// edit_script tool full definition area
let i = s.indexOf('edit_script:Ie({id:"edit_script"')
console.log('=== edit_script tool ===')
console.log(s.slice(i, i + 2500))

// find execute function for edit_script - look for plateScript mutations
for (const n of [
  'function editScript',
  'async function',
  'plateScript',
  'applyOps',
  'replaceNode',
  'insertNode',
  'deleteNode',
  'setChildren',
  'updateText',
  'ops:',
  'mode:"replace"',
  'mode:"insert"',
  'mode:"delete"',
]) {
  const j = s.indexOf(n, i)
  if (j > 0 && j < i + 8000) {
    console.log(`\n--- near ${n} @${j - i} ---`)
    console.log(s.slice(j, j + 400).replace(/\n/g, ' '))
  }
}

// look for lorosync push / update / commit
const shell = fs.readFileSync(`${process.env.TEMP}/laper-useProjectEditorShell-oLks2MNN.js`, 'utf8')
for (const n of [
  'loro/update',
  'loro/push',
  'loro/commit',
  'loro/sync',
  'export({mode',
  'shallow-snapshot',
  'api/v1/loro',
  'uploadSnapshot',
  'saveSnapshot',
  'pushUpdates',
]) {
  let idx = 0
  let c = 0
  while (c < 3) {
    const k = shell.indexOf(n, idx)
    if (k < 0) break
    console.log(`\n=== shell ${n} @${k} ===`)
    console.log(shell.slice(Math.max(0, k - 100), k + 250).replace(/\n/g, ' '))
    idx = k + n.length
    c++
  }
}
