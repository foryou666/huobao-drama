import fs from 'node:fs'

const p = new URL('../src/data/comic-course-curriculum.ts', import.meta.url)
let t = fs.readFileSync(p, 'utf8')

const helpers = 'vShot|tool|imgTask|checklist|task|remakeTask|videoTask|imageTask|dayImg|makeImg'
const re = new RegExp(`\\)(\\r?\\n)(\\s+)(${helpers})\\(`, 'g')
let n = 0
t = t.replace(re, (_m, nl, sp, h) => {
  n++
  return `),${nl}${sp}${h}(`
})
fs.writeFileSync(p, t)
console.log('inserted commas', n)

const left = [...t.matchAll(new RegExp(`\\)(\\r?\\n\\s+)(${helpers})\\(`, 'g'))]
console.log('still missing', left.length)
for (const m of left.slice(0, 20)) {
  const line = t.slice(0, m.index).split(/\n/).length
  console.log('line', line, JSON.stringify(t.slice(m.index, m.index + 60)))
}

// also catch: ends with ) then helper without }), case for nested?
// Parse-check with a quick bracket walk around tasks arrays is hard; rely on esbuild remotely.
