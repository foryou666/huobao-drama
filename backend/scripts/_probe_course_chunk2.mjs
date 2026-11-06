const base = 'https://ai.weikuaiche.cn'

async function head(path) {
  const r = await fetch(base + path, { redirect: 'manual' })
  const ct = r.headers.get('content-type') || ''
  const t = await r.text()
  console.log(path, r.status, ct.slice(0, 60), 'len=' + t.length, 'html=' + t.startsWith('<!DOCTYPE'), 'course-page=' + t.includes('course-page'), '33天=' + t.includes('33天'))
  return t
}

await head('/')
await head('/course')
await head('/_nuxt/BuIS7xME.js')
await head('/_nuxt/builds/latest.json')
await head('/_nuxt/builds/meta/dev.json')

// Find course chunk by scanning entry modules
const html = await (await fetch(base + '/')).text()
const scripts = [...html.matchAll(/src="(\/_nuxt\/[^"]+\.js)"/g)].map((m) => m[1])
console.log('entry scripts', scripts)

for (const s of scripts.slice(0, 5)) {
  const t = await (await fetch(base + s)).text()
  const imports = [...t.matchAll(/"([A-Za-z0-9_-]{6,12})"\s*:/g)].slice(0, 5)
  const hasCourse = /course|实战|33天/.test(t)
  console.log(s, 'len', t.length, 'hasCourseText', hasCourse)
  // look for dynamic import map keys containing course
  const dyn = [...t.matchAll(/course[^"']{0,40}/gi)].slice(0, 10)
  if (dyn.length) console.log('  dyn hits', dyn.map((x) => x[0]))
}
