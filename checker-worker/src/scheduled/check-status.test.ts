import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isConfirmedKeywordScan,
  isDue,
  keywordSnapshotOutcome,
  pincodeOutcome,
} from './check-status'

test('not_found is a completed keyword scan, not a checker failure', () => {
  assert.equal(isConfirmedKeywordScan('not_found'), true)
  assert.deepEqual(keywordSnapshotOutcome({ status: 'not_found', organic_found: false, sponsored_found: false }), {
    success: true,
    organicFound: false,
    sponsoredFound: false,
    found: false,
    scrapeStatus: 'not_found',
  })
})

test('failed keyword scans remain unknown and never become a rank result', () => {
  assert.deepEqual(keywordSnapshotOutcome({ status: 'blocked', organic_found: true, sponsored_found: true }), {
    success: false,
    organicFound: false,
    sponsoredFound: false,
    found: false,
    scrapeStatus: 'failed',
  })
})

test('due selection treats missing or invalid timestamps as due', () => {
  const now = Date.parse('2026-12-01T12:00:00Z')
  assert.equal(isDue(null, now, 86_400_000), true)
  assert.equal(isDue('invalid', now, 86_400_000), true)
  assert.equal(isDue('2026-11-30T11:59:59Z', now, 86_400_000), true)
  assert.equal(isDue('2026-11-30T12:00:01Z', now, 86_400_000), false)
})

test('pincode failures never become unavailable inventory evidence', () => {
  assert.deepEqual(pincodeOutcome({ status: 'blocked', available: false }), {
    success: false,
    checkStatus: 'blocked',
    availabilityStatus: null,
    errorCode: 'checker_blocked',
  })
  assert.deepEqual(pincodeOutcome({ status: 'success', available: false }), {
    success: true,
    checkStatus: 'success',
    availabilityStatus: 'unavailable',
    errorCode: null,
  })
})
