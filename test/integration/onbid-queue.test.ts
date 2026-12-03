import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { createDatabase } from '../../server/utils/db'
import { listings, onbidSyncJobs } from '../../server/database/schema'
import { createOnbidQueue } from '../../server/utils/onbid-queue'
import { normalizeOnbid } from '../../server/utils/onbid'
import { syncOnbid } from '../../server/utils/sync-onbid'

const instant = Date.parse('2026-12-03T00:00:00Z')
const iso = (offset = 0) => new Date(instant + offset).toISOString()
const noticeId = '202611-123-00'
const fixture = {
  dspsMthodCd: '0001', prptDivCd: '0010', cltrAdr: '충청북도 괴산군 청천면', cltrUsgSclsCtgrNm: '전',
  cltrBidEndDt: '202612201700', onbidPbancNo: '1', onbidCltrno: '2', pbctCdtnNo: '3', pbctNo: '4',
  lowstBidPrcIndctCont: '12800000', pbctStatCd: '0002', pbancMngNo: noticeId
}
const row = normalizeOnbid(fixture, iso())!

describe.skipIf(!process.env.TEST_DATABASE_URL)('PostgreSQL Onbid queue', () => {
  let connection: ReturnType<typeof createDatabase>
  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL!
    if (!/^\/nonbat_queue_test_[a-z0-9_]+$/.test(new URL(url).pathname)) throw new Error('Use an isolated nonbat_queue_test_* database')
    connection = createDatabase(url)
    await migrate(connection.db, { migrationsFolder: './server/database/migrations' })
  })
  afterEach(async () => {
    vi.unstubAllGlobals()
    if (connection) await connection.client`truncate table onbid_sync_jobs, listings, sync_runs`
  })
  afterAll(async () => {
    await connection?.client.end()
  })
  async function addJob(extra: Partial<typeof onbidSyncJobs.$inferInsert> = {}) {
    await connection.db.insert(onbidSyncJobs).values({
      id: 'notice:' + noticeId, kind: 'notice', noticeId, availableAt: iso(), updatedAt: iso(), ...extra
    })
  }
  async function saved() {
    return (await connection.db.select().from(onbidSyncJobs).where(eq(onbidSyncJobs.id, 'notice:' + noticeId)))[0]!
  }

  it('bootstraps existing tracked notices idempotently, even outside the discovery window', async () => {
    await connection.db.insert(listings).values(row)
    const q = createOnbidQueue(connection.db)
    await q.prepare(iso())
    await q.prepare(iso())
    expect(await connection.db.select().from(onbidSyncJobs)).toHaveLength(3)
    expect(await saved()).toMatchObject({ nextPage: 1, noticeId })
  })

  it('persists discovery dates and enqueues a notice only once across pages', async () => {
    await addJob({ id: 'discovery:0010', kind: 'discovery', noticeId: null, params: { prptDivCd: '0010' } })
    const q = createOnbidQueue(connection.db)
    const first = (await q.claim(iso()))!
    const params = { prptDivCd: '0010', opbdDtStart: '20261203', opbdDtEnd: '20261217' }
    await q.commit(first, { items: [], total: 101, hasMore: true }, params, [], [noticeId], iso())
    const second = (await q.claim(iso()))!
    expect(second).toMatchObject({ id: 'discovery:0010', nextPage: 2, params })
    await q.commit(second, { items: [], total: 101, hasMore: false }, params, [], [noticeId], iso())
    expect(await connection.db.select().from(onbidSyncJobs)).toHaveLength(2)
    expect(await saved()).toMatchObject({ nextPage: 1, failures: 0 })
  })

  it('commits data with the checkpoint and rechecks terminal notices after 24 hours', async () => {
    await addJob()
    const q = createOnbidQueue(connection.db)
    const first = (await q.claim(iso()))!
    expect(await q.commit(first, { items: [], total: 101, hasMore: true }, {}, [row], [], iso())).toBe(true)
    expect(await saved()).toMatchObject({ nextPage: 2, total: 101, leaseToken: null })
    const nextQueue = createOnbidQueue(connection.db)
    const next = (await nextQueue.claim(iso(1)))!
    expect(next.nextPage).toBe(2)
    await nextQueue.commit(next, { items: [], total: 101, hasMore: false }, {}, [{ ...row, status: 'awarded' }], [], iso(2))
    const complete = await saved()
    expect(complete).toMatchObject({ nextPage: 1, total: null })
    expect(Date.parse(complete.availableAt)).toBe(instant + 86400002)
    expect(Date.parse(complete.lastSuccessAt!)).toBe(instant + 2)
    expect(await connection.db.select().from(listings)).toEqual([expect.objectContaining({ id: row.id, status: 'awarded' })])
  })

  it('rolls back the entire page when a database write fails and retries the same cursor', async () => {
    await addJob()
    await connection.db.insert(listings).values(row)
    const q = createOnbidQueue(connection.db)
    const current = (await q.claim(iso()))!
    await expect(q.commit(current, { items: [], total: 1, hasMore: false }, {},
      [{ ...row, price: 1, deadline: 'invalid-date' }], [], iso())).rejects.toThrow()
    expect(await saved()).toMatchObject({ nextPage: 1, leaseToken: current.leaseToken })
    expect((await connection.db.select().from(listings))[0]?.price).toBe(row.price)
    await q.fail(current, 'PROCESSING_ERROR', iso())
    expect(await q.claim(iso(59999))).toBeUndefined()
    expect((await q.claim(iso(60000)))?.nextPage).toBe(1)
  })

  it('allows one claimant and rejects an expired worker after lease recovery', async () => {
    await addJob()
    const second = createDatabase(process.env.TEST_DATABASE_URL!)
    try {
      const a = createOnbidQueue(connection.db)
      const b = createOnbidQueue(second.db)
      const claims = await Promise.all([a.claim(iso()), b.claim(iso())])
      expect(claims.filter(Boolean)).toHaveLength(1)
      const stale = claims.find(Boolean)!
      const recovered = (await b.claim(iso(91000)))!
      expect(recovered.leaseToken).not.toBe(stale.leaseToken)
      expect(await a.commit(stale, { items: [], total: 1, hasMore: false }, {}, [row], [], iso(92000))).toBe(false)
      await a.fail(stale, 'NETWORK_ERROR', iso(92000))
      expect((await saved()).leaseToken).toBe(recovered.leaseToken)
      expect(await b.commit(recovered, { items: [], total: 1, hasMore: false }, {}, [row], [], iso(92000))).toBe(true)
      expect(Date.parse((await saved()).availableAt)).toBe(instant + 3692000)
    } finally { await second.client.end() }
  })

  it('retains the failed page, isolates other jobs, and restarts changed snapshots at page one', async () => {
    await addJob({ nextPage: 3, total: 201, availableAt: iso(-1) })
    await addJob({ id: 'notice:202612-456-00', noticeId: '202612-456-00' })
    const q = createOnbidQueue(connection.db)
    const current = (await q.claim(iso()))!
    await q.fail(current, 'NETWORK_ERROR', iso())
    expect(await saved()).toMatchObject({ nextPage: 3, total: 201, failures: 1, lastError: 'NETWORK_ERROR' })
    expect((await q.claim(iso()))?.noticeId).toBe('202612-456-00')
    const retry = (await q.claim(iso(60000)))!
    await q.fail(retry, 'SNAPSHOT_CHANGED', iso(60000))
    expect(await saved()).toMatchObject({ nextPage: 1, total: null, failures: 2 })
    expect(Date.parse((await saved()).availableAt)).toBe(instant + 180000)
  })

  it('resumes a 101-row notice after an actual fetch failure without repeating page one', async () => {
    await addJob()
    await addJob({ id: 'discovery:0010', kind: 'discovery', noticeId: null, params: { prptDivCd: '0010' }, availableAt: iso(86400000) })
    await addJob({ id: 'discovery:0007', kind: 'discovery', noticeId: null, params: { prptDivCd: '0007' }, availableAt: iso(86400000) })
    const items = Array.from({ length: 101 }, (_, i) => ({ ...fixture, onbidCltrno: String(i + 1) }))
    const fetcher = vi.fn().mockImplementation(async (url: URL) => {
      const page = Number(url.searchParams.get('pageNo'))
      return Response.json({ header: { resultCode: '00' }, body: { totalCount: 101, items: { item: items.slice((page - 1) * 100, page * 100) } } })
    })
    vi.stubGlobal('fetch', fetcher)
    const q = createOnbidQueue(connection.db)
    expect(await syncOnbid(q, 'fixture', { now: () => instant, maxPages: 1 })).toMatchObject({ records: 100, pages: 1, pending: 1 })
    fetcher.mockRejectedValueOnce(new Error('network failure including key=do-not-log'))
    expect(await syncOnbid(createOnbidQueue(connection.db), 'fixture', { now: () => instant, maxPages: 1 })).toMatchObject({ records: 0, failed: 1 })
    expect((await saved()).nextPage).toBe(2)
    expect(await syncOnbid(createOnbidQueue(connection.db), 'fixture', { now: () => instant + 60000, maxPages: 1 })).toMatchObject({ records: 1, pages: 1, failed: 0, pending: 0 })
    expect(fetcher.mock.calls.map(call => (call[0] as URL).searchParams.get('pageNo'))).toEqual(['1', '2', '2'])
    expect(await connection.db.select().from(listings)).toHaveLength(101)
  })
})
