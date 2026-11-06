const base = 'https://ai.weikuaiche.cn'

async function main() {
  const html = await (await fetch(base + '/')).text()
  const entry = [...html.matchAll(/\/_nuxt\/([A-Za-z0-9_.-]+\.js)/g)].map((m) => m[0])[0]
  console.log('entry', entry)
  const entryJs = await (await fetch(base + entry)).text()

  // Find possible course page ids in Nuxt builds (often "pages/course/index")
  const markers = [
    'pages/course/index',
    'course/index',
    'course-page',
    '33天漫剧',
    'comic-course',
  ]
  for (const m of markers) {
    console.log('entry has', m, entryJs.includes(m))
  }

  // Collect all /_nuxt/*.js string literals from entry
  const refs = [...entryJs.matchAll(/\/_nuxt\/[A-Za-z0-9_.-]+\.js/g)].map((x) => x[0])
  const uniq = [...new Set(refs)]
  console.log('refs from entry', uniq.length)

  // Also pull builds.json / meta if any
  for (const p of ['/_nuxt/builds/meta/dev.json', '/_nuxt/builds/latest.json', '/_payload.json']) {
    const r = await fetch(base + p)
    console.log(p, r.status)
  }

  // Download every unique hashed js linked from HTML (modulepreload etc)
  const htmlRefs = [...html.matchAll(/\/_nuxt\/[A-Za-z0-9_.-]+\.(?:js|css)/g)].map((m) => m[0])
  const all = [...new Set([...htmlRefs, ...uniq])]
  let courseChunk = null
  const missing = []
  for (const f of all) {
    const r = await fetch(base + f, { method: 'HEAD' })
    if (r.status !== 200) missing.push([f, r.status])
  }
  console.log('missing assets', missing)

  // Scan a few large chunks for course-page
  for (const f of all.filter((x) => x.endsWith('.js')).slice(0, 40)) {
    const body = await (await fetch(base + f)).text()
    if (body.includes('course-page') || body.includes('33天漫剧实战营')) {
      courseChunk = f
      console.log('course chunk', f, 'bytes', body.length)
      try {
        // eslint-disable-next-line no-new-func
        new Function(body)
        console.log('parse ok')
      } catch (e) {
        console.log('parse fail', e.message)
      }
      break
    }
  }
  if (!courseChunk) console.log('no course chunk found in first assets')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
