import { eq, inArray } from 'drizzle-orm'
import { geocodes, listings } from '../../database/schema'
import { catalogDb } from '../../utils/catalog'
import { GeocodeError, geocodeParcel, parcelAddress } from '../../utils/geocode'
import { regionName, type MapLocation } from '../../../shared/farmland'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const value = getQuery(event).ids
  if (typeof value !== 'string') throw createError({ statusCode: 400 })
  const ids = [...new Set(value.split(','))]
  if (!ids.length || ids.length > 12 || ids.some(id => !/^onbid-[\d-]+$/.test(id))) throw createError({ statusCode: 400 })
  const db = catalogDb()
  if (!db) throw createError({ statusCode: 503 })
  const rows = await db.select().from(listings).where(inArray(listings.id, ids))
  const key = useRuntimeConfig().vworldApiKey
  const now = new Date().toISOString()
  const locations: MapLocation[] = []
  let unavailable = false
  // Cache by address so distinct auction rounds at the same parcel share a lookup.
  for (const row of rows) {
    const address = row.originalAddress || regionName(row.region) + ' ' + row.town
    if (!parcelAddress(address)) continue
    const [cached] = await db.select().from(geocodes).where(eq(geocodes.address, address))
    const lifetime = cached?.latitude === null ? 86400000 : 30 * 86400000
    let location = cached && Date.now() - Date.parse(cached.checkedAt) < lifetime ? cached : null
    if (!location && key) {
      try {
        const point = await geocodeParcel(address, key)
        const entry = { address, latitude: point?.latitude ?? null, longitude: point?.longitude ?? null, checkedAt: now }
        location = entry
        try {
          await db.insert(geocodes).values(entry).onConflictDoUpdate({ target: geocodes.address, set: entry })
        } catch {
          // A cache write failure must not discard coordinates already resolved.
          console.warn('[map/locations]', { code: 'CACHE_WRITE', listingId: row.id })
        }
      } catch (error) {
        unavailable = true
        console.warn('[map/locations]', {
          code: error instanceof GeocodeError ? error.code : 'LOOKUP_FAILURE',
          listingId: row.id,
          region: process.env.VERCEL_REGION ?? 'local'
        })
      }
    }
    if (location?.latitude != null && location.longitude != null) {
      locations.push({ id: row.id, address, latitude: location.latitude, longitude: location.longitude })
    }
  }
  return { locations, missing: ids.filter(id => !locations.some(l => l.id === id)), configured: Boolean(key), unavailable }
})
