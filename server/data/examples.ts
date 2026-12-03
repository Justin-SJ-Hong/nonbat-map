import type { Listing } from '../../shared/farmland'

const base: Listing = {
  id: 'sample-1', region: '43760', town: '청천면', land: '전', price: 12800000, area: 820,
  priceLabel: '최저입찰가', comparableArea: true, status: 'open',
  deadline: '2026-12-08T08:00:00Z', checkedAt: '2026-12-02T00:00:00Z', source: '예시 공고', url: null
}
// The demonstration represents a fixed point in time and never enters the live database.
export const sampleTime = '2026-12-02T00:00:00Z'
export const examples: Listing[] = [
  base,
  { ...base, id: 'sample-2', region: '47730', town: '단촌면', land: '답', price: 19600000, area: 1220 },
  { ...base, id: 'sample-3', town: '불정면', land: '답', price: 24000000, area: 1520 },
  { ...base, id: 'sample-4', region: '47730', town: '옥산면', land: '과수원', price: 37500000, area: 1680 },
  { ...base, id: 'sample-5', town: '칠성면', price: null, area: null },
  { ...base, id: 'sample-6', town: '문광면', status: 'closed', deadline: '2026-11-20T08:00:00Z' }
]
