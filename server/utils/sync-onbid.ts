import { fetchOnbidPage, normalizeOnbid, OnbidError } from './onbid'
import type { OnbidQueue } from './onbid-queue'

export const onbidBatchLimits = { maxPages: 20, maxDurationMs: 45000, requestReserveMs: 15000 } as const

export async function syncOnbid(queue: OnbidQueue, key: string, options: {
  maxPages?: number
  maxDurationMs?: number
  now?: () => number
} = {}) {
  const clock = options.now ?? Date.now
  const started = clock()
  const maxPages = Math.min(onbidBatchLimits.maxPages, Math.max(0, options.maxPages ?? onbidBatchLimits.maxPages))
  const duration = Math.min(onbidBatchLimits.maxDurationMs, options.maxDurationMs ?? onbidBatchLimits.maxDurationMs)
  const iso = () => new Date(clock()).toISOString()
  await queue.prepare(iso())
  let records = 0
  let pages = 0
  let failed = 0
  for (let attempt = 0; attempt < maxPages && clock() - started + onbidBatchLimits.requestReserveMs < duration; attempt++) {
    const job = await queue.claim(iso())
    if (!job) break
    try {
      let params = job.params
      if (job.kind === 'discovery' && !params.opbdDtStart) {
        const date = (days: number) => new Date(clock() + (days * 24 + 9) * 3600000).toISOString().slice(0, 10).replaceAll('-', '')
        params = {
          cltrTypeCd: '0001', prptDivCd: job.params.prptDivCd!, dspsMthodCd: '0001',
          opbdDtStart: date(job.params.prptDivCd === '0010' && await queue.legacy() ? -30 : 0), opbdDtEnd: date(14)
        }
      }
      if (job.kind === 'notice') params = { pbancMngNo: job.noticeId! }
      const page = await fetchOnbidPage(job.kind === 'discovery'
        ? 'OnbidPbancListSrvc2/getPbancList2'
        : 'OnbidPbancCltrDtlSrvc2/getPbancCltrInf2', params, key, job.nextPage)
      if (job.total !== null && page.total !== job.total) throw new OnbidError('SNAPSHOT_CHANGED')
      const now = iso()
      const notices = job.kind === 'discovery' ? [...new Set(page.items.map(item => String(item.pbancMngNo || '')))] : []
      if (notices.some(id => !/^\d{6}-\d+-\d+$/.test(id))) throw new OnbidError('INVALID_NOTICE_ID')
      const rows = job.kind === 'notice'
        ? page.items.map(item => normalizeOnbid({ ...item, pbancMngNo: job.noticeId! }, now))
            .filter(row => row !== null)
        : []
      if (await queue.commit(job, page, params, rows, notices, iso())) {
        records += rows.length
        pages++
      }
    } catch (error) {
      const code = error instanceof OnbidError ? error.code : 'PROCESSING_ERROR'
      await queue.fail(job, code, iso())
      console.warn('[sync/onbid]', { jobId: job.id, page: job.nextPage, code })
      failed++
    }
  }
  return { records, pages, failed, pending: await queue.pending(iso()) }
}
