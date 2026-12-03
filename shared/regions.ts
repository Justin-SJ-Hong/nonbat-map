import data from './data/regions.json'

export const regions: Readonly<Record<string, string>> = data.districts
export const provinces: Readonly<Record<string, string>> = data.provinces
export const regionOptions = Object.entries(provinces).map(([code, name]) => ({
  code, name,
  districts: Object.entries(regions).filter(([id]) => id.startsWith(code))
}))

const prefixes: Record<string, string> = {
  서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시', 인천: '인천광역시',
  대전: '대전광역시', 울산: '울산광역시', 세종: '세종특별자치시',
  경기: '경기도', 충북: '충청북도', 충남: '충청남도', 경북: '경상북도', 경남: '경상남도',
  강원: '강원특별자치도', 강원도: '강원특별자치도',
  전북: '전북특별자치도', 전라북도: '전북특별자치도', 제주: '제주특별자치도', 제주도: '제주특별자치도',
  전남: '전남광주통합특별시', 전라남도: '전남광주통합특별시', 광주: '전남광주통합특별시', 광주광역시: '전남광주통합특별시'
}
const addressRegions = Object.entries(regions).sort((a, b) => b[1].length - a[1].length)

export function resolveRegion(address: string) {
  const parts = address.trim().split(/\s+/)
  parts[0] = prefixes[parts[0]!] ?? parts[0]!
  const normalized = parts.join(' ')
  return addressRegions.find(([, name]) => normalized === name || normalized.startsWith(name + ' '))?.[0] ?? null
}

export function regionScope(code: string) {
  if (!code) return Object.keys(regions)
  const name = regions[code]
  if (name) return Object.keys(regions).filter(id => id === code || regions[id]!.startsWith(name + ' '))
  return Object.hasOwn(provinces, code) ? Object.keys(regions).filter(id => id.startsWith(code)) : []
}

// Aggregate city codes with child districts are selectable search groups.
// Real-estate API requests use the lowest available district level.
export const tradeRegions = Object.keys(regions).filter(code => regionScope(code).length === 1)
