import data from './data/region-designations.json'
import { regionScope } from './regions'

export const designationSource = data.source
export const designationEffectiveDate = data.effectiveDate
const declining = new Set([...data.decline, ...data.declineVitality].flatMap(regionScope))
const interested = new Set([...data.interest, ...data.interestVitality].flatMap(regionScope))
const vitality = new Set([...data.declineVitality, ...data.interestVitality].flatMap(regionScope))

export function isDecliningRegion(code: string) {
  return declining.has(code)
}

export function regionDesignation(code: string) {
  const label = declining.has(code) ? '인구감소지역' : interested.has(code) ? '인구감소관심지역' : null
  return label && vitality.has(code) ? label + ' · 인구활력+' : label
}
