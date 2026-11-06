import Database from 'better-sqlite3'

const dbPath = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const hours = Number(process.env.HOURS || 12)
const db = new Database(dbPath, { readonly: true })

const since = new Date(Date.now() - hours * 3600 * 1000).toISOString()
const rows = db.prepare(`
  SELECT ct.user_id, u.username, u.display_name, ct.type, ct.action, ct.amount, ct.summary, ct.created_at
  FROM credit_transactions ct
  LEFT JOIN users u ON u.id = ct.user_id
  WHERE ct.created_at >= ?
  ORDER BY ct.created_at DESC
`).all(since)

let grossCharge = 0
let refunds = 0
let grants = 0
let recharges = 0
const byUser = new Map()
const byAction = new Map()

for (const r of rows) {
  const uid = r.user_id
  if (!byUser.has(uid)) {
    byUser.set(uid, {
      username: r.username,
      display_name: r.display_name,
      charge: 0,
      refund: 0,
      grant: 0,
      recharge: 0,
      net: 0,
      count: 0,
    })
  }
  const u = byUser.get(uid)
  u.count += 1

  if (r.type === 'charge') {
    const spent = Math.abs(r.amount)
    grossCharge += spent
    u.charge += spent
    u.net += spent
    const a = byAction.get(r.action) || { action: r.action, charge: 0, refund: 0, count: 0 }
    a.charge += spent
    a.count += 1
    byAction.set(r.action, a)
  } else if (r.type === 'refund') {
    const amt = Math.max(0, r.amount)
    refunds += amt
    u.refund += amt
    u.net -= amt
    const a = byAction.get(r.action) || { action: r.action, charge: 0, refund: 0, count: 0 }
    a.refund += amt
    byAction.set(r.action, a)
  } else if (r.type === 'grant') {
    grants += Math.max(0, r.amount)
    u.grant += Math.max(0, r.amount)
  } else if (r.type === 'recharge') {
    recharges += Math.max(0, r.amount)
    u.recharge += Math.max(0, r.amount)
  }
}

const netConsume = grossCharge - refunds

console.log(`=== 最近${hours}小时平台积分统计 ===`)
console.log('统计起点:', since)
console.log('统计终点:', new Date().toISOString())
console.log('交易笔数:', rows.length)
console.log('总扣费(charge):', grossCharge)
console.log('总退款(refund):', refunds)
console.log('净消耗:', netConsume)
console.log('发放(grant):', grants)
console.log('充值(recharge):', recharges)
console.log('\n--- 按用户净消耗 TOP ---')
const userList = [...byUser.entries()]
  .map(([id, v]) => ({ id, ...v }))
  .sort((a, b) => b.net - a.net)

for (const u of userList.filter((x) => x.net > 0).slice(0, 30)) {
  const name = u.display_name || u.username || String(u.id)
  console.log(
    `${name}(${u.username || u.id}): 净消耗 ${u.net} | 扣费 ${u.charge} 退款 ${u.refund} | ${u.count}笔`,
  )
}

console.log('\n--- 按 action 净消耗 TOP ---')
const actionList = [...byAction.values()]
  .map((a) => ({ ...a, net: a.charge - a.refund }))
  .sort((a, b) => b.net - a.net)

for (const a of actionList.slice(0, 25)) {
  console.log(
    `${a.action}: 净消耗 ${a.net} | 扣费 ${a.charge} 退款 ${a.refund} | ${a.count}笔`,
  )
}

db.close()
