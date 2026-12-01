export type KeywordCheckerResult = {
  status?: string | null
  organic_found?: boolean | null
  sponsored_found?: boolean | null
}

export function isConfirmedKeywordScan(status: string | null | undefined): boolean {
  return status === 'success' || status === 'not_found'
}

export function isDue(lastCheckedAt: string | null | undefined, nowMs: number, intervalMs: number): boolean {
  if (!lastCheckedAt) return true
  const checkedMs = new Date(lastCheckedAt).getTime()
  return !Number.isFinite(checkedMs) || checkedMs < nowMs - intervalMs
}

export function keywordSnapshotOutcome(result: KeywordCheckerResult | null) {
  const success = isConfirmedKeywordScan(result?.status)
  const organicFound = success && result?.organic_found === true
  const sponsoredFound = success && result?.sponsored_found === true
  return {
    success,
    organicFound,
    sponsoredFound,
    found: organicFound || sponsoredFound,
    scrapeStatus: success
      ? result?.status ?? 'success'
      : result?.status === 'failed' || result?.status === 'blocked'
        ? 'failed'
        : 'checker_unavailable',
  }
}

export function pincodeOutcome(result: {
  status?: string | null
  available?: boolean | null
} | null) {
  const success = result?.status === 'success' || result?.status === 'unavailable'
  const blocked = result?.status === 'blocked'
  return {
    success,
    checkStatus: success ? 'success' : blocked ? 'blocked' : 'failed',
    availabilityStatus: success
      ? result?.available === true
        ? 'available'
        : result?.available === false
          ? 'unavailable'
          : 'unknown'
      : null,
    errorCode: success ? null : blocked ? 'checker_blocked' : 'checker_failed',
  }
}
