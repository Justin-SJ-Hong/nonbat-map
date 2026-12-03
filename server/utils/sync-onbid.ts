import { isNull, lt, notInArray, or } from 'drizzle-orm'
import { listings } from '../database/schema'
import { finalStatuses } from '../../shared/farmland'
import { fetchOnbidPages, normalizeOnbid } from './onbid'
import type { catalogDb } from './catalog'

type Db = NonNullable<ReturnType<typeof catalogDb>>
type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0]

export async function syncOnbid(tx: Transaction, key: string, started: string) {
  const previousDay = new Date(Date.parse(started) - 24 * 3600000).toISOString()
  const tracked = await tx.select({ noticeId: listings.noticeId }).from(listings).where(or(
    notInArray(listings.status, [...finalStatuses]),
    lt(listings.checkedAt, previousDay)
  ))
  // Pre-migration listings lack a notice reference. Rediscover recent notices
  // to attach it without changing the existing outcome when a record is absent.
  const legacy = await tx.select({ id: listings.id }).from(listings).where(isNull(listings.noticeId)).limit(1)
  const date = (days: number) => new Date(Date.parse(started) + (days * 24 + 9) * 3600000).toISOString().slice(0, 10).replaceAll('-', '')
  const notices = await fetchOnbidPages('OnbidPbancListSrvc2/getPbancList2', {
    cltrTypeCd: '0001', prptDivCd: '0010', dspsMthodCd: '0001',
    opbdDtStart: date(legacy.length ? -30 : 0), opbdDtEnd: date(14)
  }, key)
  const ids = new Set(notices.map(n => String(n.pbancMngNo || '')))
  for (const row of tracked) {
    if (row.noticeId) ids.add(row.noticeId)
  }

  let records = 0
  for (const notice of ids) {
    if (!notice) throw new Error('Missing notice id')
    const items = await fetchOnbidPages('OnbidPbancCltrDtlSrvc2/getPbancCltrInf2', { pbancMngNo: notice }, key)
    for (const item of items) {
      const row = normalizeOnbid({ ...item, pbancMngNo: notice }, started)
      if (row) {
        await tx.insert(listings).values(row).onConflictDoUpdate({ target: listings.id, set: row })
        records++
      }
    }
  }
  return records
}
