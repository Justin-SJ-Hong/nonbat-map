import { provinces, regions, regionScope, tradeRegions } from '../../shared/regions'

const apiUrl = 'https://apis.data.go.kr/1741000/stdgSexdAgePpltn/selectStdgSexdAgePpltn'
export type PopulationCounts = Record<string, number>

export function latestClosedPopulationMonth(now: number) {
  const korea = new Date(now + 9 * 3600000)
  return new Date(Date.UTC(korea.getUTCFullYear(), korea.getUTCMonth() - 1, 1)).toISOString().slice(0, 7).replace('-', '')
}

export function parseProvincePopulation(payload: unknown, province: string, month: string) {
  const { Response: data } = (payload ?? {}) as {
    Response?: {
      head?: { resultCode?: string | number, totalCount?: string | number }
      items?: { item?: unknown }
    }
  }
  if (!['0', '00'].includes(String(data?.head?.resultCode))) throw new Error('POPULATION_API_RESULT')
  const total = Number(data?.head?.totalCount)
  const item = data?.items?.item
  const rows = Array.isArray(item) ? item : item ? [item] : []
  if (!Number.isSafeInteger(total) || total < 1 || total !== rows.length) throw new Error('POPULATION_API_PAGE')
  const counts: PopulationCounts = {}
  for (const row of rows) {
    const code = String(row?.stdgCd ?? '')
    const region = code.slice(0, 5)
    if (!/^\d{5}00000$/.test(code) || !region.startsWith(province) || !Object.hasOwn(regions, region)) continue
    const number = String(row?.totNmprCnt ?? '')
    if (String(row?.statsYm) !== month || !/^\d+$/.test(number) || Number(number) > 2147483647 || Object.hasOwn(counts, region)) {
      throw new Error('INVALID_POPULATION_ROW')
    }
    counts[region] = Number(number)
  }
  if (tradeRegions.some(code => code.startsWith(province) && !Object.hasOwn(counts, code))) {
    throw new Error('INCOMPLETE_POPULATION_PROVINCE')
  }
  return counts
}

export async function fetchProvincePopulation(key: string, province: string, month: string) {
  if (!Object.hasOwn(provinces, province) || !/^\d{4}(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error('INVALID_POPULATION_REQUEST')
  }
  const url = new URL(apiUrl)
  url.search = new URLSearchParams({
    serviceKey: key, stdgCd: province.padEnd(10, '0'), srchFrYm: month, srchToYm: month,
    lv: '2', regSeCd: '1', type: 'JSON', numOfRows: '100', pageNo: '1'
  }).toString()
  let response: Response
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(10000) })
  } catch {
    throw new Error('POPULATION_API_NETWORK')
  }
  if (!response.ok) throw new Error(response.status === 403 ? 'POPULATION_API_ACCESS_DENIED' : 'POPULATION_API_HTTP')
  return parseProvincePopulation(await response.json(), province, month)
}

export function nationwidePopulationRows(counts: PopulationCounts, month: string) {
  if (tradeRegions.some(code => !Object.hasOwn(counts, code))) throw new Error('INCOMPLETE_POPULATION_MONTH')
  const leaves = new Set(tradeRegions)
  return Object.keys(regions).map(region => ({
    region, month,
    residents: counts[region] ?? regionScope(region).filter(code => leaves.has(code))
      .reduce((total, code) => total + counts[code]!, 0)
  }))
}
