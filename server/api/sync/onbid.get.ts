import { runSync } from '../../utils/run-sync'
import { syncOnbid } from '../../utils/sync-onbid'

export default defineEventHandler(event => runSync(event, 'onbid', syncOnbid))
