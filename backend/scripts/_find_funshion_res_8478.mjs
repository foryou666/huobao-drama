/**
 * Exact-match Funshion resource for video 8478 and list sibling generations.
 */
import Database from 'better-sqlite3'
import { getFunshionWebSession } from '../src/services/funshion-web-session.ts'
import { normalizeFunshionAuthHeader, resolveFunshionApiBaseUrl } from '../src/constants/funshion-web.ts'

const NEEDLE = '4a13ed1250eb498f9825c6e1f475e0f6'
const PROJECT = '6aa3ac29d9454c564517e1d5'
const TAB = 'n-image2video'

const session = getFunshionWebSession()
if (!session?.token) throw new Error('no funshion session')
const base = resolveFunshionApiBaseUrl(session.baseUrl)
const auth = normalizeFunshionAuthHeader(session.token)

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const video = db.prepare(`
  SELECT id, storyboard_id, prompt, task_id, provider, style, created_at, completed_at, video_url, local_path
  FROM video_generations WHERE id=8478
`).get()
console.log('8478 meta', {
  storyboard_id: video.storyboard_id,
  provider: video.provider,
  task_id: video.task_id,
  created_at: video.created_at,
  completed_at: video.completed_at,
})

const siblings = db.prepare(`
  SELECT id, provider, status, task_id, deleted_at, created_at, completed_at,
         substr(coalesce(video_url,''),1,100) url
  FROM video_generations
  WHERE storyboard_id=?
  ORDER BY id
`).all(video.storyboard_id)
console.log('siblings', siblings)

const url = `${base}/service/workflow/resource/project/${encodeURIComponent(PROJECT)}?tabAppCode=${encodeURIComponent(TAB)}&pageSize=500&pageNum=1`
const resp = await fetch(url, {
  headers: {
    Authorization: auth,
    Accept: 'application/json, text/plain, */*',
    Origin: base,
    Referer: `${base}/ai-app/video`,
  },
})
const payload = await resp.json()
const list = payload?.data?.content || []
const prompt = String(video.prompt || '')

const exact = []
const around = []
const needleHits = []
for (const item of list) {
  const blob = JSON.stringify(item)
  if (blob.includes(NEEDLE)) needleHits.push(item)
  const p = String(item?.data?.extra?.prompt || item?.data?.prompt || item?.prompt || '')
  const created = String(item.createdAt || item.createTime || '')
  const rec = {
    id: item.id,
    taskId: item.taskId,
    taskStatus: item.taskStatus,
    created,
    url: String(item?.data?.url || item?.url || '').slice(0, 160),
    origin: String(item?.data?.originUrl || '').slice(0, 160),
    promptEq: p === prompt,
    promptLen: p.length,
  }
  if (p === prompt) exact.push(rec)
  if (created.startsWith('2026-09-19 19:')) around.push(rec)
}

const head = prompt.slice(0, 48)
const headHits = list.filter((item) => {
  const p = String(item?.data?.extra?.prompt || item?.data?.prompt || item?.prompt || '')
  return head && p.includes(head)
}).map((item) => ({
  id: item.id,
  taskId: item.taskId,
  created: item.createdAt || item.createTime,
  url: String(item?.data?.url || '').slice(0, 140),
}))
console.log('needleHits', needleHits.length)
console.log('exact prompt matches', exact.length, JSON.stringify(exact, null, 2))
console.log('prompt-head hits', headHits.length, JSON.stringify(headHits, null, 2))
console.log('created 19:xx count', around.length)
console.log('all 19:xx', JSON.stringify(around, null, 2))

for (const tab of ['n-image2video', '2-image2video', 'text2video', 'n-video', 'video']) {
  const u = `${base}/service/workflow/resource/project/${encodeURIComponent(PROJECT)}?tabAppCode=${encodeURIComponent(tab)}&pageSize=20&pageNum=1`
  const r = await fetch(u, {
    headers: { Authorization: auth, Accept: 'application/json', Origin: base, Referer: `${base}/ai-app/video` },
  })
  const j = await r.json()
  const n = (j?.data?.content || []).length
  console.log('tab', tab, 'code', j?.code, 'count', n, 'total', j?.data?.totalElements, 'first', j?.data?.content?.[0]?.createdAt)
}

if (exact[0]) {
  const full = list.find(x => x.id === exact[0].id)
  console.log('exact full keys', full && Object.keys(full))
  console.log('exact data keys', full?.data && Object.keys(full.data))
  console.log('exact slice', JSON.stringify({
    id: full.id,
    taskId: full.taskId,
    taskStatus: full.taskStatus,
    createdAt: full.createdAt,
    url: full?.data?.url,
    originUrl: full?.data?.originUrl,
    videoUrl: full?.data?.videoUrl,
    extraKeys: full?.data?.extra && Object.keys(full.data.extra),
  }, null, 2))
}

db.close()
