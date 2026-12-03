import { and, asc, count, desc, eq, gt, lte, inArray, sql } from 'drizzle-orm'
import { listings, population, trades } from '../database/schema'
import { examples, sampleTime } from '../data/examples'
import { matchesStatus, pricePerSquareMeter, type parseSearch } from '../../shared/farmland'
import { isDecliningRegion } from '../../shared/region-designations'
import { regionScope } from '../../shared/regions'
import { createDatabase } from './db'

let connection: ReturnType<typeof createDatabase> | undefined
export function catalogDb() {
  const url = useRuntimeConfig().databaseUrl
  if (!url) return null
  connection ??= createDatabase(url)
  return connection.db
}

export async function searchCatalog(q: ReturnType<typeof parseSearch>) {
  const db = catalogDb()
  const selectedRegions = regionScope(q.region)
  const scope = q.declineOnly ? selectedRegions.filter(isDecliningRegion) : selectedRegions
  const size = 12
  const offset = (q.page - 1) * size
  if (!db) {
    const sortValue = q.sort === 'unitPrice' ? pricePerSquareMeter : (row: { price: number | null }) => row.price
    const matches = examples.filter(l => matchesStatus(l, q.status, Date.parse(sampleTime))
      && (!q.propertyType || (l.propertyType ?? '0010') === q.propertyType)
      && scope.includes(l.region) && (!q.land || l.land === q.land)
      && (q.budget === null || (l.price !== null && l.price <= q.budget)))
      .sort((a, b) => (sortValue(a) ?? Infinity) - (sortValue(b) ?? Infinity) || a.id.localeCompare(b.id))
    return { sample: true, asOf: sampleTime, rows: matches.slice(offset, offset + size), pages: Math.ceil(matches.length / size), total: matches.length }
  }
  const statusFilter = q.status === 'all'
    ? undefined
    : and(
        q.status === 'active' ? inArray(listings.status, ['open', 'scheduled']) : eq(listings.status, q.status),
        gt(listings.deadline, new Date().toISOString())
      )
  const filter = and(statusFilter,
    q.propertyType ? eq(listings.propertyType, q.propertyType) : undefined,
    q.region || q.declineOnly ? inArray(listings.region, scope) : undefined, q.land ? eq(listings.land, q.land) : undefined,
    q.budget === null ? undefined : lte(listings.price, q.budget))
  const order = q.sort === 'unitPrice'
    ? sql`case when ${listings.comparableArea} and not ${listings.bundled} then round(${listings.price} / nullif(${listings.area}, 0)) end asc nulls last`
    : asc(listings.price)
  const rows = await db.select().from(listings).where(filter).orderBy(order, asc(listings.id)).limit(size).offset(offset)
  const [summary] = await db.select({ total: count() }).from(listings).where(filter)
  const total = summary?.total ?? 0
  return { sample: false, asOf: new Date().toISOString(), rows, total, pages: Math.ceil(total / size) }
}
export async function listingDetail(id: string) {
  const db = catalogDb()
  const row = db ? (await db.select().from(listings).where(eq(listings.id, id)).limit(1))[0] : examples.find(l => l.id === id)
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Listing not found' })
  const residents = db ? (await db.select().from(population).where(eq(population.region, row.region)).orderBy(desc(population.month)).limit(1))[0] : null
  const nearby = db ? await db.select().from(trades).where(and(eq(trades.region, row.region), eq(trades.land, row.land))).orderBy(desc(trades.month), asc(trades.id)).limit(5) : []
  const closed = Date.parse(row.deadline) <= Date.parse(db ? new Date().toISOString() : sampleTime)
  return { sample: !db, asOf: db ? new Date().toISOString() : sampleTime, row, residents: residents ?? null, nearby, closed }
}
