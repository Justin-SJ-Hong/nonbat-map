interface VWorldResponse {
  response?: {
    status?: string
    error?: { code?: string }
    result?: { point?: { x?: string, y?: string } }
  }
}

export class GeocodeError extends Error {
  constructor(public readonly code: string) {
    super('Geocoder failure: ' + code)
    this.name = 'GeocodeError'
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
    address: query, key: key.trim()
  }).toString()
  let response: Response
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  } catch (error) {
    throw new GeocodeError(error instanceof Error && error.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK')
  }
  if (!response.ok) throw new GeocodeError('HTTP_' + response.status)
  let data: VWorldResponse
  try {
    data = await response.json() as VWorldResponse
  } catch {
    throw new GeocodeError('INVALID_RESPONSE')
  }
  if (data.response?.status === 'NOT_FOUND') return null
  if (data.response?.status !== 'OK') {
    const code = data.response?.error?.code
    // Provider messages and request URLs may contain the API key. Log only codes.
    throw new GeocodeError(code && /^[A-Z][A-Z0-9_]{0,39}$/.test(code) ? code : 'PROVIDER_ERROR')
  }
  const { x, y } = data.response.result?.point ?? {}
  const longitude = Number(x)
  const latitude = Number(y)
  if (!x || !y || !Number.isFinite(longitude) || !Number.isFinite(latitude)
    || longitude < 124 || longitude > 132 || latitude < 33 || latitude > 39) {
    throw new GeocodeError('INVALID_COORDINATES')
  }
  return { latitude, longitude }
}
