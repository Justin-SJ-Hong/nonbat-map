import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm'
import { listings } from '../../../database/schema'
import { fetchOnbidArea } from '../../../utils/onbid-area'
import { OnbidError } from '../../../utils/onbid'
import { syncContext } from '../../../utils/run-sync'

export default defineEventHandler(async (event) => {
  const { db, key } = syncContext(event)
  const started = Date.now()
  const now = new Date(started).toISOString()
  const stale = new Date(started - 24 * 3600000).toISOString()
  const rows = await db.select().from(listings).where(and(
    isNotNull(listings.itemNumber), eq(listings.bundled, false),
    inArray(listings.status, ['open', 'scheduled']), gt(listings.deadline, now),
    or(isNull(listings.areaCheckedAt), lt(listings.areaCheckedAt, stale))
  )).orderBy(sql`${listings.areaCheckedAt} asc nulls first`, asc(listings.deadline), asc(listings.id)).limit(12)
  let checked = 0
  let records = 0
  let failed = 0
  for (const row of rows) {
    if (Date.now() - started > 25000) break
    const ids = /^onbid-\d+-(\d+)-(\d+)-\d+$/.exec(row.id)
    if (!ids || !row.itemNumber) continue
    try {
      const result = await fetchOnbidArea(key, row.itemNumber, ids[2]!, ids[1]!, row.land)
      const updated = await db.update(listings).set({
        area: result?.area ?? null, comparableArea: result?.comparableArea ?? false, areaCheckedAt: now
      }).where(and(eq(listings.id, row.id), eq(listings.checkedAt, row.checkedAt),
        or(isNull(listings.areaCheckedAt), lt(listings.areaCheckedAt, now)))).returning({ id: listings.id })
      checked += updated.length
      if (result) records += updated.length
    } catch (error) {
      const code = error instanceof OnbidError ? error.code : 'DETAIL_FETCH_ERROR'
      console.warn('[sync/onbid/areas]', { id: row.id, code })
      if (code === 'DETAIL_ACCESS_DENIED') return { checked, records, failed: failed + 1, code }
      await db.update(listings).set({ areaCheckedAt: now }).where(and(
        eq(listings.id, row.id), eq(listings.checkedAt, row.checkedAt),
        or(isNull(listings.areaCheckedAt), lt(listings.areaCheckedAt, now))
      ))
      failed++
    }
  }
  return { checked, records, failed }
})
