import { bigint, boolean, doublePrecision, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core'
import type { LandType, Listing } from '../../shared/farmland'

export const listings = pgTable('listings', {
  id: text().primaryKey(),
  noticeId: text(),
  originalAddress: text(),
  region: text().notNull(),
  town: text().notNull(),
  land: text().$type<LandType>().notNull(),
  price: bigint({ mode: 'number' }),
  area: doublePrecision(),
  comparableArea: boolean().notNull(),
  priceLabel: text().notNull(),
  status: text().$type<Listing['status']>().notNull(),
  deadline: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
  checkedAt: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
  source: text().notNull(),
  url: text().notNull()
})
export const population = pgTable('population_monthly', {
  region: text().notNull(), month: text().notNull(), residents: integer().notNull()
}, t => [primaryKey({ columns: [t.region, t.month] })])
export const trades = pgTable('land_trades', {
  id: text().primaryKey(), region: text().notNull(), town: text().notNull(), land: text().notNull(),
  month: text().notNull(), area: doublePrecision().notNull(), price: bigint({ mode: 'number' }).notNull()
})

export const syncRuns = pgTable('sync_runs', {
  id: text().primaryKey(),
  started: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
  finished: timestamp({ withTimezone: true, mode: 'string' }),
  status: text().notNull(),
  records: integer().notNull().default(0)
})

export const tradeSyncTargets = pgTable('trade_sync_targets', {
  region: text().primaryKey(),
  checkedAt: timestamp({ withTimezone: true, mode: 'string' })
})

export const geocodes = pgTable('geocodes', {
  address: text().primaryKey(),
  latitude: doublePrecision(),
  longitude: doublePrecision(),
  checkedAt: timestamp({ withTimezone: true, mode: 'string' }).notNull()
})
