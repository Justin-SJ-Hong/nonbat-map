import { afterEach, expect, it, vi } from 'vitest'
import { fetchOnbidPage } from '../../server/utils/onbid'

afterEach(() => vi.unstubAllGlobals())
const params = { pbancMngNo: '202612-123-00' }
function respond(total: number, items: unknown[]) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
    header: { resultCode: '00' }, body: { totalCount: total, items: { item: items } }
  })))
}

it('requests one page and identifies the final page from the complete source count', async () => {
  respond(101, [{ onbidCltrno: '101' }])
  expect(await fetchOnbidPage('OnbidPbancCltrDtlSrvc2/getPbancCltrInf2', params, 'fixture', 2))
    .toEqual({ items: [{ onbidCltrno: '101' }], total: 101, hasMore: false })
  const request = vi.mocked(fetch).mock.calls[0]![0] as URL
  expect(request.searchParams.get('numOfRows')).toBe('100')
  expect(request.searchParams.get('pageNo')).toBe('2')
})

it('rejects a partial page instead of advancing past unreceived rows', async () => {
  respond(101, [{ onbidCltrno: '1' }])
  await expect(fetchOnbidPage('fixture', params, 'fixture', 1)).rejects.toMatchObject({ code: 'INCOMPLETE_PAGE' })
})

it('distinguishes disappearing pages so a shrinking source can be rediscovered', async () => {
  respond(100, [])
  await expect(fetchOnbidPage('fixture', params, 'fixture', 2)).rejects.toMatchObject({ code: 'PAGE_OUT_OF_RANGE' })
  respond(0, [])
  expect(await fetchOnbidPage('fixture', params, 'fixture', 1)).toEqual({ items: [], total: 0, hasMore: false })
})

it('sanitizes network, provider and invalid JSON failures', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('https://source?serviceKey=secret')))
  await expect(fetchOnbidPage('fixture', params, 'secret', 1))
    .rejects.toMatchObject({ code: 'NETWORK_ERROR', message: 'Onbid failure: NETWORK_ERROR' })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ header: { resultCode: '30', resultMsg: 'secret' } })))
  await expect(fetchOnbidPage('fixture', params, 'secret', 1)).rejects.toMatchObject({ code: 'SERVICE_ERROR' })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>temporarily unavailable</html>')))
  await expect(fetchOnbidPage('fixture', params, 'secret', 1)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})
