const base = 'https://ai.weikuaiche.cn'
const entry = await (await fetch(base + '/_nuxt/BgP69Yt6.js')).text()
const mapMatch = entry.match(/m\.f\|\|\(m\.f=\[([^\]]+)\]/)
if (!mapMatch) {
  console.log('no map')
  process.exit(1)
}
const files = [...mapMatch[1].matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1])
console.log('mapDeps count', files.length)
const needed = [88, 1, 6, 89, 90].map((i) => ({ i, f: files[i] }))
console.log('needed', needed)

for (const { i, f } of needed) {
  const r = await fetch(base + '/_nuxt/' + f)
  const t = await r.text()
  console.log(i, f, r.status, t.length, t.startsWith('<!DOCTYPE') ? 'HTML_FALLBACK' : 'ok')
}

// Also fetch course chunk and see its imports
const course = await (await fetch(base + '/_nuxt/BuIS7xME.js')).text()
const imports = [...course.matchAll(/from\s*"\.\/([^"]+)"/g)].map((m) => m[1])
const dyn = [...course.matchAll(/import\("\.\/([^"]+)"\)/g)].map((m) => m[1])
console.log('course static imports', imports)
console.log('course dyn imports', dyn)
for (const f of [...new Set([...imports, ...dyn])]) {
  const r = await fetch(base + '/_nuxt/' + f)
  const t = await r.text()
  console.log('  ', f, r.status, t.length, t.startsWith('<!DOCTYPE') ? 'HTML' : 'ok')
}
