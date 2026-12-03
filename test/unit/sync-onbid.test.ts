import { afterEach, expect, it, vi } from 'vitest'
import { syncOnbid } from '../../server/utils/sync-onbid'
import { fetchOnbidPage, OnbidError } from '../../server/utils/onbid'
import type { OnbidJob, OnbidQueue } from '../../server/utils/onbid-queue'

vi.mock('../../server/utils/onbid', async original => ({
  ...await original<typeof import('../../server/utils/onbid')>(), fetchOnbidPage: vi.fn()
}))
afterEach(() => vi.clearAllMocks())
const instant = Date.parse('2026-12-03T00:00:00Z')
const now = () => instant
function job(overrides: Partial<OnbidJob> = {}): OnbidJob {
  return {
    id: 'notice:202611-123-00', kind: 'notice', noticeId: '202611-123-00', params: {},
    nextPage: 1, total: null, availableAt: new Date(instant).toISOString(),
    leaseToken: 'token', leaseUntil: new Date(instant + 90000).toISOString(), failures: 0,
    lastError: null, lastSuccessAt: null, updatedAt: new Date(instant).toISOString(), ...overrides
  }
}
function queue(jobs: OnbidJob[]): OnbidQueue {
  return {
    prepare: vi.fn(async () => {}), claim: vi.fn(async () => jobs.shift()), legacy: vi.fn(async () => false),
    commit: vi.fn(async () => true), fail: vi.fn(async () => {}), pending: vi.fn(async () => 0)
  }
}
const item = {
  dspsMthodCd: '0001', cltrAdr: '충청북도 괴산군 청천면', cltrUsgSclsCtgrNm: '전',
  cltrBidEndDt: '202611201700', onbidPbancNo: '1', onbidCltrno: '2',
  pbctCdtnNo: '3', pbctNo: '4', pbctStatCd: '0010', prptDivCd: '0010'
}

it('resumes a tracked notice at its saved page and preserves the actual result', async () => {
  const current = job({ nextPage: 2, total: 101 })
  const q = queue([current, job()])
  vi.mocked(fetchOnbidPage).mockResolvedValue({ items: [item], total: 101, hasMore: false })
  expect(await syncOnbid(q, 'fixture', { now, maxPages: 1 })).toMatchObject({ records: 1, pages: 1, failed: 0 })
  expect(fetchOnbidPage).toHaveBeenCalledWith(expect.any(String), { pbancMngNo: current.noticeId }, 'fixture', 2)
  expect(q.commit).toHaveBeenCalledWith(current, expect.anything(), expect.anything(),
    [expect.objectContaining({ noticeId: current.noticeId, status: 'awarded' })], [], expect.any(String))
  expect(q.claim).toHaveBeenCalledTimes(1)
})

it('keeps discovery dates fixed when another invocation resumes after midnight', async () => {
  const params = { prptDivCd: '0010', opbdDtStart: '20261202', opbdDtEnd: '20261216' }
  const current = job({ kind: 'discovery', params, nextPage: 2, total: 101 })
  const q = queue([current])
  vi.mocked(fetchOnbidPage).mockResolvedValue({ items: [{ pbancMngNo: '202612-123-00' }], total: 101, hasMore: false })
  await syncOnbid(q, 'fixture', { now })
  expect(fetchOnbidPage).toHaveBeenCalledWith(expect.any(String), params, 'fixture', 2)
  expect(q.legacy).not.toHaveBeenCalled()
  expect(q.commit).toHaveBeenCalledWith(current, expect.anything(), params, [], ['202612-123-00'], expect.any(String))
})

it('retries the failing page without preventing another notice from being processed', async () => {
  const bad = job({ nextPage: 3, total: 201 })
  const good = job({ id: 'notice:202612-456-00', noticeId: '202612-456-00' })
  const q = queue([bad, good])
  vi.mocked(fetchOnbidPage).mockRejectedValueOnce(new OnbidError('NETWORK_ERROR'))
    .mockResolvedValueOnce({ items: [item], total: 1, hasMore: false })
  expect(await syncOnbid(q, 'fixture', { now })).toMatchObject({ pages: 1, records: 1, failed: 1 })
  expect(q.fail).toHaveBeenCalledWith(bad, 'NETWORK_ERROR', expect.any(String))
  expect(q.commit).toHaveBeenCalledTimes(1)
})

it('does not advance when the source total changes or page contents are invalid', async () => {
  const q = queue([job({ nextPage: 2, total: 150 }), job({ kind: 'discovery', params: { prptDivCd: '0010' } })])
  vi.mocked(fetchOnbidPage).mockResolvedValueOnce({ items: [item], total: 151, hasMore: false })
    .mockResolvedValueOnce({ items: [{ pbancMngNo: '' }], total: 1, hasMore: false })
  await syncOnbid(q, 'fixture', { now })
  expect(q.commit).not.toHaveBeenCalled()
  expect(vi.mocked(q.fail).mock.calls.map(call => call[1])).toEqual(['SNAPSHOT_CHANGED', 'INVALID_NOTICE_ID'])
})

it('stops before claiming another page when the request budget is exhausted', async () => {
  const q = queue([job()])
  let time = instant
  vi.mocked(q.prepare).mockImplementation(async () => {
    time += 40000
  })
  await syncOnbid(q, 'fixture', { now: () => time })
  expect(q.claim).not.toHaveBeenCalled()
  expect(fetchOnbidPage).not.toHaveBeenCalled()
})

it('does not count a page whose lease was reclaimed by another worker', async () => {
  const q = queue([job()])
  vi.mocked(q.commit).mockResolvedValue(false)
  vi.mocked(fetchOnbidPage).mockResolvedValue({ items: [item], total: 1, hasMore: false })
  expect(await syncOnbid(q, 'fixture', { now })).toMatchObject({ pages: 0, records: 0 })
})
