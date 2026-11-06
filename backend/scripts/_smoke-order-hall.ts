import { Hono } from 'hono'

process.env.ORDER_HALL_OPEN = '1'
const { default: orderHall } = await import('../src/routes/order-hall.js')
const { default: distribution } = await import('../src/routes/distribution.js')

const USERS: Record<string, { id: number; username: string; displayName: string; role: 'admin' | 'user' }> = {
  admin: { id: 9001, username: 'ops', displayName: '运营', role: 'admin' },
  a: { id: 9002, username: 'team_a', displayName: '甲团队', role: 'user' },
  b: { id: 9003, username: 'team_b', displayName: '乙团队', role: 'user' },
}

const app = new Hono()
app.use('*', async (c, next) => {
  c.set('user' as never, USERS[c.req.header('x-as') || 'a'] as never)
  await next()
})
app.route('/order-hall', orderHall)
app.route('/distribution', distribution)

let failures = 0
async function call(as: string, method: string, path: string, body?: unknown) {
  const res = await app.request(path, {
    method,
    headers: { 'x-as': as, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = await res.json() as { code: number; data?: any; message?: string }
  return { status: res.status, ...json }
}
function check(label: string, cond: boolean, detail?: unknown) {
  if (!cond) failures++
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${cond ? '' : `  -> ${JSON.stringify(detail)}`}`)
}
const video = (n: string) => ({ path: `static/order-hall/${n}.mp4`, name: `${n}.mp4` })

// 测试期：普通用户全部 403，管理员可用
process.env.ORDER_HALL_OPEN = '0'
let r = await call('a', 'GET', '/order-hall/projects')
check('未开放时普通用户被拒', r.status === 403, r)
r = await call('admin', 'GET', '/order-hall/projects')
check('未开放时管理员可用', r.status === 200, r)
process.env.ORDER_HALL_OPEN = '1'

// 入驻与评级
r = await call('a', 'GET', '/order-hall/producer')
check('新用户默认未申请', r.data.status === 'draft' && !r.data.can_take_orders, r.data)
r = await call('a', 'POST', '/order-hall/producer/apply')
check('没资料不能申请评级', r.status === 400, r)
r = await call('a', 'PUT', '/order-hall/producer', { team_name: '甲工作室', contact_name: '张三', phone: '13800000000', team_size: 6, specialties: ['古风', '不存在'], trial_files: [{ path: 'static/order-hall/a.png' }] })
check('保存资料并过滤未知题材', r.data.specialties.length === 1, r.data)
r = await call('a', 'POST', '/order-hall/producer/apply')
check('入驻试稿必须有视频', r.status === 400 && r.message?.includes('视频'), r)
await call('a', 'PUT', '/order-hall/producer', { team_name: '甲工作室', contact_name: '张三', phone: '13800000000', trial_files: [video('a-trial')] })
r = await call('a', 'POST', '/order-hall/producer/apply')
check('提交评级申请 -> 评级中', r.data.status === 'pending', r.data)
await call('b', 'PUT', '/order-hall/producer', { team_name: '乙工作室', contact_name: '李四', wechat: 'lisi', trial_files: [video('b-trial')] })
await call('b', 'POST', '/order-hall/producer/apply')

r = await call('a', 'GET', '/order-hall/admin/overview')
check('非管理员不能进运营台', r.status === 403, r)
r = await call('admin', 'GET', '/order-hall/admin/overview')
check('运营台看到 2 个待评级', r.data.pending_producers === 2, r.data)
r = await call('admin', 'PATCH', '/order-hall/admin/producers/9002', { status: 'rated', level: 'A' })
check('甲评为 A 级', r.data.level === 'A' && r.data.can_take_orders, r.data)
r = await call('admin', 'PATCH', '/order-hall/admin/producers/9003', { status: 'rated', level: 'C' })
check('乙评为 C 级', r.data.level === 'C', r.data)

// 发单：四种合作方式
const base = { category: 'short_drama', total_episodes: 2, episode_seconds: 90, aspect_ratio: '9:16', cycle_days: 20, max_applicants: 10, min_level: 'B', trial_requirements: '30 秒连续镜头', attachments: [{ path: 'static/order-hall/script.pdf', name: '剧本.pdf' }] }
r = await call('admin', 'POST', '/order-hall/admin/projects', { ...base, title: '缺价格', mode: 'guarantee', price_unit: 'minute' })
check('保底没填单价会被拒', r.status === 400, r)
const created: Record<string, number> = {}
for (const [mode, extra] of Object.entries({
  guarantee: { price_unit: 'minute', unit_price_yuan: '800' },
  per_episode: { unit_price_yuan: '1200' },
  one_off: { total_price_yuan: '18000' },
  share: { share_basis: 'revenue', share_percent: '30' },
})) {
  r = await call('admin', 'POST', '/order-hall/admin/projects', { ...base, title: `项目-${mode}`, mode, publish: true, ...extra })
  check(`发布${mode}项目`, r.data?.status === 'open', r)
  created[mode] = r.data.id
}
r = await call('admin', 'GET', `/order-hall/projects/${created.guarantee}`)
check('保底预估 = 800 × 3 分钟 = 2400 元', r.data.project.estimate_cents === 240000, r.data.project.estimate_cents)

// 大厅可见性与门槛
r = await call('b', 'GET', '/order-hall/projects')
check('大厅能看到 4 个项目', r.data.items.length === 4, r.data.items.length)
check('C 级看 B 门槛项目不可接', r.data.items.every((item: any) => !item.eligible), r.data.items[0])
r = await call('b', 'GET', '/order-hall/projects?eligible=1')
check('只看能接的 -> 0 个', r.data.items.length === 0, r.data.items.length)
r = await call('b', 'POST', `/order-hall/projects/${created.guarantee}/apply`, {})
check('评级不够不能报名', r.status === 403, r)
r = await call('a', 'GET', `/order-hall/projects/${created.guarantee}`)
check('未报名看不到剧本资料', r.data.project.attachments.length === 0 && r.data.project.attachments_locked, r.data.project)

// 每种模式跑一遍：报名 -> 试稿 -> 定标 -> 交付 -> 验收
for (const [mode, id] of Object.entries(created)) {
  r = await call('a', 'POST', `/order-hall/projects/${id}/apply`, { pitch: '做过 3 部古风' })
  check(`[${mode}] 甲报名`, r.data?.status === 'applied', r)
  if (mode === 'guarantee') {
    r = await call('a', 'GET', `/order-hall/projects/${id}`)
    check('报名后剧本资料解锁', r.data.project.attachments.length === 1, r.data.project.attachments)
    r = await call('a', 'POST', `/order-hall/projects/${id}/apply`, {})
    check('不能重复报名', r.status === 400, r)
    r = await call('admin', 'POST', `/order-hall/admin/applications/1/award`, {})
    check('没交试稿不能中标', r.status === 400, r)
  }
  r = await call('a', 'PUT', `/order-hall/projects/${id}/trial`, { files: [{ path: 'static/order-hall/k.png' }] })
  check(`[${mode}] 项目试稿必须含视频`, r.status === 400, r)
  r = await call('a', 'PUT', `/order-hall/projects/${id}/trial`, { files: [video(`${mode}-trial`)], note: '试稿说明' })
  check(`[${mode}] 交项目试稿`, r.data?.status === 'submitted', r)
  const detail = await call('admin', 'GET', `/order-hall/admin/projects/${id}`)
  const appId = detail.data.applications[0].id
  await call('admin', 'PATCH', `/order-hall/admin/applications/${appId}`, { score: 88, review_note: '镜头稳' })
  r = await call('admin', 'POST', `/order-hall/admin/applications/${appId}/award`, {})
  check(`[${mode}] 定标 -> 制作中`, r.data?.status === 'in_production' && r.data.awarded_user_id === 9002, r)
  r = await call('b', 'PUT', `/order-hall/projects/${id}/deliveries/1`, { video_path: 'static/order-hall/x.mp4' })
  check(`[${mode}] 非中标团队不能交付`, r.status === 403, r)
  r = await call('a', 'PUT', `/order-hall/projects/${id}/deliveries/3`, { video_path: 'static/order-hall/x.mp4' })
  check(`[${mode}] 超出集数不能交付`, r.status === 400, r)
  for (const n of [1, 2]) {
    r = await call('a', 'PUT', `/order-hall/projects/${id}/deliveries/${n}`, { video_path: `static/order-hall/${mode}-ep${n}.mp4`, duration_sec: 90 })
    check(`[${mode}] 交付第${n}集`, r.data?.status === 'submitted', r)
  }
  const dels = (await call('admin', 'GET', `/order-hall/admin/projects/${id}`)).data.deliveries
  r = await call('admin', 'PATCH', `/order-hall/admin/deliveries/${dels[0].id}`, { status: 'rejected' })
  check(`[${mode}] 返修必须写原因`, r.status === 400, r)
  await call('admin', 'PATCH', `/order-hall/admin/deliveries/${dels[0].id}`, { status: 'rejected', reject_reason: '口型不对' })
  r = await call('a', 'PUT', `/order-hall/projects/${id}/deliveries/1`, { video_path: `static/order-hall/${mode}-ep1-v2.mp4` })
  check(`[${mode}] 返修后重交 v2`, r.data?.revision === 2, r)
  await call('admin', 'PATCH', `/order-hall/admin/deliveries/${dels[0].id}`, { status: 'accepted' })
  if (mode === 'per_episode') {
    const mid = (await call('a', 'GET', `/order-hall/projects/${id}`)).data.settlements
    check('按集：验收 1 集即结算 1200', mid.length === 1 && mid[0].amount_cents === 120000, mid)
  }
  r = await call('a', 'PUT', `/order-hall/projects/${id}/deliveries/1`, { video_path: 'static/order-hall/again.mp4' })
  check(`[${mode}] 已通过的集不能再替换`, r.status === 400, r)
  await call('admin', 'PATCH', `/order-hall/admin/deliveries/${dels[1].id}`, { status: 'accepted' })
  const after = await call('a', 'GET', `/order-hall/projects/${id}`)
  check(`[${mode}] 全部验收 -> 已完结`, after.data.project.status === 'completed', after.data.project.status)
  const sum = after.data.settlements.reduce((s: number, x: any) => s + x.amount_cents, 0)
  const expected: Record<string, number> = { guarantee: 240000, per_episode: 240000, one_off: 1800000, share: 0 }
  check(`[${mode}] 自动结算合计 ${expected[mode]! / 100} 元`, sum === expected[mode], after.data.settlements)
}

// 分成按月入账、奖励、扣款、作废
r = await call('admin', 'POST', `/order-hall/admin/projects/${created.guarantee}/settlements`, { kind: 'share', month: '2026-10', base_yuan: '1000' })
check('非分成项目不能录分成', r.status === 400, r)
r = await call('admin', 'POST', `/order-hall/admin/projects/${created.share}/settlements`, { kind: 'share', month: '2026-10', base_yuan: '50000' })
check('流水 5 万 × 30% = 15000', r.data?.amount_cents === 1500000, r)
r = await call('admin', 'POST', `/order-hall/admin/projects/${created.share}/settlements`, { kind: 'bonus', amount_yuan: '500', note: '爆款奖励' })
check('奖励 +500', r.data?.amount_cents === 50000, r)
r = await call('admin', 'POST', `/order-hall/admin/projects/${created.share}/settlements`, { kind: 'deduction', amount_yuan: '200' })
check('扣款必须写原因', r.status === 400, r)
await call('admin', 'POST', `/order-hall/admin/projects/${created.share}/settlements`, { kind: 'deduction', amount_yuan: '200', note: '延期' })
const shareRows = (await call('admin', 'GET', `/order-hall/admin/projects/${created.share}`)).data.settlements
await call('admin', 'DELETE', `/order-hall/admin/settlements/${shareRows[0].id}`)

// 钱包：2400 + 2400 + 18000 + 15000 + 500 - 200(已作废) = 38300
r = await call('a', 'GET', '/order-hall/mine')
check('我的接单累计 38300 元', r.data.earned_cents === 3830000, r.data.earned_cents)
r = await call('a', 'GET', '/distribution/wallet')
check('全球发行钱包可提现含接单收入', r.data.available_cents === 3830000 && r.data.order_cents === 3830000, r.data)

// 竞标：两家试稿，选一家，另一家自动未入选
await call('admin', 'PATCH', '/order-hall/admin/producers/9003', { status: 'rated', level: 'B' })
r = await call('admin', 'POST', '/order-hall/admin/projects', { ...base, title: '竞标项目', mode: 'one_off', total_price_yuan: '9000', publish: true, max_applicants: 2 })
const race = r.data.id
for (const who of ['a', 'b']) {
  await call(who, 'POST', `/order-hall/projects/${race}/apply`, {})
  await call(who, 'PUT', `/order-hall/projects/${race}/trial`, { files: [video(`${who}-race`)] })
}
await call('admin', 'PATCH', `/order-hall/admin/producers/9002`, { status: 'suspended', review_note: '测试暂停' })
r = await call('admin', 'GET', `/order-hall/admin/projects/${race}`)
const appA = r.data.applications.find((x: any) => x.user_id === 9002)
const appB = r.data.applications.find((x: any) => x.user_id === 9003)
r = await call('admin', 'POST', `/order-hall/admin/applications/${appA.id}/award`, {})
check('暂停接单的团队不能中标', r.status === 400, r)
await call('admin', 'PATCH', '/order-hall/admin/producers/9002', { status: 'rated', level: 'A' })
r = await call('admin', 'PATCH', `/order-hall/admin/projects/${race}/status`, { status: 'reviewing' })
check('停止报名 -> 评审中', r.data?.status === 'reviewing', r)
r = await call('a', 'PUT', `/order-hall/projects/${race}/trial`, { files: [video('late')] })
check('评审中不能改试稿', r.status === 400, r)
await call('admin', 'POST', `/order-hall/admin/applications/${appB.id}/award`, {})
r = await call('a', 'GET', `/order-hall/projects/${race}`)
check('落选方自动标记未入选并有反馈', r.data.application.status === 'not_selected' && r.data.application.review_note.length > 0, r.data.application)
check('落选方看不到交付面板', !r.data.awarded_to_me && r.data.deliveries.length === 0, r.data)
r = await call('b', 'GET', '/order-hall/projects')
check('制作中项目排在报名中项目之后', r.data.items.every((x: any) => x.status !== 'open') || r.data.items[0].status === 'open', r.data.items.map((x: any) => x.status))

console.log(failures ? `\n${failures} 项失败` : '\n全部通过')
process.exit(failures ? 1 : 0)
