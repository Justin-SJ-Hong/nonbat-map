import { resolveRegion, regions } from '../../shared/regions'
import { landTypes, propertyTypes } from '../../shared/farmland'
import type { LandType, Listing, PropertyType } from '../../shared/farmland'

export type OnbidItem = Record<string, string | number>
type Item = OnbidItem
interface Envelope {
  header?: { resultCode?: string | number }
  body?: { totalCount?: number | string, items?: { item?: Item | Item[] } | null }
}
export class OnbidError extends Error {
  constructor(public readonly code: string) {
    super('Onbid failure: ' + code)
    this.name = 'OnbidError'
  }
}
export function normalizeOnbid(item: Item, checkedAt: string) {
  if (String(item.dspsMthodCd).padStart(4, '0') !== '0001') return null
  const propertyType = String(item.prptDivCd).padStart(4, '0') as PropertyType
  if (!Object.hasOwn(propertyTypes, propertyType)) return null
  const address = String(item.cltrAdr || '').trim()
  const region = resolveRegion(address)
  const land = String(item.cltrUsgSclsCtgrNm || '').trim() as LandType
  if (!region || !landTypes.includes(land)) return null
  const parts = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(item.cltrBidEndDt))
  const ids = [item.onbidPbancNo, item.onbidCltrno, item.pbctCdtnNo, item.pbctNo]
  if (!parts || !ids.every(id => /^\d+$/.test(String(id)))) throw new OnbidError('INVALID_LISTING')
  const deadline = new Date(parts[1] + '-' + parts[2] + '-' + parts[3] + 'T' + parts[4] + ':' + parts[5] + ':00+09:00').toISOString()
  const state = String(item.pbctStatCd).padStart(4, '0')
  const states: Record<string, Listing['status']> = {
    '0001': 'scheduled', '0002': 'open', '0003': 'closed',
    '0006': 'opening', '0009': 'negotiable', '0010': 'awarded',
    '0011': 'unsold', '0012': 'cancelled'
  }
  const amount = String(item.lowstBidPrcIndctCont ?? '').replace(/[,\s원]/g, '')
  const price = /^\d+$/.test(amount) && Number.isSafeInteger(Number(amount)) ? Number(amount) : null
  const params = new URLSearchParams({
    onbidPbancNo: String(item.onbidPbancNo), onbidCltrno: String(item.onbidCltrno),
    pbctCdtnNo: String(item.pbctCdtnNo), pbctNo: String(item.pbctNo), cltrScrnGrpCd: '1', cltrPrptDivCd: String(Number(item.prptDivCd))
  })
  return {
    id: 'onbid-' + ids.join('-'), noticeId: String(item.pbancMngNo || '') || null, originalAddress: address, region, land, town: address.split(/\s+/).slice(region === '36110' ? 1 : regions[region]!.split(' ').length).join(' '), price,
    propertyType, bundled: item.batcBidYn === 'Y', itemNumber: String(item.cltrMngNo || '') || null,
    area: null, comparableArea: false, priceLabel: '최저입찰가', deadline, checkedAt,
    status: states[state] ?? 'unknown',
    source: '온비드 · ' + propertyTypes[propertyType],
    url: 'https://www.onbid.co.kr/op/cltrpbancinf/pbanc/pbancdtlinf/PbancDtlInqController/mvmnPbancDtl.do?' + params
  }
}
export async function fetchOnbidPage(path: string, params: Record<string, string>, key: string, page: number) {
  if (!Number.isSafeInteger(page) || page < 1) throw new OnbidError('INVALID_PAGE')
  const url = new URL('https://apis.data.go.kr/B010003/' + path)
  url.search = new URLSearchParams({ ...params, serviceKey: key, resultType: 'json', pageNo: String(page), numOfRows: '100' }).toString()
  let res: Response
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(12000) })
  } catch {
    throw new OnbidError('NETWORK_ERROR')
  }
  if (!res.ok) throw new OnbidError('HTTP_ERROR')
  let json: Envelope & { response?: Envelope }
  try {
    json = await res.json()
  } catch {
    throw new OnbidError('INVALID_RESPONSE')
  }
  const payload = json?.response ?? json
  if (!['0', '00', '000', '0000'].includes(String(payload?.header?.resultCode))) throw new OnbidError('SERVICE_ERROR')
  const total = Number(payload.body?.totalCount)
  if (!Number.isSafeInteger(total) || total < 0) throw new OnbidError('INVALID_COUNT')
  const item = payload.body?.items?.item
  const items = item ? Array.isArray(item) ? item : [item] : []
  const expected = Math.min(100, Math.max(0, total - (page - 1) * 100))
  if (page > 1 && expected === 0) throw new OnbidError('PAGE_OUT_OF_RANGE')
  if (items.length !== expected) throw new OnbidError('INCOMPLETE_PAGE')
  return { items, total, hasMore: page * 100 < total }
}
