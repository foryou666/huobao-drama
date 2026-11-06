const html = await (await fetch('https://ai.weikuaiche.cn/settings', { cache: 'no-store' })).text()
console.log('html scripts', [...html.matchAll(/\/_nuxt\/[^"']+\.js/g)].map((m) => m[0]).slice(0, 5))

for (const f of ['Ce44TnUH.js']) {
  const r = await fetch('https://ai.weikuaiche.cn/_nuxt/' + f, { cache: 'no-store' })
  const t = r.ok ? await r.text() : ''
  console.log(f, r.status, t.length, {
    countdown: t.includes('到期倒计时'),
    deadline: t.includes('2027年11月16日') || t.includes('2027-11-16'),
    remain: t.includes('还差'),
  })
}

// find via entry map
const home = await (await fetch('https://ai.weikuaiche.cn/', { cache: 'no-store' })).text()
const entry = home.match(/src="(\/_nuxt\/[^"]+\.js)"/)?.[1]
console.log('home entry', entry)
if (entry) {
  const t = await (await fetch('https://ai.weikuaiche.cn' + entry, { cache: 'no-store' })).text()
  const hit = t.includes('Ce44TnUH') || t.includes('到期倒计时')
  console.log('entry mentions settings chunk / countdown', hit, 'entryLen', t.length)
}
