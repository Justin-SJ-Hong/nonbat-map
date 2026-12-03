import { and, eq } from 'drizzle-orm'
import { regions } from '../../../shared/farmland'
import { trades } from '../../database/schema'
import { runSync } from '../../utils/run-sync'
import { fetchTrades } from '../../utils/trades'

export default defineEventHandler(event => runSync(event, 'trades', async (tx, key, started) => {
  const today = new Date(Date.parse(started) + 9 * 3600000)
  let count = 0
  for (const region of Object.keys(regions)) {
    for (let ago = 0; ago < 3; ago++) {
      const month = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - ago, 1)).toISOString().slice(0, 7).replace('-', '')
      const rows = await fetchTrades(region, month, key)
      await tx.delete(trades).where(and(eq(trades.region, region), eq(trades.month, month)))
      for (let start = 0; start < rows.length; start += 100) await tx.insert(trades).values(rows.slice(start, start + 100))
      count += rows.length
    }
  }
  return count
}))
