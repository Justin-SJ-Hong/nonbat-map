import { describe, expect, it } from 'vitest'
import { provinces, regions, regionScope, resolveRegion, tradeRegions } from '../../shared/regions'
import { normalizeOnbid } from '../../server/utils/onbid'
import { parseSearch } from '../../shared/farmland'

describe('전국 지역', () => {
  it('offers all published provinces and accepts province or district filters', () => {
    expect(Object.keys(provinces).length).toBeGreaterThanOrEqual(16)
    for (const code of [...Object.keys(provinces), ...Object.keys(regions)]) {
      expect(parseSearch({ region: code }).region).toBe(code)
      expect(regionScope(code).length).toBeGreaterThan(0)
    }
    expect(regionScope('41')).toContain('41111')
    expect(regionScope('41110')).toContain('41111')
    expect(tradeRegions).not.toContain('41110')
    expect(tradeRegions).toContain('41111')
  })
  it.each([
    ['충북 괴산군 청천면', '43760'],
    ['경기도 수원시 장안구 정자동', '41111'],
    ['세종특별자치시 조치원읍', '36110'],
    ['제주특별자치도 제주시 애월읍', '50110'],
    ['강원도 춘천시 남산면', '51110'],
    ['전라남도 담양군 담양읍', '12710'],
    ['광주광역시 동구', '12210'],
    ['부산광역시 강서구 대저1동', '26440']
  ])('matches address %s to %s', (address, code) => {
    expect(resolveRegion(address)).toBe(code)
  })
  it('keeps an unmatched address unclassified', () => {
    expect(resolveRegion('미확인 주소')).toBeNull()
    expect(() => parseSearch({ region: '99999' })).toThrow()
  })
  it('imports eligible farmland outside the original trial region and preserves its town', () => {
    expect(normalizeOnbid({
      dspsMthodCd: '0001', prptDivCd: '0010', cltrAdr: '경기도 수원시 장안구 정자동 1',
      cltrUsgSclsCtgrNm: '전', cltrBidEndDt: '202612201700',
      onbidPbancNo: '1', onbidCltrno: '2', pbctCdtnNo: '3', pbctNo: '4', pbctStatCd: '0002'
    }, '2026-12-03')).toMatchObject({ region: '41111', town: '정자동 1', status: 'open' })
  })
})

it('combines separate province and district fields and preserves legacy URLs', () => {
  expect(parseSearch({ province: '43', region: '' }).region).toBe('43')
  expect(parseSearch({ province: '43', region: '43760' }).region).toBe('43760')
  expect(parseSearch({ region: '43760' }).region).toBe('43760')
  expect(parseSearch({ region: '43' }).region).toBe('43')
  expect(() => parseSearch({ province: '41', region: '43760' })).toThrow()
  expect(() => parseSearch({ province: ['41', '43'] })).toThrow()
})
