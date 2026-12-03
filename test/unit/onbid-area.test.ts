import { expect, it } from 'vitest'
import { readOnbidArea } from '../../server/utils/onbid-area'
import { pricePerSquareMeter } from '../../shared/farmland'

const plot = { clandCont: '토지>답', sqmsCont: '1,000.5m²', pursAlcCont: '전부' }
const detail = { batcBidYn: 'N', totalamtUnpcDivCd: '0001', sqmsList: [plot] }

it('uses confirmed square metres for the price of one whole plot', () => {
  const area = readOnbidArea(detail, '답')
  expect(area).toEqual({ area: 1000.5, comparableArea: true })
  expect(pricePerSquareMeter({ ...area!, price: 10005000 })).toBe(10000)
})

it('excludes joint lots, share sales and per-unit bids from comparable prices', () => {
  expect(readOnbidArea({ ...detail, batcBidYn: 'Y' }, '답')).toBeNull()
  expect(readOnbidArea({ ...detail, sqmsList: [{ ...plot, pursAlcCont: '총면적 2001m²(2 분의 1)' }] }, '답')).toEqual({ area: 1000.5, comparableArea: false })
  expect(readOnbidArea({ ...detail, sqmsList: [plot, plot] }, '답')).toBeNull()
  expect(readOnbidArea({ ...detail, totalamtUnpcDivCd: '0002' }, '답')).toEqual({ area: 1000.5, comparableArea: false })
})

it('reads single-plot seized sales when the bundle field is null', () => {
  const single = { batcBidYn: null, totalamtUnpcDivCd: '0001', sqmsList: [{ clandCont: '토지>답', sqmsCont: '22㎡' }] }
  expect(readOnbidArea(single, '답')).toEqual({ area: 22, comparableArea: false })
  expect(readOnbidArea({ ...single, alcYn: 'N' }, '답')).toEqual({ area: 22, comparableArea: true })
  expect(readOnbidArea({ ...single, batcBidCltrClgList: [{}], alcYn: 'N' }, '답')).toBeNull()
})
