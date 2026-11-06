import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')

// Find xd inputSchema for edit_script - usually defined just before the tool
const i = s.indexOf('edit_script:Ie({id:"edit_script"')
// look backwards for xd= or const xd
const before = s.slice(Math.max(0, i - 8000), i)
console.log('=== before edit_script (schemas) ===')
console.log(before.slice(-2500))

// find function that executes edit - bd(
for (const n of ['async function bd', 'function bd(', 'bd=async', ',bd=', 'bd=function']) {
  const j = s.indexOf(n)
  console.log(n, j)
}

// search for op handlers insert/patch/replace/delete/move near plate
for (const n of ['op==="patch"', 'op==="insert"', 'op==="replace"', 'op==="delete"', 'op==="move"', 'case"patch"', 'case"insert"']) {
  let idx = 0
  let c = 0
  while (c < 2) {
    const j = s.indexOf(n, idx)
    if (j < 0) break
    console.log(`\n## ${n} @${j}`)
    console.log(s.slice(j, j + 600).replace(/\n/g, ' '))
    idx = j + n.length
    c++
  }
}
