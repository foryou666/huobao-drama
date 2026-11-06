import fs from 'node:fs'

const s = fs.readFileSync(`${process.env.TEMP}/laper-chat-panel.js`, 'utf8')
const i = s.indexOf('edit_script:Ie({id:"edit_script"')
const exec = s.slice(i, i + 1500)
console.log(exec)
const matches = [...exec.matchAll(/await ([A-Za-z_$][\w$]*)\(/g)]
console.log('awaits', matches.map((m) => m[1]))

// find call with mirror:
const j = s.indexOf('mirror:b()', i)
console.log('\nmirror:b at', j)
console.log(s.slice(j - 80, j + 40))

const call = s.slice(j - 40, j + 20)
const m = call.match(/await ([A-Za-z_$][\w$]*)\(/)
console.log('edit apply fn', m?.[1])
const fn = m?.[1]
if (fn) {
  // search definitions - may be imported as rename
  const patterns = [
    new RegExp(`function ${fn}\\(`),
    new RegExp(`async function ${fn}\\(`),
    new RegExp(`${fn}=async`),
    new RegExp(`const ${fn}=async`),
    new RegExp(`let ${fn}=async`),
    new RegExp(`${fn}=async function`),
  ]
  for (const p of patterns) {
    const mm = p.exec(s)
    if (mm) {
      console.log('\ndef', p, mm.index)
      console.log(s.slice(mm.index, mm.index + 3000))
    }
  }
}
