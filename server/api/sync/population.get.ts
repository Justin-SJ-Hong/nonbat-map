import { randomUUID } from 'node:crypto'
import { and, count, eq, lt, sql } from 'drizzle-orm'
import { population, populationSyncParts, syncRuns } from '../../database/schema'
import { syncContext } from '../../utils/run-sync'
import { provinces, regions } from '../../../shared/regions'
import { fetchProvincePopulation, latestClosedPopulationMonth, nationwidePopulationRows } from '../../utils/population-source'

export default defineEventHandler(async (event) => {
  const { db, key } = syncContext(event)
  const started = new Date().toISOString()
  const month = latestClosedPopulationMonth(Date.parse(started))
  const [existing] = await db.select({ total: count() }).from(population).where(eq(population.month, month))
  if (existing?.total === Object.keys(regions).length) return { month, skipped: true }

  const id = 'population-' + randomUUID()
  await db.insert(syncRuns).values({ id, started, status: 'running' })
  try {
    const provinceCodes = Object.keys(provinces)
    await db.insert(populationSyncParts).values(provinceCodes.map(province => ({ province, month }))).onConflictDoNothing()
    const queue = await db.select().from(populationSyncParts).where(eq(populationSyncParts.month, month))
      .orderBy(sql`${populationSyncParts.attemptedAt} asc nulls first`, populationSyncParts.province)
    const missing = queue.filter(part => part.counts === null)
    let failed = 0
    for (const part of missing.slice(0, 6)) {
      if (Date.now() - Date.parse(started) > 25000) break
      const attemptedAt = new Date().toISOString()
      const [claimed] = await db.update(populationSyncParts).set({ attemptedAt }).where(and(
        eq(populationSyncParts.month, month), eq(populationSyncParts.province, part.province),
        sql`${populationSyncParts.counts} is null`,
        sql`(${populationSyncParts.attemptedAt} is null or ${populationSyncParts.attemptedAt} < ${new Date(Date.now() - 60000).toISOString()}::timestamptz)`
      )).returning({ province: populationSyncParts.province })
      if (!claimed) continue
      try {
        const counts = await fetchProvincePopulation(key, part.province, month)
        await db.update(populationSyncParts).set({ counts, lastError: null }).where(and(
          eq(populationSyncParts.month, month), eq(populationSyncParts.province, part.province),
          eq(populationSyncParts.attemptedAt, attemptedAt)
        ))
      } catch (error) {
        const code = error instanceof Error && /^(POPULATION_API_[A-Z_]+|INCOMPLETE_POPULATION_PROVINCE|INVALID_POPULATION_ROW)$/.test(error.message)
          ? error.message
          : 'POPULATION_SOURCE_FAILURE'
        await db.update(populationSyncParts).set({ lastError: code }).where(and(
          eq(populationSyncParts.month, month), eq(populationSyncParts.province, part.province),
          eq(populationSyncParts.attemptedAt, attemptedAt)
        ))
        console.warn('[sync/population]', { month, province: part.province, code })
        failed++
        if (code === 'POPULATION_API_ACCESS_DENIED') break
      }
    }

    const result = await db.transaction(async (tx) => {
      // Serialize publication of the validated national snapshot.
      await tx.execute(sql`select pg_advisory_xact_lock(437604::bigint)`)
      const parts = await tx.select().from(populationSyncParts).where(eq(populationSyncParts.month, month))
      const pending = parts.filter(part => part.counts === null).length
      if (pending) return { records: 0, pending }
      const rows = nationwidePopulationRows(Object.assign({}, ...parts.map(part => part.counts)), month)
      await tx.insert(population).values(rows).onConflictDoUpdate({
        target: [population.region, population.month], set: { residents: sql.raw('excluded.residents') }
      })
      await tx.delete(populationSyncParts).where(lt(populationSyncParts.month, month))
      return { records: rows.length, pending: 0 }
    })
    await db.update(syncRuns).set({
      status: failed || result.pending ? 'partial' : 'ok', finished: new Date().toISOString(), records: result.records
    }).where(eq(syncRuns.id, id))
    return { month, failed, ...result }
  } catch {
    await db.update(syncRuns).set({
      status: 'failed', finished: new Date().toISOString(), errorCode: 'POPULATION_SYNC_FAILURE'
    }).where(eq(syncRuns.id, id))
    throw createError({ statusCode: 502, statusMessage: 'Population sync failed' })
  }
})
