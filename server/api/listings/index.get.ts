import { parseSearch } from '../../../shared/farmland'
import { searchCatalog } from '../../utils/catalog'

export default defineEventHandler((event) => {
  let query
  try {
    query = parseSearch(getQuery(event))
  } catch (error) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid search', data: { message: (error as Error).message } })
  }
  return searchCatalog(query)
})
