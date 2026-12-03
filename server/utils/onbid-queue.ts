import { randomUUID } from 'node:crypto'
import { and, count, eq, getTableColumns, isNull, notInArray, or, sql } from 'drizzle-orm'
import { listings, onbidSyncJobs } from '../database/schema'
import { finalStatuses, propertyTypes } from '../../shared/farmland'
import type { catalogDb } from './catalog'
import type { normalizeOnbid, fetchOnbidPage } from './onbid'

type Db = NonNullable<ReturnType<typeof catalogDb>>
export type OnbidJob = typeof onbidSyncJobs.$inferSelect
export type OnbidRow = NonNullable<ReturnType<typeof normalizeOnbid>>
export type OnbidPage = Awaited<ReturnType<typeof fetchOnbidPage>>
export interface OnbidQueue {
  prepare: (now: string) => Promise<void>
  claim: (now: string) => Promise<OnbidJob | undefined>
  legacy: () => Promise<boolean>
  commit: (job: OnbidJob, page: OnbidPage, params: Record<string, string>, rows: OnbidRow[], notices: string[], now: string) => Promise<boolean>
  fail: (job: OnbidJob, code: string, now: string) => Promise<void>
  pending: (now: string) => Promise<number>
}

// Network requests run outside these transactions. Tokens fence workers that
// return after their lease expired and another worker claimed the page.
export function createOnbidQueue(db: Db): OnbidQueue {
  const owns = (job: OnbidJob, now: string) => and(
    eq(onbidSyncJobs.id, job.id), eq(onbidSyncJobs.leaseToken, job.leaseToken!),
    sql`${onbidSyncJobs.leaseUntil} > ${now}::timestamptz`
  )
  return {
    async prepare(now) {
      await db.insert(onbidSyncJobs).values(Object.keys(propertyTypes).map(prptDivCd => ({
        id: 'discovery:' + prptDivCd, kind: 'discovery' as const, params: { prptDivCd }, availableAt: now, updatedAt: now
      }))).onConflictDoNothing()
      // Recover tracked notices outside the discovery window, including legacy rows.
      await db.execute(sql`
        insert into onbid_sync_jobs (id, kind, notice_id, available_at, updated_at)
        select 'notice:' || "noticeId", 'notice', "noticeId", ${now}::timestamptz, ${now}::timestamptz
        from ${listings} where "noticeId" is not null and "noticeId" <> '' group by "noticeId"
        on conflict (id) do nothing
      `)
    },
    async claim(now) {
      const token = randomUUID()
      const result = await db.execute(sql`
        update onbid_sync_jobs set lease_token = ${token},
          lease_until = ${now}::timestamptz + interval '90 seconds', updated_at = ${now}::timestamptz
        where id = (
          select id from onbid_sync_jobs
          where available_at <= ${now}::timestamptz
            and (lease_until is null or lease_until <= ${now}::timestamptz)
          order by available_at, id for update skip locked limit 1
        ) returning id
      `)
      if (!result.length) return undefined
      return (await db.select().from(onbidSyncJobs).where(eq(onbidSyncJobs.leaseToken, token)))[0]
    },
    async legacy() {
      return (await db.select({ id: listings.id }).from(listings).where(isNull(listings.noticeId)).limit(1)).length > 0
    },
    async commit(job, page, params, rows, notices, now) {
      return db.transaction(async (tx) => {
        const [owned] = await tx.select({ id: onbidSyncJobs.id }).from(onbidSyncJobs).where(owns(job, now)).for('update')
        if (!owned) return false
        if (rows.length) {
          const set = Object.fromEntries(Object.entries(getTableColumns(listings))
            .filter(([key]) => !['id', 'area', 'areaCheckedAt', 'comparableArea'].includes(key)).map(([key, column]) => [key, sql`excluded.${sql.identifier(column.name)}`]))
          const sameScope = sql`${listings.itemNumber} is not distinct from excluded."itemNumber" and ${listings.bundled} = excluded."bundled" and ${listings.originalAddress} is not distinct from excluded."originalAddress" and ${listings.land} = excluded.land`
          set.area = sql`case when ${sameScope} then ${listings.area} end`
          set.areaCheckedAt = sql`case when ${sameScope} then ${listings.areaCheckedAt} end`
          set.comparableArea = sql`case when ${sameScope} then ${listings.comparableArea} else false end`
          await tx.insert(listings).values([...new Map(rows.map(row => [row.id, row])).values()])
            .onConflictDoUpdate({ target: listings.id, set })
        }
        if (notices.length) {
          await tx.insert(onbidSyncJobs).values(notices.map(noticeId => ({
            id: 'notice:' + noticeId, kind: 'notice' as const, noticeId, availableAt: now, updatedAt: now
          }))).onConflictDoNothing()
        }
        let delay = 0
        if (!page.hasMore) {
          delay = 3600000
          if (job.kind === 'notice') {
            const [active] = await tx.select({ total: count() }).from(listings).where(and(
              eq(listings.noticeId, job.noticeId!), notInArray(listings.status, [...finalStatuses])
            ))
            if (!active?.total) delay = 24 * 3600000
          }
        }
        await tx.update(onbidSyncJobs).set({
          nextPage: page.hasMore ? job.nextPage + 1 : 1,
          total: page.hasMore ? page.total : null,
          params: page.hasMore ? params : job.kind === 'discovery' ? { prptDivCd: params.prptDivCd! } : {},
          availableAt: new Date(Date.parse(now) + delay).toISOString(),
          leaseToken: null, leaseUntil: null, failures: 0, lastError: null, updatedAt: now,
          ...(!page.hasMore ? { lastSuccessAt: now } : {})
        }).where(owns(job, now))
        return true
      })
    },
    async fail(job, code, now) {
      const delay = Math.min(60, 2 ** Math.min(job.failures, 6)) * 60000
      await db.update(onbidSyncJobs).set({
        failures: job.failures + 1, lastError: code,
        availableAt: new Date(Date.parse(now) + delay).toISOString(),
        leaseToken: null, leaseUntil: null, updatedAt: now,
        ...(['SNAPSHOT_CHANGED', 'PAGE_OUT_OF_RANGE'].includes(code) ? { nextPage: 1, total: null } : {})
      }).where(owns(job, now))
    },
    async pending(now) {
      const [result] = await db.select({ total: count() }).from(onbidSyncJobs).where(or(
        sql`${onbidSyncJobs.availableAt} <= ${now}::timestamptz`,
        sql`${onbidSyncJobs.nextPage} > 1`, sql`${onbidSyncJobs.lastError} is not null`
      ))
      return result?.total ?? 0
    }
  }
}
