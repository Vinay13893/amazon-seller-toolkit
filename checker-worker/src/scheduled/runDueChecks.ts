import dotenv from 'dotenv'
import { runKeywordRankCheck } from '../checkers/keywordRank'
import { runPincodeAvailabilityCheck } from '../checkers/pincodeAvailability'
import { createSupabaseAdminClient } from '../brand-analytics/supabase'
import { runNextScrapingJob } from '../scraping/queue'
import { isDue, keywordSnapshotOutcome, pincodeOutcome } from './check-status'

dotenv.config()

const KEYWORD_LIMIT = 2
const PINCODE_LIMIT = 2
const MANUAL_JOB_LIMIT = 1
const MANUAL_CHECK_LIMIT = 10
const KEYWORD_INTERVAL_MS = 24 * 60 * 60 * 1000
const PINCODE_STALE_CLAIM_MS = 10 * 60 * 1000

type KeywordRow = {
  id: string
  workspace_id: string
  keyword: string
  marketplace: string
  own_asin: string | null
  tracked_asin_id: string | null
}

type PincodeProductRow = {
  id: string
  workspace_id: string
  asin: string
  marketplace_id: string
  tracked_asin_id: string | null
}

function workerMarketplace(value: string): string {
  const normalized = value.trim().toLowerCase()
  if (normalized === 'in' || normalized === 'amazon.in' || normalized === 'a21tjruun4kgv') return 'amazon.in'
  if (normalized === 'us' || normalized === 'amazon.com' || normalized === 'atvpdikx0der') return 'amazon.com'
  if (normalized === 'uk' || normalized === 'gb' || normalized === 'amazon.co.uk') return 'amazon.co.uk'
  if (normalized === 'de' || normalized === 'amazon.de') return 'amazon.de'
  return normalized
}

async function runDueKeywords() {
  const admin = createSupabaseAdminClient()
  const { data: keywords, error: keywordError } = await admin
    .from('tracked_keywords')
    .select('id,workspace_id,keyword,marketplace,own_asin,tracked_asin_id')
    .limit(1001)
  if (keywordError || !keywords || keywords.length > 1000) throw new Error('keyword_scope_unavailable')

  const { data: snapshots, error: snapshotError } = await admin
    .from('keyword_rank_snapshots')
    .select('tracked_keyword_id,checked_at')
    .gte('checked_at', new Date(Date.now() - 7 * 86_400_000).toISOString())
    .order('checked_at', { ascending: false })
    .limit(1001)
  if (snapshotError || !snapshots || snapshots.length > 1000) throw new Error('snapshot_scope_unavailable')

  const latest = new Map<string, string>()
  for (const row of snapshots) {
    if (row.tracked_keyword_id && !latest.has(row.tracked_keyword_id)) {
      latest.set(row.tracked_keyword_id, row.checked_at)
    }
  }

  const due = (keywords as KeywordRow[])
    .filter(row => (row.own_asin || row.tracked_asin_id) && isDue(latest.get(row.id), Date.now(), KEYWORD_INTERVAL_MS))
    .sort((a, b) => (latest.get(a.id) ?? '').localeCompare(latest.get(b.id) ?? ''))
    .slice(0, KEYWORD_LIMIT)

  let checked = 0
  let failed = 0
  for (const keyword of due) {
    let asin = keyword.own_asin
    let trackedAsinId = keyword.tracked_asin_id
    let marketplace = keyword.marketplace

    if (!asin && trackedAsinId) {
      const { data: tracked, error } = await admin
        .from('tracked_asins')
        .select('asin,marketplace,status')
        .eq('id', trackedAsinId)
        .eq('workspace_id', keyword.workspace_id)
        .maybeSingle()
      if (error) throw new Error('keyword_target_read_failed')
      if (!tracked || tracked.status === 'archived') continue
      asin = tracked.asin
      marketplace = tracked.marketplace ?? marketplace
    }
    if (!asin) continue

    const checkedAt = new Date().toISOString()
    let result: Awaited<ReturnType<typeof runKeywordRankCheck>> | null = null
    try {
      result = await runKeywordRankCheck({
        workspace_id: keyword.workspace_id,
        tracked_keyword_id: keyword.id,
        asin,
        keyword: keyword.keyword,
        marketplace: workerMarketplace(marketplace),
      })
    } catch {
      // Unknown checker state is stored as unavailable, never as a rank result.
    }

    const outcome = keywordSnapshotOutcome(result)
    const organicPage = outcome.success ? result?.organic_page ?? null : null
    const sponsoredPage = outcome.success ? result?.sponsored_page ?? null : null
    const { error: insertError } = await admin.from('keyword_rank_snapshots').insert({
      workspace_id: keyword.workspace_id,
      tracked_keyword_id: keyword.id,
      tracked_asin_id: trackedAsinId,
      keyword: keyword.keyword,
      organic_rank: outcome.success ? result?.organic_rank ?? null : null,
      organic_page: organicPage,
      organic_slot: outcome.success ? result?.organic_slot ?? null : null,
      organic_found: outcome.organicFound,
      sponsored_rank: outcome.success ? result?.sponsored_rank ?? null : null,
      sponsored_page: sponsoredPage,
      sponsored_slot: outcome.success ? result?.sponsored_slot ?? null : null,
      sponsored_found: outcome.sponsoredFound,
      page: outcome.success ? organicPage ?? sponsoredPage : null,
      position_on_page: outcome.success ? result?.organic_slot ?? result?.sponsored_slot ?? null : null,
      found: outcome.found,
      scrape_status: outcome.scrapeStatus,
      error_message: outcome.success ? null : result ? 'Keyword rank check failed' : 'Keyword rank checker unavailable',
      page_status: outcome.organicFound
        ? organicPage === 1 ? 'page_1' : organicPage === 2 ? 'page_2' : organicPage === 3 ? 'page_3' : 'not_ranking'
        : outcome.success ? 'not_ranking' : null,
      checked_at: checkedAt,
    })
    if (insertError || !outcome.success) failed += 1
    else checked += 1
  }

  return { selected: due.length, checked, failed }
}

