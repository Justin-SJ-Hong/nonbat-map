import { desc, like } from 'drizzle-orm'
import { onbidSyncJobs, syncRuns } from '../../../database/schema'
import { syncContext } from '../../../utils/run-sync'
import { createOnbidQueue } from '../../../utils/onbid-queue'

export default defineEventHandler(async (event) => {
  const { db } = syncContext(event)
  const now = new Date().toISOString()
  const jobs = await db.select({
    id: onbidSyncJobs.id, kind: onbidSyncJobs.kind, noticeId: onbidSyncJobs.noticeId,
    nextPage: onbidSyncJobs.nextPage, total: onbidSyncJobs.total,
    availableAt: onbidSyncJobs.availableAt, leaseUntil: onbidSyncJobs.leaseUntil,
    failures: onbidSyncJobs.failures, lastError: onbidSyncJobs.lastError,
    lastSuccessAt: onbidSyncJobs.lastSuccessAt
  }).from(onbidSyncJobs).orderBy(onbidSyncJobs.availableAt, onbidSyncJobs.id).limit(25)
  const runs = await db.select().from(syncRuns).where(like(syncRuns.id, 'onbid-%')).orderBy(desc(syncRuns.started)).limit(5)
  return { asOf: now, pending: await createOnbidQueue(db).pending(now), jobs, runs }
})
