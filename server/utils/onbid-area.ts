import type { LandType } from '../../shared/farmland'
import { OnbidError } from './onbid'

interface AreaEntry {
  clandCont?: string
  sqmsCont?: string | number
  pursAlcCont?: string
}

interface PropertyDetail {
  cltrMngNo?: string
  pbctCdtnNo?: string | number
  onbidCltrno?: string | number
  batcBidYn?: string | null
  alcYn?: string | null
  batcBidCltrClgList?: unknown[] | null
  totalamtUnpcDivCd?: string | number
  sqmsList?: AreaEntry[]
}

export function readOnbidArea(detail: PropertyDetail, land: LandType) {
  const entry = detail.sqmsList?.[0]
  if (detail.batcBidYn === 'Y' || detail.batcBidCltrClgList?.length || detail.sqmsList?.length !== 1 || entry?.clandCont?.split('>').at(-1)?.trim() !== land) return null
  const value = String(entry.sqmsCont ?? '').trim().replace(/,/g, '').replace(/\s*(?:m²|㎡|m2)$/i, '')
  if (!/^\d+(?:\.\d+)?$/.test(value)) return null
  const area = Number(value)
  if (!Number.isFinite(area) || area <= 0) return null
  const share = entry.pursAlcCont?.trim().replace(/\s+/g, '')
  const explicitWhole = share !== undefined && ['전체', '전부', '1/1'].includes(share)
  const noFraction = share === undefined || share === '' || share === '-'
  const whole = detail.alcYn !== 'Y' && (explicitWhole || (detail.alcYn === 'N' && noFraction))
  return { area, comparableArea: whole && String(detail.totalamtUnpcDivCd).padStart(4, '0') === '0001' }
}

export async function fetchOnbidArea(key: string, itemNumber: string, condition: string, itemId: string, land: LandType) {
  const url = new URL('https://apis.data.go.kr/B010003/OnbidRlstDtlSrvc2/getRlstDtlInf2')
  url.search = new URLSearchParams({
    serviceKey: key, resultType: 'json', pageNo: '1', numOfRows: '1', cltrMngNo: itemNumber, pbctCdtnNo: condition
  }).toString()
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (response.status === 401 || response.status === 403) throw new OnbidError('DETAIL_ACCESS_DENIED')
  if (!response.ok) throw new OnbidError('DETAIL_HTTP_ERROR')
  const json = await response.json()
  const data = json?.response ?? json
  if (!['0', '00', '000', '0000'].includes(String(data?.header?.resultCode))) throw new OnbidError('DETAIL_SERVICE_ERROR')
  const items: PropertyDetail[] | PropertyDetail | undefined = data.body?.items?.item
  const detail = Array.isArray(items) ? items[0] : items
  if (!detail) return null
  if (detail.cltrMngNo !== itemNumber || String(detail.pbctCdtnNo) !== condition || String(detail.onbidCltrno) !== itemId) {
    throw new OnbidError('DETAIL_ID_MISMATCH')
  }
  return readOnbidArea(detail, land)
}
