import crypto from 'node:crypto'

async function fetchMeta(url) {
  const r = await fetch(url, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } })
  const buf = Buffer.from(await r.arrayBuffer())
  const md5 = crypto.createHash('md5').update(buf).digest('hex')
  const text = buf.toString('utf8')
  return {
    url,
    status: r.status,
    len: buf.length,
    md5,
    ct: r.headers.get('content-type'),
    cache: r.headers.get('cache-control'),
    age: r.headers.get('age'),
    cf: r.headers.get('cf-cache-status') || r.headers.get('x-cache') || r.headers.get('x-cdn'),
    server: r.headers.get('server'),
    via: r.headers.get('via'),
    hasCourse: text.includes('course-page'),
    startsHtml: text.startsWith('<!DOCTYPE'),
  }
}

const urls = [
  'https://ai.weikuaiche.cn/_nuxt/BuIS7xME.js',
  'https://ai.weikuaiche.cn/_nuxt/BgP69Yt6.js',
  'https://ai.weikuaiche.cn/_nuxt/index.BIYKvVte.css',
  'https://ai.weikuaiche.cn/course',
]

for (const u of urls) {
  console.log(JSON.stringify(await fetchMeta(u)))
}

// Also check if entry references a different course chunk hash than BuIS7xME
const entry = await (await fetch('https://ai.weikuaiche.cn/_nuxt/BgP69Yt6.js', { cache: 'no-store' })).text()
const m = entry.match(/path:"\/course",component:\(\)=>V\(\(\)=>import\("\.\/([^"]+)"\)/)
console.log('entry_course_chunk', m && m[1], 'entry_len', entry.length, 'entry_md5', crypto.createHash('md5').update(entry).digest('hex'))
