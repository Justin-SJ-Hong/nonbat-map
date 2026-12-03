import { regions, provinces } from './regions'

export { regions, provinces } from './regions'
export const landTypes = ['전', '답', '과수원'] as const
export type LandType = typeof landTypes[number]
export const propertyTypes = { '0010': '국유재산', '0007': '압류재산' } as const
export type PropertyType = keyof typeof propertyTypes
export interface Listing {
  propertyType?: PropertyType
  bundled?: boolean
  itemNumber?: string | null
  id: string
  region: string
  town: string
  land: LandType
  price: number | null
  area: number | null
  priceLabel: string
  comparableArea: boolean
  status: 'open' | 'closed' | 'cancelled' | 'scheduled' | 'opening' | 'awarded' | 'unsold' | 'negotiable' | 'unknown'
  originalAddress?: string | null
  noticeId?: string | null
  deadline: string
  checkedAt: string
  source: string
  url: string | null
}
export const statusOptions = {
  active: '진행 중·입찰 예정',
  open: '입찰 진행 중',
  scheduled: '입찰 예정',
  all: '전체 (마감·결과 포함)'
} as const
export type SearchStatus = keyof typeof statusOptions

export function matchesStatus(listing: Pick<Listing, 'status' | 'deadline'>, filter: SearchStatus, now: number) {
  if (filter === 'all') return true
  const matched = filter === 'active' ? ['open', 'scheduled'].includes(listing.status) : listing.status === filter
  return matched && Date.parse(listing.deadline) > now
}

export function parseSearch(input: Record<string, unknown>) {
  function field(name: string) {
    const value = input[name] ?? ''
    if (typeof value !== 'string') throw new Error('검색 조건을 한 번씩 입력해 주세요.')
    return value
  }
  const district = field('region')
  const province = field('province')
  if (province && !Object.hasOwn(provinces, province)) throw new Error('시도를 확인해 주세요.')
  if (province && district && !district.startsWith(province)) throw new Error('선택한 시도에 속한 시군구를 선택해 주세요.')
  const region = district || province
  const status = field('status') || 'active'
  if (!Object.hasOwn(statusOptions, status)) throw new Error('입찰 상태를 확인해 주세요.')
  const decline = field('decline')
  if (decline && decline !== '1') throw new Error('인구감소지역 조건을 확인해 주세요.')
  const propertyType = field('propertyType')
  if (propertyType && !Object.hasOwn(propertyTypes, propertyType)) throw new Error('재산 유형을 확인해 주세요.')
  const sort = field('sort') || 'price'
  if (sort !== 'price' && sort !== 'unitPrice') throw new Error('정렬 조건을 확인해 주세요.')
  const land = field('land')
  const budget = field('budget')
  const page = field('page') || '1'
  if (region && !Object.hasOwn(regions, region) && !Object.hasOwn(provinces, region)) throw new Error('검색할 수 있는 지역을 선택해 주세요.')
  if (land && !landTypes.includes(land as LandType)) throw new Error('지목을 확인해 주세요.')
  if (budget && !/^\d{1,9}$/.test(budget)) throw new Error('예산은 만 원 단위의 정수로 입력해 주세요.')
  if (!/^[1-9]\d{0,4}$/.test(page)) throw new Error('페이지 번호를 확인해 주세요.')
  return { region, sort: sort as 'price' | 'unitPrice', declineOnly: decline === '1', propertyType: propertyType as PropertyType | '', status: status as SearchStatus, land: land as LandType | '', budget: budget ? Number(budget) * 10000 : null, page: Number(page) }
}
export function pricePerSquareMeter(listing: Pick<Listing, 'price' | 'area' | 'comparableArea' | 'bundled'>) {
  if (listing.bundled || !listing.comparableArea || listing.price === null || !listing.area || listing.area <= 0) return null
  return Math.round(listing.price / listing.area)
}

export function won(value: number | null) {
  if (value === null) return '가격 미공개'
  return value && value % 10000 === 0 ? (value / 10000).toLocaleString('ko-KR') + '만 원' : value.toLocaleString('ko-KR') + '원'
}
export function regionName(code: string) {
  return regions[code as keyof typeof regions] || code
}
export function koreanDate(value: string) {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(value))
}

export const finalStatuses = ['awarded', 'unsold', 'cancelled'] as const

export function bidStatus(listing: Pick<Listing, 'status' | 'deadline'>, now: number) {
  const ended = now >= Date.parse(listing.deadline)
  let bidding = ended ? '입찰 마감' : '입찰 진행 중'
  if (listing.status === 'scheduled' && !ended) bidding = '입찰 예정'
  if (listing.status === 'unknown' && !ended) bidding = '입찰 상태 미확인'
  if (['closed', 'opening', 'awarded', 'unsold', 'negotiable'].includes(listing.status)) bidding = '입찰 마감'
  if (listing.status === 'cancelled') bidding = '입찰 취소'

  const results: Partial<Record<Listing['status'], string>> = {
    awarded: '낙찰 확정', unsold: '유찰 확정', cancelled: '취소 확인',
    opening: '개찰 중', negotiable: '수의계약 가능'
  }
  const result = results[listing.status] ?? (bidding === '입찰 마감' ? '결과 확인 대기' : '결과 발표 전')
  return { bidding, result }
}

export interface MapLocation {
  id: string
  address: string
  latitude: number
  longitude: number
}
