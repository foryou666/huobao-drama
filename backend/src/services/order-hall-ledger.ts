import { and, eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'

/** 接单结算记入全球发行同一个钱包，提现共用一套流程。 */
export function orderEarningsCents(userId: number) {
  return db.select().from(schema.orderSettlements)
    .where(and(eq(schema.orderSettlements.userId, userId), eq(schema.orderSettlements.status, 'confirmed')))
    .all()
    .reduce((sum, row) => sum + row.amountCents, 0)
}
