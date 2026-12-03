import { XMLParser } from 'fast-xml-parser'
import { landTypes, type LandType } from '../../shared/farmland'

const parser = new XMLParser({ parseTagValue: false })
export async function fetchTrades(region: string, month: string, key: string) {
  const all: Record<string, string>[] = []
  for (let page = 1; ; page++) {
    if (page > 50) throw new Error('Trade page limit')
    const url = new URL('https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade')
    url.search = new URLSearchParams({ serviceKey: key, LAWD_CD: region, DEAL_YMD: month, pageNo: String(page), numOfRows: '100' }).toString()
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) })
    if (!response.ok) throw new Error('Trade HTTP error')
    const { response: payload } = parser.parse(await response.text())
    if (!['000', '00'].includes(payload?.header?.resultCode)) throw new Error('Trade service error')
    const total = Number(payload.body?.totalCount)
    if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid trade count')
    const items = payload.body?.items?.item
    const batch = items ? Array.isArray(items) ? items : [items] : []
    all.push(...batch)
    if (all.length === total) break
    if (!batch.length || all.length > total) throw new Error('Incomplete trade snapshot')
  }
  return all.filter(t => landTypes.includes(t.jimok as LandType) && !t.cdealType?.trim() && !t.cdealDay?.trim()).map((t, index) => {
    const price = Number(t.dealAmount?.replaceAll(',', '')) * 10000
    const area = Number(t.dealArea)
    if (!(price > 0 && Number.isSafeInteger(price) && area > 0 && Number.isFinite(area) && t.umdNm)) throw new Error('Invalid trade')
    return { id: [region, month, index].join('-'), region, month, town: t.umdNm, land: t.jimok!, area, price }
  })
}
