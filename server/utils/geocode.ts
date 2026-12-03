interface VWorldResponse {
  response?: {
    status?: string
    result?: { point?: { x?: string, y?: string } }
  }
}

export function parcelAddress(address: string) {
  // Reject obscured addresses, bundled parcels and town-level results.
  const clean = address.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
  if (/[*＊]|외\s*\d|일괄|[,;、]/.test(clean) || !/\s(?:산\s*)?\d+(?:-\d+)?$/.test(clean)) return null
  return clean
}

export async function geocodeParcel(address: string, key: string) {
  const query = parcelAddress(address)
  if (!query) return null
  const url = new URL('https://api.vworld.kr/req/address')
  url.search = new URLSearchParams({
    service: 'address', request: 'getcoord', version: '2.0',
    crs: 'epsg:4326', type: 'PARCEL', format: 'json', refine: 'false',
    address: query, key
  }).toString()
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error('Geocoder HTTP failure')
  const data = await response.json() as VWorldResponse
  if (data.response?.status === 'NOT_FOUND') return null
  if (data.response?.status !== 'OK') throw new Error('Geocoder service failure')
  const { x, y } = data.response.result?.point ?? {}
  const longitude = Number(x)
  const latitude = Number(y)
  if (!x || !y || !Number.isFinite(longitude) || !Number.isFinite(latitude)
    || longitude < 124 || longitude > 132 || latitude < 33 || latitude > 39) {
    throw new Error('Invalid geocoder coordinates')
  }
  return { latitude, longitude }
}
