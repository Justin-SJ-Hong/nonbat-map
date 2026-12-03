import { bigint, boolean, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core'
import type { LandType, Listing, PropertyType } from '../../shared/farmland'

export const listings = pgTable('listings', {
  id: text().primaryKey(),
  noticeId: text(),
  propertyType: text().$type<PropertyType>().notNull().default('0010'),
  bundled: boolean().notNull().default(false),
  itemNumber: text(),
  areaCheckedAt: timestamp({ withTimezone: true, mode: 'string' }),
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
export const populationSyncParts = pgTable('population_sync_parts', {
  month: text().notNull(),
  province: text().notNull(),
  counts: jsonb().$type<Record<string, number>>(),
  attemptedAt: timestamp({ withTimezone: true, mode: 'string' }),
  lastError: text()
}, t => [primaryKey({ columns: [t.month, t.province] })])

export const trades = pgTable('land_trades', {
  id: text().primaryKey(), region: text().notNull(), town: text().notNull(), land: text().notNull(),
  month: text().notNull(), area: doublePrecision().notNull(), price: bigint({ mode: 'number' }).notNull()
})

export const syncRuns = pgTable('sync_runs', {
  id: text().primaryKey(),
  started: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
  finished: timestamp({ withTimezone: true, mode: 'string' }),
  status: text().notNull(),
  records: integer().notNull().default(0),
  progress: jsonb().$type<{ pages: number, failed: number, pending: number }>(),
  errorCode: text()
})

export const onbidSyncJobs = pgTable('onbid_sync_jobs', {
  id: text().primaryKey(),
  kind: text().$type<'discovery' | 'notice'>().notNull(),
  noticeId: text('notice_id'),
  params: jsonb().$type<Record<string, string>>().notNull().default({}),
  nextPage: integer('next_page').notNull().default(1),
  total: integer(),
  availableAt: timestamp('available_at', { withTimezone: true, mode: 'string' }).notNull(),
  leaseToken: text('lease_token'),
  leaseUntil: timestamp('lease_until', { withTimezone: true, mode: 'string' }),
  failures: integer().notNull().default(0),
  lastError: text('last_error'),
  lastSuccessAt: timestamp('last_success_at', { withTimezone: true, mode: 'string' }),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull()
}, t => [index('onbid_sync_jobs_due_idx').on(t.availableAt)])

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
