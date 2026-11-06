const base = 'https://ai.weikuaiche.cn'
const entry = await (await fetch(base + '/_nuxt/BgP69Yt6.js')).text()

// Find course route registration
const idx = entry.indexOf('pages/course')
console.log('pages/course idx', idx)
console.log(entry.slice(Math.max(0, idx - 80), idx + 200))

const idx2 = entry.indexOf('/course')
console.log('first /course', idx2, entry.slice(Math.max(0, idx2 - 40), idx2 + 120))

// Find dynamic import for BuIS7xME
for (const name of ['BuIS7xME', 'course/index', 'course-page', '33天漫剧']) {
  console.log(name, entry.includes(name))
}

// Extract import map style: "./BuIS7xME.js" or "BuIS7xME"
const m = entry.match(/BuIS7xME[^"']{0,20}/)
console.log('BuIS7xME context', m && m[0])

// Look for route path course mapping near lazy components
const re = /["']\/course["'][^;]{0,200}/g
let hit
let n = 0
while ((hit = re.exec(entry)) && n < 5) {
  console.log('route hit', hit[0].slice(0, 180))
  n++
}

// Check if course chunk referenced from entry via hashed import table
const chunkRefs = [...entry.matchAll(/"([A-Za-z0-9_-]{8})"\s*:\s*(?:\(\)\s*=>\s*)?[^,]{0,80}BuIS7xME/g)]
console.log('chunkRefs', chunkRefs.length)

// Broader: find any string containing course in import()
const importHits = [...entry.matchAll(/import\("\.\/([^"]+)"\)/g)].map((x) => x[1])
console.log('dynamic imports count', importHits.length)
const courseRelated = importHits.filter((x) => /[Bb]uIS|course/i.test(x))
console.log('courseRelated imports', courseRelated)

// Fetch a few chunks that mention course from a scan of known hashes near course string
const courseNear = entry.indexOf('course/me')
console.log('near api', entry.slice(courseNear - 100, courseNear + 200))