async function runDuePincodes() {
  const admin = createSupabaseAdminClient()
  const { data: products, error: productsError } = await admin
    .from('pincode_monitored_products')
    .select('id,workspace_id,asin,marketplace_id,tracked_asin_id')
    .eq('status', 'active')
    .limit(1001)
  if (productsError || !products || products.length > 1000) throw new Error('pincode_product_scope_unavailable')

  const pincodeProducts = products as PincodeProductRow[]
  const workspaces = [...new Set(pincodeProducts.map(product => product.workspace_id))]
  if (workspaces.length === 0) return { claimed: 0, checked: 0, failed: 0 }

  const staleBefore = new Date(Date.now() - PINCODE_STALE_CLAIM_MS).toISOString()
  const { data: stale, error: staleError } = await admin
    .from('pincode_tracking_targets')
    .select('claim_token')
    .in('workspace_id', workspaces)
    .eq('status', 'checking')
    .lt('claimed_at', staleBefore)
    .limit(25)
  if (staleError) throw new Error('pincode_stale_claim_read_failed')
  for (const row of stale ?? []) {
    if (!row.claim_token) continue
    const { error } = await admin.rpc('finalize_pincode_check', {
      p_claim_token: row.claim_token,
      p_check_status: 'failed',
      p_availability_status: null,
      p_delivery_message: null,
      p_error_code: 'check_interrupted',
      p_error_message: null,
    })
    if (error) throw new Error('pincode_stale_claim_finalize_failed')
  }

  const { data: claimed, error: claimError } = await admin.rpc('claim_due_pincode_targets', {
    p_limit: PINCODE_LIMIT,
    p_invocation_id: `render-browser-cron-${crypto.randomUUID()}`,
    p_excluded_workspace_ids: [],
    p_allowed_workspace_ids: workspaces,
  })
  if (claimError) throw new Error('pincode_claim_failed')

  let checked = 0
  let failed = 0
  for (const target of claimed ?? []) {
    const product = pincodeProducts.find(row => row.id === target.monitored_product_id && row.workspace_id === target.workspace_id)
    let result: Awaited<ReturnType<typeof runPincodeAvailabilityCheck>> | null = null
    try {
      if (!product) throw new Error('product_missing')
      result = await runPincodeAvailabilityCheck({
        workspace_id: target.workspace_id,
        tracked_asin_id: product.tracked_asin_id ?? product.id,
        asin: product.asin,
        marketplace: workerMarketplace(product.marketplace_id),
        pincode: target.pincode,
      })
    } catch {
      // A failed check is stored as unknown, never as unavailable.
    }

    const outcome = pincodeOutcome(result)
    const { error: finalizeError } = await admin.rpc('finalize_pincode_check', {
      p_claim_token: target.claim_token,
      p_check_status: outcome.checkStatus,
      p_availability_status: outcome.availabilityStatus,
      p_delivery_message: outcome.success ? result?.delivery_promise?.slice(0, 200) ?? null : null,
      p_error_code: outcome.errorCode,
      p_error_message: null,
    })
    if (finalizeError || !outcome.success) failed += 1
    else checked += 1
  }

  return { claimed: (claimed ?? []).length, checked, failed }
}

async function runManualQueue() {
  const admin = createSupabaseAdminClient()
  let processed = 0
  let failed = 0
  let skippedOversized = 0
  for (let index = 0; index < MANUAL_JOB_LIMIT; index += 1) {
    const { data: job, error } = await admin
      .from('scraping_jobs')
      .select('id,job_type,payload')
      .eq('status', 'queued')
      .in('job_type', ['PINCODE_AVAILABILITY_CHECK', 'BUY_BOX_CHECK'])
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()
    if (error) throw new Error('manual_queue_read_failed')
    if (!job) break

    const payload = job.payload && typeof job.payload === 'object'
      ? job.payload as { asins?: unknown; pincodes?: unknown }
      : {}
    const asinCount = Array.isArray(payload.asins) ? payload.asins.length : 0
    const pincodeCount = job.job_type === 'PINCODE_AVAILABILITY_CHECK'
      ? Array.isArray(payload.pincodes) ? payload.pincodes.length : 0
      : 1
    const checks = asinCount * pincodeCount
    if (checks < 1 || checks > MANUAL_CHECK_LIMIT) {
      skippedOversized += 1
      break
    }

    const result = await runNextScrapingJob({ jobId: job.id })
    if (result.status === 'idle') break
    processed += 1
    if (!result.success) failed += 1
  }
  return { processed, failed, skipped_oversized: skippedOversized }
}

async function main() {
  const summary: Record<string, unknown> = { runner: 'scheduled-browser-checks' }
  let sectionsFailed = 0

  for (const [name, run] of [
    ['keywords', runDueKeywords],
    ['pincodes', runDuePincodes],
    ['manual_queue', runManualQueue],
  ] as const) {
    try {
      summary[name] = await run()
    } catch {
      sectionsFailed += 1
      summary[name] = { status: 'failed' }
    }
  }

  summary.sections_failed = sectionsFailed
  console.log(JSON.stringify(summary))
  if (sectionsFailed > 0) process.exitCode = 1
}

void main()
