import { afterEach, expect, it, vi } from 'vitest'
import { geocodeParcel, parcelAddress } from '../../server/utils/geocode'

afterEach(() => vi.unstubAllGlobals())

it('accepts parcel addresses and rejects incomplete and bundled addresses', () => {
  expect(parcelAddress('경기도 파주시 금촌동 1-2 (토지)')).toBe('경기도 파주시 금촌동 1-2')
  expect(parcelAddress('경기도 파주시 금촌동 산 1-2')).toBeTruthy()
  for (const address of ['경기도 파주시', '경기도 파주시 금촌동 1**', '경기도 파주시 금촌동 1 외 2필지', '경기도 파주시 금촌동 1, 2']) {
    expect(parcelAddress(address)).toBeNull()
  }
})

it('converts provider x/y into longitude/latitude and requests parcel coordinates', async () => {
  const request = vi.fn().mockResolvedValue(Response.json({ response: { status: 'OK', result: { point: { x: '127.12', y: '35.78' } } } }))
  vi.stubGlobal('fetch', request)
  expect(await geocodeParcel('전북특별자치도 전주시 완산구 평화동3가 342-1', 'fixture'))
    .toEqual({ longitude: 127.12, latitude: 35.78 })
  const url = request.mock.calls[0]![0] as URL
  expect(url.searchParams.get('type')).toBe('PARCEL')
  expect(url.searchParams.get('crs')).toBe('epsg:4326')
})

it('does not turn missing results, provider errors or invalid coordinates into pins', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ response: { status: 'NOT_FOUND' } })))
  expect(await geocodeParcel('경기도 파주시 금촌동 1', 'fixture')).toBeNull()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ response: { status: 'ERROR' } })))
  await expect(geocodeParcel('경기도 파주시 금촌동 1', 'fixture')).rejects.toThrow()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ response: { status: 'OK', result: { point: { x: '', y: '' } } } })))
  await expect(geocodeParcel('경기도 파주시 금촌동 1', 'fixture')).rejects.toThrow()
})
