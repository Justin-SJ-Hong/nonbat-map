import { resolveRegion, regions } from '../../shared/regions'
import { landTypes } from '../../shared/farmland'
import type { LandType, Listing } from '../../shared/farmland'

type Item = Record<string, string | number>
interface Envelope {
  header?: { resultCode?: string | number }
  body?: { totalCount?: number | string, items?: { item?: Item | Item[] } | null }
}
export function normalizeOnbid(item: Item, checkedAt: string) {
  if (String(item.dspsMthodCd).padStart(4, '0') !== '0001') return null
  const address = String(item.cltrAdr || '').trim()
  const region = resolveRegion(address)
  const land = String(item.cltrUsgSclsCtgrNm || '').trim() as LandType
  if (!region || !landTypes.includes(land)) return null
  const parts = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(item.cltrBidEndDt))
  const ids = [item.onbidPbancNo, item.onbidCltrno, item.pbctCdtnNo, item.pbctNo]
  if (!parts || !ids.every(id => /^\d+$/.test(String(id)))) throw new Error('Invalid Onbid listing')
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
    area: null, comparableArea: false, priceLabel: '최저입찰가', deadline, checkedAt,
    status: states[state] ?? 'unknown',
    source: '온비드 · ' + String(item.prptDivNm || '공매'),
    url: 'https://www.onbid.co.kr/op/cltrpbancinf/pbanc/pbancdtlinf/PbancDtlInqController/mvmnPbancDtl.do?' + params
  }
}
export async function fetchOnbidPages(path: string, params: Record<string, string>, key: string) {
  const rows: Item[] = []
  for (let page = 1; page <= 50; page++) {
    const url = new URL('https://apis.data.go.kr/B010003/' + path)
    url.search = new URLSearchParams({ ...params, serviceKey: key, resultType: 'json', pageNo: String(page), numOfRows: '100' }).toString()
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) })
    if (!res.ok) throw new Error('Onbid HTTP error')
    const json = await res.json() as Envelope & { response?: Envelope }
    const payload = json.response ?? json
    const code = String(payload.header?.resultCode)
    if (!['0', '00', '000', '0000'].includes(code)) throw new Error('Onbid service error')
    const total = Number(payload.body?.totalCount)
    if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid Onbid count')
    const items = payload.body?.items?.item
    const batch = items ? Array.isArray(items) ? items : [items] : []
    rows.push(...batch)
    if (rows.length === total) return rows
    if (!batch.length || rows.length > total) throw new Error('Incomplete Onbid page')
  }
  throw new Error('Onbid page limit')
}
