import { randomUUID, timingSafeEqual } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { syncRuns } from '../database/schema'
import { catalogDb } from './catalog'
import type { H3Event } from 'h3'

type Db = NonNullable<ReturnType<typeof catalogDb>>
type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0]

export function syncContext(event: H3Event) {
  setHeader(event, 'Cache-Control', 'no-store')
  const secret = process.env.CRON_SECRET
  const expected = Buffer.from('Bearer ' + secret)
  const provided = Buffer.from(getHeader(event, 'authorization') ?? '')
  if (!secret || provided.length !== expected.length || !timingSafeEqual(expected, provided))
    throw createError({ statusCode: 401 })
  const db = catalogDb()
  const key = process.env.DATA_GO_KR_SERVICE_KEY
  if (!db || !key) throw createError({ statusCode: 503, statusMessage: 'Missing sync configuration' })
  return { db, key }
}

export async function runSync(event: H3Event, source: 'trades' | 'onbid', work: (tx: Transaction, key: string, started: string) => Promise<number>) {
  const { db, key } = syncContext(event)
  const started = new Date().toISOString()
  const id = source + '-' + randomUUID()
  await db.insert(syncRuns).values({ id, started, status: 'running' })
  try {
    return await db.transaction(async (tx) => {
      const [lock] = await tx.execute(sql`select pg_try_advisory_xact_lock(${source === 'onbid' ? 437601 : 437602}::bigint) as acquired`)
      if (!lock?.acquired) {
        await tx.update(syncRuns).set({ finished: started, status: 'skipped' }).where(eq(syncRuns.id, id))
        return { skipped: true }
      }
      const records = await work(tx, key, started)
      await tx.update(syncRuns).set({ finished: new Date().toISOString(), status: 'ok', records }).where(eq(syncRuns.id, id))
      return { records }
    })
  } catch {
    await db.update(syncRuns).set({ finished: new Date().toISOString(), status: 'failed' }).where(eq(syncRuns.id, id))
    throw createError({ statusCode: 502, statusMessage: 'Source sync failed' })
  }
}
