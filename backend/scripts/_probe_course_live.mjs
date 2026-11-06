const base = 'https://ai.weikuaiche.cn'
const html = await (await fetch(base + '/')).text()
const scripts = [...html.matchAll(/\/_nuxt\/([A-Za-z0-9_.-]+\.js)/g)].map((m) => m[0])
console.log('scripts', scripts.slice(0, 6))

const entry = scripts[0]
const js = await (await fetch(base + entry)).text()
const hits = [...js.matchAll(/["'](\/_nuxt\/[^"']+)["']/g)].map((m) => m[1])
console.log('imported chunks sample', [...new Set(hits)].slice(0, 15))

// Find chunk that contains course-page class or 33天
const nuxtFiles = [...new Set(hits)]
let found = null
for (const f of nuxtFiles.slice(0, 80)) {
  try {
    const body = await (await fetch(base + f)).text()
    if (body.includes('course-page') || body.includes('comic-course') || body.includes('33天漫剧')) {
      found = { f, len: body.length, hasError: /SyntaxError|Cannot read/.test(body) }
      console.log('found course chunk', found)
      break
    }
  } catch (e) {
    console.log('fail', f, e.message)
  }
}
if (!found) {
  // brute a few more from entry raw string references to course
  const m = js.match(/course[^"']{0,30}/gi) || []
  console.log('entry course refs', m.slice(0, 20))
}

for (const p of ['/api/v1/health', '/api/v1/course/me', '/api/v1/course/leaderboard']) {
  const r = await fetch(base + p)
  console.log(p, r.status, (await r.text()).slice(0, 180))
}
