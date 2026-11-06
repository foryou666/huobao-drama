import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')
const i = s.indexOf('edit_script:Ie({id:"edit_script"')
console.log(s.slice(i, i + 900))

// find xd= schema definition
for (const n of ['xd=_e(', 'xd=he(', 'const xd=', 'xd=Ie', 'xd=Dt', 'xd=Pe', 'inputSchema:xd']) {
  const j = s.lastIndexOf(n, i)
  console.log(n, j, j > 0 ? s.slice(j, j + 400).replace(/\n/g, ' ') : '')
}

// find await bd or .bd( near edit - maybe different name in execute
const exec = s.slice(i, i + 800)
console.log('\nexec snippet', exec)

// search replace for plate script ops in whole file
for (const n of [
  'updates.map',
  'replacement',
  'node_ids',
  'start_index',
  'end_index',
  'position:',
  'insertNodes',
  'patchNodes',
  'replaceRange',
  'deleteNodes',
  'moveNodes',
  'applyScriptOp',
  'plateScript',
]) {
  // only near edit related (60000-80000)
  const region = s.slice(60000, 90000)
  const j = region.indexOf(n)
  if (j >= 0) {
    console.log(`\n${n} @${60000 + j}`)
    console.log(region.slice(j, j + 350).replace(/\n/g, ' '))
  }
}
