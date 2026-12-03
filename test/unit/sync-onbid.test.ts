import { expect, it, vi } from 'vitest'
import { syncOnbid } from '../../server/utils/sync-onbid'
import { fetchOnbidPages } from '../../server/utils/onbid'

vi.mock('../../server/utils/onbid', async original => ({
  ...await original<typeof import('../../server/utils/onbid')>(),
  fetchOnbidPages: vi.fn()
}))

it('rechecks tracked notices that have left the discovery window and preserves unseen listings', async () => {
  const inserted: unknown[] = []
  const tx = {
    select: vi.fn()
      .mockReturnValueOnce({ from: () => ({ where: () => Promise.resolve([{ noticeId: 'old' }, { noticeId: 'missing' }, { noticeId: 'old' }]) }) })
      .mockReturnValueOnce({ from: () => ({ where: () => ({ limit: () => [] }) }) }),
    insert: () => ({
      values: (row: unknown) => ({
        onConflictDoUpdate: async () => { inserted.push(row) }
      })
    })
  }
  const request = vi.mocked(fetchOnbidPages)
  request.mockImplementation(async (_path, params) => {
    if (params.pbancMngNo === 'old') {
      return [{
        dspsMthodCd: '0001', cltrAdr: '충청북도 괴산군 청천면', cltrUsgSclsCtgrNm: '전',
        cltrBidEndDt: '202611201700', onbidPbancNo: '1', onbidCltrno: '2',
        pbctCdtnNo: '3', pbctNo: '4', pbctStatCd: '0010', prptDivCd: '0010'
      }]
    }
    return []
  })
  await syncOnbid(tx as unknown as Parameters<typeof syncOnbid>[0], 'fixture', '2026-12-03T00:00:00Z')
  expect(request.mock.calls.map(c => c[1].pbancMngNo)).toEqual([undefined, 'old', 'missing'])
  expect(inserted).toEqual([expect.objectContaining({ noticeId: 'old', status: 'awarded' })])
  // An absent source row does not become a cancelled, closed, or awarded row.
  expect(inserted).toHaveLength(1)
})
