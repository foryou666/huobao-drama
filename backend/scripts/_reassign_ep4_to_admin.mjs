/**
 * Reassign ep4 sample #8451-8457 from yangguo(18) to admin(1),
 * and move the 8400 credit charge with them.
 *
 *   cd /opt/hongguoduanju/backend && node _reassign_ep4_to_admin.mjs
 */
import Database from 'better-sqlite3'

const DB = '/opt/hongguoduanju/data/huobao_drama.db'
const IDS = [8451, 8452, 8453, 8454, 8455, 8456, 8457]
const FROM_ID = 18
const TO_ID = 1
const APPLY = true

const db = new Database(DB)
db.pragma('journal_mode = WAL')

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)

const videos = db.prepare(`
  SELECT id, user_id, credit_transaction_id, status, duration
  FROM video_generations WHERE id IN (${IDS.map(() => '?').join(',')})
`).all(...IDS)

console.log('videos', videos)

const txIds = videos.map((v) => v.credit_transaction_id).filter(Boolean)
const txs = txIds.length
  ? db.prepare(`SELECT id, user_id, amount, type, action, resource_id, balance_after FROM credit_transactions WHERE id IN (${txIds.map(() => '?').join(',')})`).all(...txIds)
  : []
console.log('txs', txs)

const fromUser = db.prepare(`SELECT id, username, credits_balance FROM users WHERE id=?`).get(FROM_ID)
const toUser = db.prepare(`SELECT id, username, credits_balance FROM users WHERE id=?`).get(TO_ID)
console.log('from', fromUser)
console.log('to', toUser)

const wrongOwner = videos.filter((v) => v.user_id !== FROM_ID)
if (wrongOwner.length) {
  console.error('unexpected owner', wrongOwner)
  process.exit(1)
}

const totalCharge = txs.reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0)
console.log('totalCharge', totalCharge)
if (totalCharge <= 0) {
  console.error('no charge amount')
  process.exit(1)
}
if (Number(toUser.credits_balance) < totalCharge) {
  console.error('admin credits insufficient', toUser.credits_balance, totalCharge)
  process.exit(1)
}

if (!APPLY) {
  console.log('dry-run only')
  db.close()
  process.exit(0)
}

const run = db.transaction(() => {
  const updV = db.prepare(`UPDATE video_generations SET user_id=?, updated_at=? WHERE id=? AND user_id=?`)
  for (const v of videos) {
    const r = updV.run(TO_ID, now, v.id, FROM_ID)
    if (r.changes !== 1) throw new Error(`video ${v.id} not updated`)
  }

  if (txIds.length) {
    const updTx = db.prepare(`UPDATE credit_transactions SET user_id=? WHERE id=? AND user_id=?`)
    for (const tx of txs) {
      const r = updTx.run(TO_ID, tx.id, FROM_ID)
      if (r.changes !== 1) throw new Error(`tx ${tx.id} not updated`)
    }
  }

  const fromAfter = Number(fromUser.credits_balance) + totalCharge
  const toAfter = Number(toUser.credits_balance) - totalCharge
  db.prepare(`UPDATE users SET credits_balance=?, updated_at=? WHERE id=?`).run(fromAfter, now, FROM_ID)
  db.prepare(`UPDATE users SET credits_balance=?, updated_at=? WHERE id=?`).run(toAfter, now, TO_ID)

  db.prepare(`
    INSERT INTO credit_transactions (user_id, amount, balance_after, type, action, summary, drama_id, resource_type, resource_id, metadata, created_at)
    VALUES (?, ?, ?, 'refund', 'video.generate.funshion.seedance2', ?, 41, 'video_generation', ?, ?, ?)
  `).run(
    FROM_ID,
    totalCharge,
    fromAfter,
    '第4集样片改挂到 admin，退回扣费',
    8451,
    JSON.stringify({ reason: 'reassign_to_admin', video_ids: IDS, original_tx_ids: txIds }),
    now,
  )

  const logs = db.prepare(`
    SELECT id FROM activity_logs
    WHERE user_id=? AND (
      (resource_type='video_generation' AND resource_id IN (${IDS.map(() => '?').join(',')}))
      OR CAST(json_extract(metadata, '$.generation_id') AS INTEGER) IN (${IDS.map(() => '?').join(',')})
    )
  `).all(FROM_ID, ...IDS, ...IDS)
  if (logs.length) {
    const updLog = db.prepare(`UPDATE activity_logs SET user_id=? WHERE id=?`)
    for (const row of logs) updLog.run(TO_ID, row.id)
  }
  console.log('activity_logs moved', logs.length)
  console.log('balances', { yangguo: fromAfter, admin: toAfter })
})

run()

const afterV = db.prepare(`SELECT id, user_id, status FROM video_generations WHERE id IN (${IDS.map(() => '?').join(',')})`).all(...IDS)
const afterU = db.prepare(`SELECT id, username, credits_balance FROM users WHERE id IN (1,18)`).all()
console.log('after videos', afterV)
console.log('after users', afterU)
db.close()
console.log('ok')
