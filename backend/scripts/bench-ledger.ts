import { performance } from 'node:perf_hooks'
import { listVideoLedger } from '../src/services/video-ledger.ts'
import { listImageLedger } from '../src/services/image-ledger.ts'
import { db, schema } from '../src/db/index.ts'

const users = db.select().from(schema.users).all()
const user = users.find(u => u.role === 'admin') || users[0]
if (!user) {
  console.log('no user')
  process.exit(1)
}

const auth = { id: user.id, username: user.username, role: user.role }

const t0 = performance.now()
const res = listVideoLedger({
  user: auth,
  activeTeamId: 1,
  limit: 30,
  offset: 0,
  provider: 'jimeng_web',
  mineOnly: false,
})
const jimengMs = Math.round(performance.now() - t0)
const t1 = performance.now()
const res2 = listVideoLedger({
  user: auth,
  activeTeamId: 1,
  limit: 30,
  offset: 0,
  mineOnly: true,
})
const mineMs = Math.round(performance.now() - t1)
const t2 = performance.now()
const res3 = listVideoLedger({
  user: auth,
  activeTeamId: 1,
  limit: 30,
  offset: 30,
  provider: 'jimeng_web',
  mineOnly: false,
})
const t3 = performance.now()
const img = listImageLedger({
  user: auth,
  activeTeamId: 1,
  limit: 30,
  offset: 0,
  mineOnly: false,
  studioOnly: true,
})
const imgMs = Math.round(performance.now() - t3)
const t4 = performance.now()
const imgMine = listImageLedger({
  user: auth,
  activeTeamId: 1,
  limit: 30,
  offset: 0,
  mineOnly: true,
  studioOnly: true,
})
const imgMineMs = Math.round(performance.now() - t4)
const t5 = performance.now()
const imgPage2 = listImageLedger({
  user: auth,
  activeTeamId: 1,
  limit: 30,
  offset: 30,
  mineOnly: false,
  studioOnly: true,
})
console.log(JSON.stringify({
  jimeng: { items: res.items.length, total: res.pagination.total, has_more: res.pagination.has_more, stats: res.stats, ms: jimengMs },
  mineOnly: { items: res2.items.length, total: res2.pagination.total, ms: mineMs },
  page2: { items: res3.items.length, offset: res3.pagination.offset, total: res3.pagination.total, ms: Math.round(performance.now() - t2) },
  imageStudio: { items: img.items.length, total: img.pagination.total, has_more: img.pagination.has_more, stats: img.stats, ms: imgMs },
  imageMine: { items: imgMine.items.length, total: imgMine.pagination.total, ms: imgMineMs },
  imagePage2: { items: imgPage2.items.length, offset: imgPage2.pagination.offset, total: imgPage2.pagination.total, ms: Math.round(performance.now() - t5) },
}, null, 2))
