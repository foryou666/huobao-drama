import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')

// Find xd definition - search for xd= near line with edit_script schemas
// Often zod: xd=z.object or similar with op enum
const needles = ['op:Ne()', 'op:H()', '"patch"', '"insert"', 'updates:', 'nodes:', 'start:', 'end:', 'replacement']
for (const n of needles) {
  const regionStart = 62000
  const region = s.slice(regionStart, 70000)
  let idx = 0
  let c = 0
  while (c < 2) {
    const j = region.indexOf(n, idx)
    if (j < 0) break
    console.log(`\n${n} @${regionStart + j}`)
    console.log(region.slice(Math.max(0, j - 200), j + 300).replace(/\n/g, ' '))
    idx = j + n.length
    c++
  }
}

// Find the actual apply function called as await XX(S,v()...
const i = s.indexOf('edit_script:Ie({id:"edit_script"')
const exec = s.slice(i, i + 1200)
const m = exec.match(/await ([A-Za-z_$][\w$]*)\(/)
console.log('\nawait callee', m && m[1])
if (m) {
  const name = m[1]
  // find function definition
  for (const pat of [`function ${name}(`, `async function ${name}(`, `${name}=async`, `const ${name}=`, `let ${name}=`]) {
    const j = s.indexOf(pat)
    console.log(pat, j)
    if (j >= 0) console.log(s.slice(j, j + 2000))
  }
}
