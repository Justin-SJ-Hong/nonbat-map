import { listingDetail } from '../../utils/catalog'

export default defineEventHandler(event => listingDetail(getRouterParam(event, 'id') || ''))
