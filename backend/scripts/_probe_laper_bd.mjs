import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')
// find all bd= assignments
let idx = 0
let c = 0
while (c < 30) {
  const i = s.indexOf('bd=', idx)
  if (i < 0) break
  const ctx = s.slice(Math.max(0, i - 20), i + 100)
  if (/[^A-Za-z0-9_$]bd=/.test(' ' + ctx) || ctx.startsWith('bd=')) {
    console.log(i, ctx.replace(/\n/g, ' '))
    c++
  }
  idx = i + 3
}

// also ,bd=
idx = 0
c = 0
while (c < 20) {
  const i = s.indexOf(',bd=', idx)
  if (i < 0) break
  console.log('comma', i, s.slice(i, i + 120).replace(/\n/g, ' '))
  idx = i + 4
  c++
}
