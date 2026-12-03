import { randomUUID } from 'node:crypto'
import { and, eq, like, lt } from 'drizzle-orm'
import { syncRuns } from '../../database/schema'
import { syncContext } from '../../utils/run-sync'
import { createOnbidQueue } from '../../utils/onbid-queue'
import { syncOnbid } from '../../utils/sync-onbid'

export default defineEventHandler(async (event) => {
  const { db, key } = syncContext(event)
  const id = 'onbid-' + randomUUID()
  const started = new Date().toISOString()
  await db.update(syncRuns).set({ finished: started, status: 'interrupted', errorCode: 'WORKER_INTERRUPTED' }).where(and(
    like(syncRuns.id, 'onbid-%'), eq(syncRuns.status, 'running'),
    lt(syncRuns.started, new Date(Date.now() - 5 * 60000).toISOString())
  ))
  await db.insert(syncRuns).values({ id, started, status: 'running' })
  try {
    const result = await syncOnbid(createOnbidQueue(db), key)
    const { records, ...progress } = result
    await db.update(syncRuns).set({
      finished: new Date().toISOString(), status: result.failed ? 'partial' : 'ok', records, progress
    }).where(eq(syncRuns.id, id))
    return result
  } catch {
    await db.update(syncRuns).set({
      finished: new Date().toISOString(), status: 'failed', errorCode: 'QUEUE_FAILURE'
    }).where(eq(syncRuns.id, id))
    throw createError({ statusCode: 502, statusMessage: 'Onbid queue failed' })
  }
})
