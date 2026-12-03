import { expect, it } from 'vitest'
import { latestClosedPopulationMonth, nationwidePopulationRows, parseProvincePopulation } from '../../server/utils/population-source'
import { regions, regionScope, tradeRegions } from '../../shared/regions'
import data from '../../shared/data/region-designations.json'

function response(items: object[], total = items.length) {
  return { Response: { head: { resultCode: '0', totalCount: total }, items: { item: items } } }
}
const sejong = { stdgCd: '3611000000', statsYm: '202611', totNmprCnt: '390000' }

it('uses the last completed month in Korea, including the year boundary', () => {
  expect(latestClosedPopulationMonth(Date.parse('2026-12-31T14:59:59Z'))).toBe('202611')
  expect(latestClosedPopulationMonth(Date.parse('2026-12-31T15:00:00Z'))).toBe('202612')
})

it('validates nationwide source responses by month, count and district coverage', () => {
  expect(parseProvincePopulation(response([sejong]), '36', '202611')).toEqual({ 36110: 390000 })
  expect(() => parseProvincePopulation(response([sejong], 2), '36', '202611')).toThrow('POPULATION_API_PAGE')
  expect(() => parseProvincePopulation(response([sejong]), '36', '202610')).toThrow('INVALID_POPULATION_ROW')
  expect(() => parseProvincePopulation(response([sejong]), '43', '202611')).toThrow('INCOMPLETE_POPULATION_PROVINCE')
})

it('preserves official city totals and derives missing city totals from leaf districts', () => {
  const counts = Object.fromEntries(tradeRegions.map(code => [code, 100]))
  const city = '41110'
  const totals = nationwidePopulationRows(counts, '202611')
  expect(totals).toHaveLength(Object.keys(regions).length)
  expect(totals.find(row => row.region === city)?.residents).toBe((regionScope(city).length - 1) * 100)
  expect(nationwidePopulationRows({ ...counts, [city]: 500 }, '202611').find(row => row.region === city)?.residents).toBe(500)
  delete counts['36110']
  expect(() => nationwidePopulationRows(counts, '202611')).toThrow('INCOMPLETE_POPULATION_MONTH')
})

it('maps official designations to current nonoverlapping district codes', () => {
  const decline = [...data.decline, ...data.declineVitality]
  const interest = [...data.interest, ...data.interestVitality]
  expect(decline).toHaveLength(92)
  expect(interest).toHaveLength(18)
  expect(new Set([...decline, ...interest]).size).toBe(110)
  expect([...decline, ...interest].every(code => Object.hasOwn(regions, code))).toBe(true)
})
