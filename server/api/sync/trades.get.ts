import { and, eq, sql, inArray } from 'drizzle-orm'
import { tradeRegions } from '../../../shared/regions'
import { trades, tradeSyncTargets } from '../../database/schema'
import { runSync } from '../../utils/run-sync'
import { fetchTrades } from '../../utils/trades'

export default defineEventHandler(event => runSync(event, 'trades', async (tx, key, started) => {
  const today = new Date(Date.parse(started) + 9 * 3600000)
  let count = 0
  await tx.insert(tradeSyncTargets).values(tradeRegions.map(region => ({ region }))).onConflictDoNothing()
  const targets = await tx.select().from(tradeSyncTargets)
    .where(inArray(tradeSyncTargets.region, tradeRegions))
    .orderBy(sql`${tradeSyncTargets.checkedAt} asc nulls first`, tradeSyncTargets.region).limit(6)
  for (const { region } of targets) {
    for (let ago = 0; ago < 3; ago++) {
      const month = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - ago, 1)).toISOString().slice(0, 7).replace('-', '')
      const rows = await fetchTrades(region, month, key)
      await tx.delete(trades).where(and(eq(trades.region, region), eq(trades.month, month)))
      for (let start = 0; start < rows.length; start += 100) await tx.insert(trades).values(rows.slice(start, start + 100))
      count += rows.length
    }
    await tx.update(tradeSyncTargets).set({ checkedAt: started }).where(eq(tradeSyncTargets.region, region))
  }
  return count
}))
