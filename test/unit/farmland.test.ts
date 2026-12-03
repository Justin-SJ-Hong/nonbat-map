import { describe, expect, it } from 'vitest'
import { parseSearch, won, bidStatus, matchesStatus } from '../../shared/farmland'
import { normalizeOnbid } from '../../server/utils/onbid'

describe('농지 검색', () => {
  it('converts the budget in ten-thousand won and keeps zero as a limit', () => {
    expect(parseSearch({ budget: '1280' }).budget).toBe(12800000)
    expect(parseSearch({ budget: '0' }).budget).toBe(0)
    expect(parseSearch({}).budget).toBeNull()
    expect(won(null)).toBe('가격 미공개')
  })
  it.each([{ region: 'toString' }, { page: '0' }, { land: '임야' }, { budget: ['1', '2'] }])('rejects invalid filters', input => expect(() => parseSearch(input)).toThrow())
})
const row = {
  dspsMthodCd: '0001', prptDivCd: '0010', cltrAdr: '충청북도 괴산군 청천면', cltrUsgSclsCtgrNm: '전',
  cltrBidEndDt: '202612201700', onbidPbancNo: '111', onbidCltrno: '222', pbctCdtnNo: '333', pbctNo: '444',
  lowstBidPrcIndctCont: '12,800,000원', pbctStatCd: '0002'
}
it('normalizes eligible sales and handles cancelled or undisclosed prices', () => {
  expect(normalizeOnbid(row, '2026-12-02')).toMatchObject({ region: '43760', price: 12800000, status: 'open', deadline: '2026-12-20T08:00:00.000Z' })
  expect(normalizeOnbid({ ...row, dspsMthodCd: '0002' }, '')).toBeNull()
  expect(normalizeOnbid({ ...row, lowstBidPrcIndctCont: '비공개', pbctStatCd: '0012' }, '')).toMatchObject({ price: null, status: 'cancelled' })
})

describe('입찰 마감과 결과 확정', () => {
  it.each([
    ['0001', 'scheduled'], ['0002', 'open'], ['0003', 'closed'],
    ['0006', 'opening'], ['0009', 'negotiable'], ['0010', 'awarded'],
    ['0011', 'unsold'], ['0012', 'cancelled'], ['9999', 'unknown']
  ])('preserves source code %s as %s', (code, status) => {
    expect(normalizeOnbid({ ...row, pbctStatCd: code }, '2026-12-02')?.status).toBe(status)
  })

  it('ends bidding at the deadline without inventing a result', () => {
    const listing = { status: 'open' as const, deadline: '2026-12-20T08:00:00Z' }
    const deadline = Date.parse(listing.deadline)
    expect(bidStatus(listing, deadline - 1)).toEqual({ bidding: '입찰 진행 중', result: '결과 발표 전' })
    expect(bidStatus(listing, deadline)).toEqual({ bidding: '입찰 마감', result: '결과 확인 대기' })
    expect(bidStatus({ ...listing, status: 'opening' }, deadline)).toEqual({ bidding: '입찰 마감', result: '개찰 중' })
    expect(bidStatus({ ...listing, status: 'awarded' }, deadline)).toEqual({ bidding: '입찰 마감', result: '낙찰 확정' })
    expect(bidStatus({ ...listing, status: 'unsold' }, deadline)).toEqual({ bidding: '입찰 마감', result: '유찰 확정' })
  })
})

describe('진행·예정 및 전체 검색', () => {
  const now = Date.parse('2026-12-03T00:00:00Z')
  const deadline = '2026-12-20T08:00:00Z'
  it('includes upcoming bids in the default search while hiding expired and cancelled bids', () => {
    expect(parseSearch({}).status).toBe('active')
    expect(matchesStatus({ status: 'scheduled', deadline }, 'active', now)).toBe(true)
    expect(matchesStatus({ status: 'open', deadline }, 'active', now)).toBe(true)
    expect(matchesStatus({ status: 'cancelled', deadline }, 'active', now)).toBe(false)
    expect(matchesStatus({ status: 'open', deadline }, 'active', Date.parse(deadline))).toBe(false)
    expect(matchesStatus({ status: 'scheduled', deadline }, 'open', now)).toBe(false)
  })
  it('includes historical outcomes only in the all filter and validates input', () => {
    expect(matchesStatus({ status: 'unsold', deadline: '2026-11-01' }, 'all', now)).toBe(true)
    expect(matchesStatus({ status: 'awarded', deadline: '2026-11-01' }, 'all', now)).toBe(true)
    expect(() => parseSearch({ status: 'toString' })).toThrow()
    expect(() => parseSearch({ status: ['all', 'open'] })).toThrow()
  })
})
