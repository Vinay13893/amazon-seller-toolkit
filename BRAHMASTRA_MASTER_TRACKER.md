# BRAHMASTRA MASTER TRACKER

**Project:** Amazon Seller Intelligence Tool / Brahmastra  
**Owner:** Vinay Aggarwal  
**Purpose:** Permanent source of truth for decisions, pending work, blockers, deployment state, data trust, and product requirements.

---

## 1 December 2026 — Low-volume checker-worker redesign

- PR #93 replaces the requirement for continuously paid browser-check compute
  with a bounded CLI runner that can execute as a short-lived Render Cron Job.
  Each invocation processes at most two due keyword checks, two due pincode
  targets, and one queued manual scraping job capped at ten checks, then exits.
  Checker failures remain unknown and can never become false rank or
  availability evidence. The worker test suite passes (7/7) and its TypeScript
  production build passes.
- Production volume supports scheduled execution: 18 tracked keywords, two
  active/due pincode targets, and two small queued manual pincode jobs at the
  audit point. The separate product-snapshot queue had 1,289 open jobs, so the
  existing Render ASIN cron is deliberately not being repurposed or removed in
  this change; Vercel and Render capacity for that queue remains a separate
  consolidation decision.
- Safe rollout order: deploy PR #93; create a `checker-worker` Render cron on
  `45 */2 * * *` UTC using 1 CPU / 2 GB; verify a natural run and saved database
  results; remove the overlapping Vercel keyword/pincode schedule entries; then
  move the HTTP checker service from paid always-on compute to free/on-demand
  compute for rare manual calls. Until those dashboard steps are verified, the
  existing paid service remains active. No Ads writes or Brand Analytics sync
  are enabled by this redesign.

## 28 November 2026 — First shadow run

- Authenticated production stock refresh ran from 16:40 to 18:01 UTC after
  PRs #89 and #90 were deployed. It completed without errors or warnings:
  622 listing updates, 1,464 FBA inventory updates (versus the previous
  50-row cap), and 133,224 daily-sales row updates over the 90-day lookback.
  The dashboard
  now shows FBA stock context for 473 of 696 products (previously 53) and
  204 with no stock context (previously 610). A read-only ASIN/SKU join across
  the recent Ads window finds
  fresh FBA observations for 144 of 145 advertised pairs: 136 with positive
  stock, eight with zero, one unmatched. All 145 advertised pairs have a
  matching daily-sales record; 144 have a record dated within two days.
  This is observation coverage, not
  proof of warehouse-level inventory or a safe bid-increase signal. Only one
  advertised ASIN has a fresh single-channel MFN quantity from the Listings
  response. Cost is still missing for 45 advertised pairs, Buy Box evidence
  is partial, and Ads writes remain disabled.
- PR #89 (`28e80e8`) repaired top-level FBA pagination and was deployed as
  `dpl_A7YfTmkKamnkfcjuP8drPMuZC6GY`. PR #90 (`04c8dfe`) added the
  seller-fulfilled availability read and migration 073; it was deployed as
  `dpl_96JKshHZk9xDU6cR5qZvZ7c3GnPd`. Production health returned 200.
  The founder is supplying the latest cost sheet. No guessed prices, stock
  quantities, or Ads writes were introduced.
- Decision-input gap audit for the selected Ads profile: 145 recent advertised
  ASIN/SKU pairs, 100 with a positive current cost and 45 without. An older
  September stock sheet offers costs for 18 missing pairs but disagrees by
  over 10% on 21 of 140 overlapping existing prices, so it was not imported.
  The founder is supplying the latest cost sheet. Of 129 advertised ASINs,
  116 have a recent SKU-level Business Report row; before the refresh only
  16 mapped to FBA inventory and none were fresh within 48 hours. The live
  refresh result is recorded above. Only 23 have a confirmed
  Buy Box observation within 48 hours. Missing coverage stays unknown.
  Brand Analytics has zero rows but is not used by the current shadow runner;
  per the founder's conditional decision, no Brand Analytics sync was run.
- Inventory refresh root cause: the Amazon FBA inventory response exposes
  `pagination` beside `payload`, while `getFbaInventoryPage` looked inside
  `payload`. Recent syncs consequently refreshed exactly 50 inventory rows.
  The parser now reads the documented top-level token. The live inventory
  phase completed at 1,464 updates, and the per-product freshness join above
  confirms the resulting coverage.
- Before pagination repair, the FBA feed mapped only 16 of 129 advertised
  ASINs (about 7% of recent ad spend). The existing
  Listings Items refresh now requests the read-only fulfillment-availability
  dataset and stores only one confirmed `DEFAULT` (seller-fulfilled) quantity
  per SKU. Missing, FBA-only, negative, or ambiguous quantities remain null.
  Migration 073 adds nullable observation columns. No stock quantity is used
  for Ads decisions until the broader decision gates are verified.
- PR #87 (`6080aa7`) was merged and deployed to production as
  `dpl_2hcbjmwo62qYv38x7UF3RA69qwqj`; `/api/health` returned 200.
  Migration 072 is live. The production query plan now uses the new
  profile/date indexes: a late advertised-product page completed in 0.87
  seconds and a late targeting page in 2.43 seconds. The next scheduled
  shadow evaluation is 29 November at 05:30 UTC. No successful run or
  proposals are claimed until its database record is verified. Focused agent
  tests (14), TypeScript, targeted lint, and a low-memory local production
  build passed. A concurrent full-suite attempt exceeded local memory; no
  assertion failure was established. Vercel built the committed config.
- At 05:30 UTC the first shadow cron created one failed run
  (`agent_input_read_failed:internal_ads_advertised_product_daily_rows`),
  evaluated zero targets, and created zero proposals. Supabase logs show
  PostgREST `57014` statement timeout on the product-report read. The ID-only
  order scanned 9,638 irrelevant rows before returning the first 1,000;
  `EXPLAIN ANALYZE` took 8.3 seconds on that first page. The repair orders
  product pages by report date and ID, with profile-scoped indexes for product
  and targeting rows. Re-run the shadow evaluation after deployment and verify
  the database run record before starting the 14-day observation window.

## 27 November 2026 — Shadow rollout and review workflow

- PR #85 (`c1fc53e`) was merged and deployed as
  `dpl_3YfSNzVcAGbQerNnrhbjvjJ18sSn`; production health returned 200.
  Its first natural 12:30 UTC keyword cycle saved two completed `not_found`
  scans (not checker failures). The 14:00 UTC pincode cycle saved a second
  confirmed available result; both configured targets are active, current,
  and have no consecutive failures. Keyword/pincode scheduling and the
  `not_found` classification are verified for these cycles. Continue daily
  monitoring; a completed `not_found` scan means rank absent in the scanned
  pages, not an available rank position.
- PR #84 (`90cc2b4`) was merged and deployed to production at
  `dpl_FkhVifnZVCKj133jvBXpF9r2WR8S`. The app health endpoint passed.
  The inbox now exposes rank and pincode evidence on proposals; its first
  populated production view still depends on the scheduled shadow run.
- At 12:14 UTC, the last seven days contained 28 clean targeting and 28 clean
  advertised-product refresh runs, zero other runs, with both sources covering
  through 26 November. The first scheduled agent evaluation is 28 November at
  05:30 UTC; no agent output is claimed before that run.
- The 12:00 UTC pincode cron recorded one confirmed available result at
  12:01 UTC, with no failed claim. The claim RPC deliberately selects at most
  one target per workspace per cycle; the other configured target was checked
  at 14:01 UTC, completing this cycle's configured coverage.
- The keyword consumer had a bounded-slot defect: it selected the two oldest
  due rows before resolving product ownership, so an untargetable row could
  consume a slot indefinitely. It now scans at most 20 due candidates and
  invokes the checker for at most two valid targets. One of the five oldest
  due keywords had no target in the read-only audit. The next natural cycle
  verified two completed scans after deployment.
- Further decision-input audit: SKU-level Business Reports reached 25 November
  (9,828 historical rows); 100 of 162 recent advertised ASIN/SKU pairs have
  a positive active cost price. Inventory summaries last synced 23 November
  and have zero rows fresh within 48 hours. Therefore margin/break-even ACOS
  and stock risk are not trusted as universal shadow inputs yet. Recent
  confirmed Buy Box observations exist, but per-product mapping/freshness must
  still be checked before use. Unknown remains unknown; no bid increase path.
- Shadow observation starts only after the first successful scheduled agent run.
  For 14 consecutive days, record run status, accepted Ads data-through date,
  number of evaluated targets/proposals, reviewer approve/reject feedback,
  rank and pincode evidence coverage, and any stale/unknown signals. Investigate
  every failed/skipped run and any recommendation contradicted by stock, Buy Box,
  margin or later sales evidence. Do not graduate to executable approval mode
  until this evidence has been reviewed and the missing decision inputs have
  trustworthy product-level joins. Amazon Ads bid/budget writes remain disabled.
- The review inbox now displays the stored organic/sponsored rank, rank trend,
  pincode coverage, and product mapping on each proposed action. Unknown data is
  shown explicitly. This is evidence presentation only; the recommendation
  rules and Amazon Ads write gate are unchanged. The first natural shadow run
  remains pending.
- PR #79 was merged as `584b4f1` and deployed to production. The new shadow
  cron endpoint returns 401 without its secret; the app health check passes.
  No Ads write path was enabled. The scheduled run, proposals, and two-week
  review window still require live observation.
- PR #80 added bounded Vercel cron consumers for due keyword rank
  checks and pincode targets. Pincode claims are finalized with unknown/failed
  status on checker errors, and interrupted claims are recovered. Keyword
  snapshots distinguish checker failure from a confirmed missing rank.
- A separate `ads_agent_shadow_reviews` table and internal inbox record human
  approve/reject feedback. These decisions never change `ads_agent_actions`
  execution status and cannot trigger Amazon Ads writes. Projected sales impact
  and statistical confidence remain unavailable until validated models exist.
- Migration 071 preceded the inbox release. Keyword and pincode natural cycles
  have now been observed; the first shadow run remains pending.
- PR #80 was merged as `242b12e` and deployed on 27 November. Migration 071
  was applied and its RLS/grants checked. The new endpoints reject anonymous
  requests. At the time of release, natural cron cycles had not yet been
  verified. PR #81 (`a6468cd`) was merged and deployed with a read-only
  explorer for campaign → target →
  ad-group search-term drilldowns from the selected profile, using complete
  14-day report windows with the most recent three days excluded. It fails
  visibly if report rows exceed its completeness limit or required metrics are
  missing. Live automation, dayparting and public beta are still gated work.
- The first natural keyword cron at 10:30 UTC returned worker status
  `not_found` (HTTP 200), but the route incorrectly stored it as
  `checker_unavailable`. This is a classification defect, not evidence that the
  checker was down. PR #82 (`fa31801`) was merged and deployed; it treats
  `not_found` as a completed scan while retaining failed/blocked scans as
  unknown. The 12:30 UTC cycle later verified this classification.

---

## 1. Standing Project Rules

1. Brahmastra is a **daily decision engine**, not another dashboard.
2. Dashboard answers **“What happened?”**; Brahmastra answers **“What should I do today?”**
3. Internal truth first; external intelligence second.
4. No Rainforest, Keepa, or additional paid data subscriptions for the MVP.
5. Do not add a new job if an existing automated pipeline already provides the signal.
6. If Brahmastra cannot explain how it knows something, it does not get to say it.
7. If a recommendation cannot be proved trustworthy, suppress it.
8. One AI writes; another AI reviews.
9. Claude Code is the main developer; Codex is the reviewer; GitHub is the checkpoint system.
10. Do not use `git add .`.
11. No Amazon Ads write/update endpoints.
12. Never expose or modify credentials, OAuth tokens, profile selection, payments, replenishment calculations, or production settings without explicit approval.
13. Before starting any new task, check this tracker for unfinished blockers.
14. Every new requirement, correction, decision, blocker, PR, deployment, and next step must be added to this tracker.

---

## 2. Repository and Production

- **Active repository branch:** `master`
- **Do not use:** old/abandoned `main` branch
- **Production URL:** `https://esolz-app.vercel.app`
- **Supabase workspace:** `55a321c9-7729-4662-a494-9f1f1aa86846`
- **Amazon Ads profile:** `1119208106810251 — EMOUNT RETAIL — IN`
- **SP-API marketplace:** `A21TJRUUN4KGV`

### Operational risk

GitHub currently treats `main` as the default in parts of the UI, but the active production application is on `master`. This remains a repository-safety item to resolve later.

---

## 3. Current Production State

### Live and verified

- Amazon Ads OAuth fixed and verified.
- Correct Ads profile selected.
- Ads sync working without recent 401/429 failures.
- Sync Health V1 live.
- Render/Vercel orchestrator cleanup complete.
- Vercel Cron exists for ASIN product snapshots.
- PR #13 live:
  - Added Sync Health checks for Buy Box, Keyword Rank, and Pincode.
- PR #14 live:
  - Buy Box Sync Health now uses `asin_snapshots`.
  - Separates pipeline freshness from confirmed Buy Box coverage.
  - Prevents false “Healthy” status based on one fresh row.
- Production commit before PR #15 promotion: `f9949bb`.
- PR #16 live: added this tracker file to repo root (docs only, no runtime impact).
- PR #15 promoted to production `2026-07-11T06:28:00Z`.

### Live, verification in progress

#### PR #15 — Cron base URL loud-failure fix

- **Merge commit:** `1e829b6`
- **Production deployment:** `dpl_AuPQX5fNL9uuZCmCBWwW66FR2m7b` (promoted from `dpl_9HvE25HKZr4fSRnZ44py6VRGxUgL`)
- **Build state:** READY, `target: production`, aliased to `esolz-app.vercel.app` — confirmed via Vercel `get_project`.
- **Environment variable:** `APP_BASE_URL=https://esolz-app.vercel.app` confirmed set in Vercel Production before promotion.
- **Verification status:** Promotion confirmed live. The cron run at 06:00 UTC (before promotion finished) was still on old code. The first real post-fix run is 08:00 UTC — a one-time scheduled check (`verify-cron-fix-8am-run`) runs at 08:10 UTC to confirm it reaches `/enqueue` and `/process-next`, and to check `asin_snapshots`/`background_jobs` counts.

### What PR #15 fixes

The Vercel Cron fired every two hours but its internal calls used the protected per-deployment `VERCEL_URL`. Those calls were redirected to Vercel SSO and silently treated as successful. The cron returned HTTP 200 while `/enqueue` and `/process-next` never ran.

PR #15:

- Removes silent fallback to protected `VERCEL_URL`
- Requires explicit `APP_BASE_URL`
- Rejects redirects, HTML/non-JSON responses, and null bodies
- Returns 502/503 with a clear reason instead of fake success

---

## 4. Immediate Blocking Task

### P0 — Promote and verify PR #15

**Status:** Promotion done, verification in progress  
**Why it blocks later work:** Price, BSR, and Buy Box freshness depend on the ASIN snapshot pipeline. The current queue has been stuck because the cron's internal calls did not reach the handlers.

### Required actions

1. ✅ Promote deployment `dpl_9HvE25HKZr4fSRnZ44py6VRGxUgL` — done, now live as `dpl_AuPQX5fNL9uuZCmCBWwW66FR2m7b`.
2. ✅ Verify production points to commit `1e829b6` — confirmed via Vercel `get_project`.
3. ⏳ Wait for the next scheduled cron run (08:00 UTC, 2026-07-11) — scheduled check `verify-cron-fix-8am-run` fires at 08:10 UTC.
4. ⏳ Confirm logs show calls to:
   - `/api/asins/jobs/enqueue`
   - `/api/asins/jobs/process-next`
5. ⏳ Confirm new `asin_snapshots` rows appear.
6. ⏳ Confirm the queued `background_jobs` count starts falling.
7. ⏳ Confirm the cron no longer returns `{ ok: true, enqueue: null, process: null }`.

### Do not do yet

- Do not change batch size.
- Do not increase cron frequency.
- Do not add another cron.
- Do not manually run a heavy production queue.
- Do not redesign the ASIN page until the pipeline's real behavior is observed.

---

## 5. ASIN Snapshot Pipeline Findings

### Existing pipeline

- Vercel Cron: every 2 hours
- Route: `/api/cron/asins/process-product-snapshots`
- Internal calls:
  - `/api/asins/jobs/enqueue`
  - `/api/asins/jobs/process-next`
- Data written to: `asin_snapshots`
- Uses Amazon SP-API Catalog and Pricing
- Does not depend on Render checker-worker

### Current observed problem before PR #15

- 470 jobs queued
- Oldest queued job roughly 47 hours old
- Completion throughput dropped to zero after Render orchestrator was disabled
- Last successful ASIN snapshot was roughly 28–29 hours old
- Cron itself kept returning 200 every two hours

### Throughput risk after routing is fixed

Current theoretical capacity:

- Batch size: 5
- Cadence: once per 2 hours
- Maximum: about 60 jobs/day
- Catalog size: roughly 470–500 ASINs
- Full refresh cycle: roughly 8 days

### Pending follow-up

After PR #15 is live and queue draining is verified:

1. Measure actual throughput for at least one or two cron runs.
2. Decide whether to:
   - increase batch size,
   - increase cadence,
   - prioritize hero/high-value ASINs,
   - or use a combination.
3. Keep Amazon throttling and cost within safe limits.

---

## 6. Trust Readiness

### Ready / strongest

- Replenishment: approximately 70/100 trust readiness, but needs visible data age.
- Brand Analytics: ready as a data browser, not yet as an action engine.

### Near ready

- Sync Health
- Replenishment
- BSR Monitoring
- Listing Down data layer

### Blocked or shadow mode

- Ads Bleed
- Capped Winner
- Margin Anomaly
- Settlement-to-ASIN P&L
- Inventory Risk
- Keyword Drop
- Pricing Opportunity
- Review Monitoring
- Competitor Intelligence

### Buy Box trust rules

- Canonical automated source: `asin_snapshots`
- Manual detail source: `buybox_snapshots`
- Never infer Buy Box loss from `unknown`
- Future Buy Box Loss cards require fresh confirmed `won` or `lost` data
- Pipeline freshness and confirmed-coverage percentage are separate gates

---

## 7. Data Source Strategy

### Use existing internal sources

- Amazon Ads API
- Amazon SP-API
- Business Reports
- Brand Analytics
- Settlement CSV
- Replenishment engine
- ASIN snapshots
- Buy Box snapshots
- Keyword rank snapshots
- Pincode checks
- Render checker-worker
- Vercel Cron
- Sync Health

### Deferred

- Rainforest API
- Keepa API
- New paid data providers
- New subscriptions

### Standing decision

No new paid external API until Brahmastra has paying customers or a proven ROI reason.

---

## 8. ASIN Page — New Product Requirements

### Overall objective

The ASIN page must become simple, consistent, seller-friendly, actionable, and trustworthy.

### Structure

Both **My Products** and **Competitor Products** should use the same overall design:

1. Page header
2. Summary cards
3. Search and filters
4. Add / Sync / Refresh actions
5. Product table
6. Row-level actions
7. Data freshness details

### My Products requirements

- Add a visible action section, similar to Competitor Products.
- Actions should include:
  - Sync from Amazon
  - Add ASIN manually
  - Refresh all
  - View sync status
- Missing or unmapped products should be addable without making the section feel like a different product.

### Competitor Products requirements

- Keep consistent placement and design.
- Actions:
  - Add competitor ASIN
  - Import list
  - Refresh all
  - View monitoring status

### Customer-facing wording

Replace or explain technical terms:

- `Discoverable` → `Listing Live` or a clearly defined state
- `Seller unknown` → `Buy Box seller not confirmed`
- `Pricing rate-limited` → `Price refresh delayed`
- `Latest attempt rate-limited` → `Showing last confirmed result`
- `BSR unavailable from Catalog source` → `BSR not currently available`
- Technical API names should move to an expandable diagnostics drawer.

### Summary cards

Do not display metrics unless their formula and scope are defensible.

Possible cards:

- My Products
- Listings Live
- Buy Box Won
- Price Available
- BSR Available
- Needs Attention

#### Average BSR

Must be audited before keeping. Do not blindly average BSR across unlike categories.

Preferred alternatives:

- Median BSR within selected category
- Improved / declined product count
- Products in Top 100 / Top 1,000 / Top 10,000

#### Average rating

Missing ratings must not display as zero.

### Table columns

- Product
- Status
- Price
- BSR
- Buy Box
- Availability
- Rating
- Deal
- Data freshness
- Actions

### Buy Box display

Show seller name where possible, not only seller ID.

Examples:

- Won by Emount Retail
- Lost to another seller
- Not confirmed

### Availability display

Do not show an unexplained percentage.

Examples:

- Available in 4 of 8 checked pincodes
- Available
- Partially available
- Unavailable
- Not checked

### Freshness

Use one clear field:

- Updated 3 hours ago
- Some signals delayed

Expandable detail:

- Price checked
- BSR checked
- Buy Box checked
- Pincode availability checked

### Refresh controls

Page level:

- Refresh all, but prioritize stale/high-value ASINs rather than blindly refreshing everything.

Row level:

- Refresh
- View details
- Track / Untrack
- More

Show progress and partial outcomes.

### Track ASIN behavior

Fix contradictory flows such as:

- Already tracked
- Followed by “Failed to track ASIN”

Required outcomes:

- Already tracked → link to existing product
- Added successfully → show next refresh step
- Invalid ASIN → explain marketplace/input issue
- Amazon unavailable → seller-friendly retry message plus internal error code

---

## 9. ASIN Page — Data Audit Required Before UI Build

The following must be inspected and defined before implementation:

1. Meaning of `12 of 999`
2. How Average BSR is currently calculated
3. Why missing ratings display as zero
4. Exact meaning of `Discoverable`
5. Exact meaning of availability percentage
6. Why price exists for some products and not others
7. Whether Buy Box seller IDs can map to seller names
8. Why Track ASIN reports “already tracked” and then fails
9. Canonical table/source for every displayed field
10. What `Check now` refreshes
11. Difference between My Products, tracked ASINs, and imported Amazon listings
12. Which values are current, stale, unavailable, or inferred

### Implementation gate

Do not implement the ASIN redesign until:

- PR #15 is live and verified
- the ASIN snapshot queue is draining
- real pipeline throughput is measured
- this metric/data-definition audit is complete

Design discussion may continue while those tasks are being completed.

---

## 10. Keyword and Pincode Pipelines

### Keyword rank

- Stored in `keyword_rank_snapshots`
- Generated by Playwright via checker-worker `/keyword-rank`
- Manual/on-demand only
- No scheduler
- Lower trust tier than official Amazon API data

### Pincode availability

- Stored in `pincode_checks`
- Generated by Playwright via `/pincode-availability`
- Manual/on-demand only
- No scheduler

### Pending build order

After ASIN snapshot reliability is restored:

1. Pincode capped scheduler
2. Keyword rank capped scheduler
3. Observe freshness and blocking behavior after each

Do not add both at once.

---

## 11. Brahmastra Homepage

### Status

Paused until the underlying data is trusted.

### Homepage principles

- Show only real signals
- No placeholder cards
- No fake confidence scores
- No precise money impact unless defensible
- Explain evidence
- Deep-link to existing detail pages
- Include:
  - Today’s Priorities
  - Keep Doing This
  - Safe To Ignore Today
- Queue must eventually support:
  - Done
  - Dismiss
  - Not Relevant

### Biggest product gap

A queue that never shrinks will destroy daily usage. Persistent feedback/action tracking must be implemented before broad external launch.

---

## 12. Completed Major Work

- P0 security and RLS fixes
- Amazon Ads OAuth reauthorization
- Correct Ads profile selection
- Ads sync reliability improvements
- Sync Health MVP and polish
- Render/Vercel orchestrator cleanup
- Vercel Pro upgrade and deployment recovery
- PR #13: added Buy Box/Keyword/Pincode Sync Health
- PR #14: coverage-aware Buy Box Sync Health
- PR #15: cron base URL loud-failure fix — merged and promoted to production (`1e829b6`, `dpl_AuPQX5fNL9uuZCmCBWwW66FR2m7b`); cron-run verification in progress
- PR #16: added this tracker file to repo root
- Product strategy and trust-readiness architecture completed

---

## 13. Exact Next Action

### Next task now

**Wait for the 08:00 UTC (2026-07-11) cron run and confirm it reaches `/enqueue` and `/process-next`.**

PR #15 is already promoted to production:

- Production deployment: `dpl_AuPQX5fNL9uuZCmCBWwW66FR2m7b`
- Production commit: `1e829b6`
- A one-time scheduled check (`verify-cron-fix-8am-run`) fires at 08:10 UTC to pull Vercel runtime logs and Supabase aggregate counts and report back automatically.

### After verification

If queue begins draining:

1. Measure one or two cron cycles.
2. Inspect real processing rate.
3. Decide the smallest safe throughput adjustment.
4. Run the ASIN-page metric/data-definition audit.
5. Finalize ASIN-page UX specification.
6. Implement the ASIN-page redesign.

If queue does not drain:

- inspect the new explicit 502/503 reason;
- fix only the reported root cause;
- do not increase batch size yet.

---

## 14. Tracker Update Protocol

Every future Claude/Codex prompt must end with:

> Update `BRAHMASTRA_MASTER_TRACKER.md` with:
> - task status,
> - files changed,
> - PR and deployment state,
> - what was verified,
> - unresolved blockers,
> - decisions made,
> - next approved step.

Every session must begin by checking:

1. Is anything merged but not deployed?
2. Is anything deployed but not verified?
3. Is any P0/P1 blocker unfinished?
4. Does the new task depend on stale or untrusted data?
5. Has a previous product requirement already covered this work?

---

## 15. Track ASIN Archive/Reinsert Fix

**Status:** ✅ Merged to `master` and **promoted to production**. Founder-approved production verification
complete via read-only evidence; live mutation testing (add/restore/already-active flows) not performed — no
credentials/authenticated session available and no approved test ASIN/fixture was provided (see below).
**Branch:** `fix/track-asin-restore` (separate clean worktree from `origin/master`, not the dirty
`intern/asins-page-work` checkout).
**PR:** [#18](https://github.com/Vinay13893/amazon-seller-toolkit/pull/18) — `Fix Track ASIN restore after archive`. **Merged** into `master` at `2026-07-11T08:01:14Z`.
**Merge commit:** `3fa72fa222a61e16b778905980f6ef7f814f787f` ("Merge pull request #18 from
Vinay13893/fix/track-asin-restore"). Diff against pre-merge master (`b363746`) confirmed exactly 3 files
changed: `esolz-app/src/lib/supabase/asins.ts`, `esolz-app/scripts/test-track-asin.ts`,
`BRAHMASTRA_MASTER_TRACKER.md`.

### Deployment status

- **Vercel build:** `dpl_8TC7jbay4jue1XUX8X1WifRw19GW` for commit `3fa72fa` — `readyState: READY` (build
  succeeded).
- **Production promotion:** ✅ Done via `vercel promote dpl_8TC7jbay4jue1XUX8X1WifRw19GW` (existing local
  Vercel CLI session already authenticated as the founder; no tokens created/exposed). Vercel recorded this as
  a promote action (`action: promote`, `originalDeploymentId: dpl_8TC7jbay4jue1XUX8X1WifRw19GW`) that produced
  production deployment **`dpl_8mGnvVE7au9mLYkwTdzaKn8nLPpA`**, commit `3fa72fa222a61e16b778905980f6ef7f814f787f`,
  `readyState: READY`, `target: production`. Confirmed via `get_project`: production alias
  `esolz-app.vercel.app` now resolves to this deployment (previously `dpl_AuPQX5fNL9uuZCmCBWwW66FR2m7b`, PR #15).
  **Production URL:** https://esolz-app.vercel.app

### Production verification

- **Read-only evidence:** deployed commit (`3fa72fa`) is byte-identical to the commit that passed all 5
  targeted tests and a clean `tsc`/`eslint` pass pre-merge — no drift between tested and deployed code. Vercel
  build completed with no compile errors. `get_runtime_errors` (last 30 min, routes
  `/api/asins/listings`, `/api/asins/jobs/enqueue`, `/api/asins/jobs/process-next`) shows only 2 pre-existing
  error groups (`amazon-pricing` 400, `amazon-catalog` 404 — both intentional classified-failure logging from
  `pricing.ts`/`catalog.ts`, first seen 2026-06-21, attributed to the *previous* deployment
  `dpl_AuPQX5fNL9uuZCmCBWwW66FR2m7b`), and nothing new or Track-ASIN-related.
- **Live mutation testing not performed.** No authenticated session/credentials to the production app were
  available in this session, and touching auth/tokens is out of scope. No "approved safe test ASIN" or test
  workspace was supplied. Per the fallback instruction given for this task, these three flows were **not**
  exercised live and remain unverified end-to-end in production:
  - adding a genuinely new ASIN
  - re-adding a previously archived ASIN (confirming same row id / `asin_snapshots` history preserved, no
    duplicate row)
  - adding an already-active ASIN (confirming no duplicate row)
  An `internal-test-entitlement.ts` designated test account (`test2026@sociomonkey.com`) exists in the
  codebase for exactly this kind of QA, but no credentials for it were available this session.

### Root cause

`tracked_asins` has `UNIQUE (workspace_id, asin, marketplace)`. Removing an ASIN only sets `status='archived'`
— the row persists and still occupies the unique key. `getTrackedAsins()` filters archived rows out of every
re-check, so re-adding a previously removed ASIN hit the constraint on INSERT and returned a bare "Failed to
track ASIN" with no indication it was previously removed.

### Fix

`esolz-app/src/lib/supabase/asins.ts` — new `addOrRestoreTrackedAsin(workspaceId, input, supabaseClient?)`:
looks up the existing row by `(workspace_id, asin, marketplace)` first. Active → `already_active` (no write).
Archived → **reactivates the same row in place** (`status='active'`, refreshed title/brand/category/image),
preserving `id` so `asin_snapshots` history (FK'd to `tracked_asin_id`) stays linked — no duplicate row. Not
found → inserts, `added`. Lost race on insert (`23505`) → re-resolves from current state instead of erroring or
duplicating. ASIN format validated (`/^[A-Z0-9]{10}$/`) before any DB call. `addTrackedAsin` (the existing
export used by `page.tsx`) is now a thin wrapper with the same signature — **no UI file was touched**.

### Tests

`esolz-app/scripts/test-track-asin.ts`, run via `npx tsx scripts/test-track-asin.ts` (no test framework in this
repo; plain script per existing `scripts/*.ts` convention, no `package.json` change). All 5 required scenarios
passed in the clean worktree: new ASIN, already-active ASIN, archived ASIN restored (same row id preserved),
concurrent duplicate attempt (no duplicate row created), invalid ASIN (rejected before any DB call).
`npx tsc --noEmit` and `npx eslint` on both changed files: clean, no errors.

### Follow-ups (not done here — out of scope for this fix)

- **UI toast wiring deferred.** `TrackAsinResult` (outcome: `already_active` / `restored` / `added` /
  `invalid_asin` / `unavailable`, plus a seller-friendly `message`) is exported but not yet surfaced in
  `page.tsx` toasts — that file is off-limits while `intern/asins-page-work` is uncommitted. Once that branch
  lands, wire `addOrRestoreTrackedAsin`'s outcome/message into `handleAddAsin` and `handleTrackFromListing` for
  precise toasts instead of the current generic success/failure messages.
- **Unresolved: `amazon_listing_items` has the identical unique-constraint shape** —
  `UNIQUE INDEX ... WHERE asin IS NOT NULL` on `(workspace_id, asin, marketplace_id)`
  (`esolz-app/supabase/migrations/007_amazon_account_data_foundation.sql:93-95`) — but no archive/soft-delete
  path was found in the code reviewed for that table, so this specific failure mode is `tracked_asins`-specific
  today. Flagged for awareness only; not in scope for this fix and no evidence it's currently reachable.
- **ASIN snapshot cron verification/throughput measurement (§4/§13) remains pending**, independent of this fix.
  This PR did not touch the cron, `/enqueue`, or `/process-next` routes and does not change that work's status.

---

## 16. ASIN Snapshot Cron Verification & Throughput Measurement (post-PR #15)

**Status:** Read-only production verification complete. Pipeline reaches handlers and processes correctly.
**Decision: B — pipeline reaches handlers, but capacity is too low for a 24h freshness SLA**, plus a
**separate, independently-confirmed issue (D-type): a second, uncoordinated worker (the Render cron) is still
actively processing the same queue**, contrary to this tracker's prior belief that it was decommissioned. No
code changed. No manual heavy production run triggered. No batch size/cadence change made.

### 1–2. Did cron reach `/enqueue` and `/process-next`? What did each return?

**Yes.** Vercel production runtime logs, `dpl_AuPQX5fNL9uuZCmCBWwW66FR2m7b` (commit `1e829b6`, the PR #15 code):

- `08:00:11 GET /api/cron/asins/process-product-snapshots` → `200`
- `08:00:11 POST /api/asins/jobs/enqueue` → `200` (body not console-logged by that route; reconciled via DB below)
- `08:00:16 POST /api/asins/jobs/process-next` → `200`, body:
  `{"jobType":"product_page_snapshot","mode":"system","processed":5,"completed":3,"partialCatalogOnly":0,"pricingSkippedCooldown":0,"pricingRateLimited":0,"pricingUnavailable":2,"catalogNotFound":0,"retried":0,"failed":0,"skippedNoConnection":0}`

This is the **only** real post-fix Vercel cron cycle observed so far (schedule `0 */2 * * *`; next due ~10:00 UTC).
Six `401`s were also seen at `06:29` on the same deployment — these are **not** the scheduled cron (Vercel Cron
always sends a valid `Authorization: Bearer <CRON_SECRET>`); they're unauthenticated probe requests to the same
URL, correctly rejected. Not a pipeline problem.

### 3. `background_jobs` counts by status (`job_type='product_page_snapshot'`)

| status | count | split |
|---|---|---|
| completed | 13,468 | 12,784 my_product / 684 competitor_asin |
| queued | 467 | 454 my_product / 13 competitor_asin |
| running | 10 | **10 my_product, 0 competitor** — see §16.D below |
| failed | 71 | 64 my_product / 7 competitor_asin |

### 4. Oldest queued job age

Created `2026-07-08 18:20:57 UTC` → **~62 hours old** as of `2026-07-11 08:19:49 UTC`. 466 of 467 queued jobs
have `run_after <= now()` (immediately eligible) — this is a throughput backlog, not a cooldown-gating problem.

### 5. Queue-count movement across recent runs

Only one real post-fix Vercel cron cycle exists — too early for a multi-run Vercel-only trend. Combined with the
independently-running Render cron (see §16.D), completed-job counts by hour (last 48h): `07-10 12:00→1`,
`16:00→0` (2 jobs left stuck), `20:00→0` (2 jobs left stuck), `07-11 00:00→2`, `04:00→3`, `08:00→15` (13
completed + 2 failed). Net queued count: ~470 (pre-fix baseline) → 467 now — negligible net movement so far,
expected this early given enqueue also adds new due jobs each cycle.

### 6. New `asin_snapshots` rows by hour, last 48h

`07-10 12:00→1` (bsr:1, price:0), `07-11 00:00→2` (bsr:2, price:1), `04:00→3` (bsr:3, price:2), `08:00→13`
(bsr:13, price:11). **19 total new snapshots in 48h** — reflects the multi-day near-total outage before the fix.

### 7. Actual jobs processed per invocation

- **Vercel system cron:** exactly 5 (matches `SYSTEM_BATCH_SIZE`), 3 fully completed + 2 failed (both catalog
  404 and pricing 400) in the one observed run.
- **Render cron** (separate — see §16.D): up to 10 (`--limit=10`), but inconsistent — two recent runs
  (`07-10 16:00`, `20:00`) completed **zero** jobs and left 2 stuck each; the `08:00` run today completed all 10.

### 8. Are catalog and pricing both being written?

**Yes**, for the majority. Of the 13 snapshots written in the `08:00` hour: all 13 have BSR (Catalog), 11 have
price (Pricing) — 2 are catalog-only (pricing returned "unavailable," not a hard failure).

### 9. Pricing 429/cooldown frequency

Low in the observed window: **0 rate-limited completions since the fix.** Last `amazon_pricing_rate_limited`
event was `2026-07-11 04:01 UTC` (3 jobs, pre-fix/Render-attributed). The one fixed Vercel run had 2
`amazon_pricing_unavailable` (HTTP 400, a different — non-throttling — failure class). Sample size is too small
(1 run) to rule out future 429s at higher throughput.

### 10. Effective full-catalog refresh duration

Catalog size confirmed: **482 My Products + 14 tracked competitors = 496 total addressable targets** (matches
the earlier ~470–500 estimate). Vercel-cron-only theoretical capacity: 5/2h × 12 = 60/day → **~8.3 days per full
cycle** — unchanged from the pre-fix estimate; PR #15 restored correctness, not capacity. The Render cron could
nominally add up to another ~60/day (10/4h × 6) when it doesn't crash, but two of its last six runs completed
zero jobs, so this upside cannot be relied on.

### 11. Is the 24-hour freshness SLA realistic?

**No.** Keeping 496 targets under a 24h staleness ceiling requires ≥496/24 ≈ 20.7 jobs/hour sustained.
Vercel-cron-only capacity is 2.5 jobs/hour — **~8x under** what's needed. Even generously crediting the Render
cron's nominal average, combined capacity (~5 jobs/hour) is still **~4x under** the 24h SLA requirement.

### D. Separate confirmed issue: an uncoordinated second worker is still active

Direct evidence (not inferred): all 10 stuck `running` rows have `locked_by = 'render-cron'` — the exact
worker-identity literal in `esolz-app/scripts/process-asin-checker-jobs.ts:368`, the Render-hosted script this
tracker's Completed Major Work section believed was replaced by the Vercel Cron (PR #12,
"Replace checker-worker orchestrator loop with Vercel Cron"). Reconciling job counts for the `08:00` hour: the
logged Vercel process-next call accounts for exactly 5 of the 15 jobs that finished that hour (3 completed + 2
failed); **the other 10 completions match the Render script's own `--limit=10` default** and its
`0 */4 * * *`-equivalent schedule (documented in `CLAUDE.md` as `easyhome-asin-live-checker`, which coincides
with the Vercel cron every 4 hours, including `08:00` today). `locked_at` timestamps on the 10 stuck rows align
almost exactly with that same 4-hourly cadence going back to `2026-07-09 16:01`.

The script has its own stale-lock reclaim (`cleanupStuckJobs()`, 10-minute timeout) that should have already
reset these 10 rows to `failed` (their `attempt_count` already equals `max_attempts`, so reclaim would not
re-queue them, just unstick them) — but they remain `running` after 12–40 hours despite clear evidence the
script ran successfully since. Either the reclaim logic has a latent bug, or **Render's actually-deployed script
differs from what's on `origin/master`** (Render deploys are independent of the Vercel/GitHub pipeline) — not
confirmed here; would need direct access to the Render dashboard/logs to verify.

**Practical implications:** (a) real combined throughput today was better than Vercel-alone capacity suggests,
but unreliable and uncoordinated; (b) the two workers use different retry-delay constants
(`PRICING_COOLDOWN_RETRY_MINUTES=240min` in the Vercel path vs. `RETRY_DELAY_MINUTES=30min` in the Render
script), so a job's retry cadence depends on which worker last touched it; (c) CLAUDE.md's "Render account has
an unpaid invoice... crons at risk until paid" note is evidently not (yet) blocking this cron — it ran
successfully as recently as today.

### D.1 Follow-up investigation (2026-07-11, later same day) — root cause classification

**Inspection only. No jobs reset, no Render/Vercel config touched, no code changed.**

**Render dashboard/API access: not available in this environment** (no Render CLI installed, no `RENDER_*`
credentials present, no Render MCP tool). Everything below is evidence assembled from git history and Supabase —
**Render's exact deployed commit SHA and deployment timestamp could not be directly confirmed** and remain
open questions requiring dashboard access.

**1. Is the "old Render orchestrator" still running? No — conclusively ruled out.** There are two
*different* Render mechanisms in this repo and they must not be conflated:
- `checker-worker/src/automation/productPageOrchestrator.ts` — a boot-time loop inside the separate
  `checker-worker` **web service** that used to ping `/api/asins/jobs/enqueue` and `/process-next` every 3
  minutes. Commit `b5e13dc` ("chore: disable checker-worker productPageOrchestrator boot loop", merged via PR
  #12 / `e3ebbb2`) removed its `startProductPageSnapshotOrchestrator()` call from `checker-worker/src/server.ts`
  — confirmed via direct diff read. **This is genuinely disabled.**
- `esolz-app/scripts/process-asin-checker-jobs.ts` — a **completely separate, standalone Render Cron Job**
  (`easyhome-asin-live-checker` per `CLAUDE.md`, schedule `0 */4 * * *`, `--limit=10 --max-runtime-ms=240000`)
  that writes directly to Supabase via its own SP-API calls — it never touches the Vercel HTTP routes at all.
  **PR #12 never touched this file.** It is not "the old orchestrator being reactivated" — it was simply never
  in scope for that PR and has apparently been running independently the whole time. (`render.yaml` at the repo
  root describes an unrelated, seemingly stale FastAPI/Celery stack under `saas-backend/` — not this Node
  checker-worker/cron setup — so it isn't authoritative for what's actually deployed on Render either.)

**2. Stuck-job evidence (all 10, re-verified, unchanged since the earlier check this session):** all
`target_type='my_product'`, all `workspace_id=55a321c9-7729-4662-a494-9f1f1aa86846`, `locked_by='render-cron'`,
`attempt_count=3` (equals `max_attempts=3` for every row). `created_at` ages 63–92 hours. `locked_at` (last
claim time) ages 812–2493 **minutes** (13.5–41.5 hours) — static, unchanged from the check performed earlier
this session, confirming no reclaim has happened in the interim despite the Render cron completing 10 other
jobs successfully at `08:00` UTC today. `last_error_safe` is populated (`catalog_not_found` /
`amazon_pricing_rate_limited` / `amazon_pricing_unavailable`) on every row, but this is **stale, from an
earlier (2nd) attempt** — the claim update and the terminal update are separate writes in
`process-asin-checker-jobs.ts`, so a row can show a leftover reason from its previous attempt while its *current*
(3rd, final) attempt is the one that never reached its terminal update and left it stuck `running`. (No
secrets/credentials in any of the above — job IDs and workspace ID only, no tokens.)

**3. Queue-claim logic:** **Claims are atomic on both workers** — confirmed by direct code read. Vercel
(`process-next/route.ts`) and Render (`process-asin-checker-jobs.ts:368`) both use the identical pattern:
`UPDATE background_jobs SET status='running', locked_at=now(), locked_by=<worker>, attempt_count=attempt_count+1
WHERE id=<job> AND status='queued'`, then check the affected-row count to detect a lost race. **A genuine
double-claim of the same row is not possible.** There is **no heartbeat** — `locked_at` is set once at claim
time and never renewed during processing, so a live-but-slow job is indistinguishable from an abandoned one
except by elapsed time. The Render script **does** define a stale-lock reclaim (`cleanupStuckJobs()`,
`STUCK_JOB_TIMEOUT_MINUTES=10`) that should reset any `running` row older than 10 minutes — for these 10 rows
(13.5–41.5 hours stuck) that reclaim has evidently not fired across many observed successful Render invocations
since `2026-07-09`. **Vercel and Render can and do claim from the same queue** — confirmed independently (both
completed jobs in the same `08:00` UTC hour today) — but because claims are atomic, this causes coordination
confusion and unlogged/hard-to-observe combined throughput, **not** duplicate processing of the same row.

**4/5. Pipeline movement / logs since the earlier check this session:** unchanged — `queued=467`,
`running=10`, `completed=13468`, `failed=71`; no new `asin_snapshots` rows since the `08:00` hour (next Vercel
cron is `10:00` UTC, next Render cron is `12:00` UTC — neither had fired as of this check, `~09:35` UTC). Vercel
runtime logs for the last 24h show **zero `502`/`503` responses** anywhere (the PR #15 loud-failure path has not
been triggered since promotion) and no cron activity outside the already-documented `08:00` cycle.

### Root cause classification — FINAL (resolved in D.4, after D.2's timestamp cross-check)

~~**Primary: B — Render is (at least partially) updated, but stale `running` jobs have no working reclaim.**~~
This was written without Render dashboard access. **A is ruled out** (checker-worker's `productPageOrchestrator`
boot loop conclusively disabled, direct commit evidence, `b5e13dc`/PR #12). **C is confirmed true** (Vercel and
Render both actively draining the same queue on overlapping schedules — real, ongoing, but not itself harmful
since claims are atomic). **B, refined and now resolved (D.4):** Render's `cleanupStuckJobs()` reclaim
mechanism **does run every cron cycle and correctly identifies the same 10 real stuck rows each time** — but its
per-row `UPDATE` has no error/result check, so it logs `Stuck reset: 10` believing it succeeded while the write
never actually persists. Confirmed by cross-referencing two independent `Stuck reset: 10` log events
(2026-07-11, `04:01` and `08:00` UTC) against exact-timestamp Supabase queries: in both windows, the only rows
actually touched were unrelated fresh (`attempt_count=1`) jobs completing normally — not the 10 stuck rows,
which remain untouched through both events. **D is ruled out.** **E not needed.**

### D.2 Founder-supplied Render dashboard evidence (2026-07-11, later same day) — correction and reconciliation

**Inspection only. No jobs reset, no SQL run, no Render/Vercel config touched, no code changed, no cadence/batch
size changed**, per explicit instruction this round.

**New confirmed facts (founder-supplied, from Render dashboard screenshots — resolves the "cannot verify without
dashboard access" gap in D.1):**
- Render Cron Job: **`easyhome-asin-live-checker`**, service ID `crn-d93v9stckfvc739b1d9g`.
- Repo/branch: `Vinay13893/amazon-seller-toolkit` / `master`. Latest visible build: **`3fa72fa`** — the PR #18
  merge commit — confirming Render **is** tracking `master` and picked up recent commits (this postdates the
  reclaim logic, which has been on `master` well before `3fa72fa`).
- Command matches `CLAUDE.md` exactly: `npx tsx scripts/process-asin-checker-jobs.ts
  --workspace-id=55a321c9-7729-4662-a494-9f1f1aa86846 --limit=10 --max-runtime-ms=240000`, schedule every 4
  hours.
- Render logs show real run outputs, e.g. `processed 10, completed 10` in one run and `processed 3, completed 2,
  partialCatalog 1, pricingRateLimited 1` in another — both consistent with the script's own summary format and
  with what was independently inferred from Supabase in D.1 (Render successfully completing batches). Logs also
  show an explicit `Amazon Pricing 429` occurrence and a **`Stuck reset: 10`** line.

**Reconciliation against Supabase (re-verified this round, read-only):** the same 10 `background_jobs` rows
(`6282a60e…`, `9eab8a78…`, `d74c7817…`, `adff57d2…`, `00fd6134…`, `3bdc12b8…`, `277c7d02…`, `495fd4bf…`,
`2615ca6a…`, `d0d2fc2b…` — internal IDs only) remain `status='running'` with **byte-identical `locked_at`
timestamps** to the earlier check this session — no movement at all. A direct query for
`last_error_safe = 'stale processing reset'` (the exact string `cleanupStuckJobs()` writes when it resets a
row) returns **zero rows in the entire table, ever**. So: Render's logs and the founder's read of them say a
reset of 10 happened; Supabase shows no reset of *these* 10, and no reset with that marker has ever landed.
**This is not yet fully resolved** — two explanations are both plausible and not yet distinguished:
(a) the `Stuck reset: 10` line reported a *different* batch of 10 stuck rows (from an earlier incident, now
gone) and a *new* set of 10 got stuck again afterward through the same underlying crash pattern — the current
10 would then be a fresh recurrence, not evidence the mechanism doesn't work; or (b) `cleanupStuckJobs()`'s
per-row `.update(...)` call (`esolz-app/scripts/process-asin-checker-jobs.ts` — the update inside its reset loop
has no error check) is silently failing while the function still increments and reports its local `reset`
counter regardless, so it *logs* success without the write taking effect. **Not adjudicated here** — would need
the exact timestamp of the `Stuck reset: 10` log line to cross-reference against these rows' `locked_at`/
`updated_at`, which requires further Render log access beyond this round's screenshots.

**Revised classification (superseded by D.4 below — resolved, not just "downgraded"):** see D.4.

### D.4 Timestamp cross-check (2026-07-11, later same day) — discrepancy resolved

**Founder supplied the exact Render log timestamps (IST) for two `Stuck reset: 10` events. Converted to UTC
(IST = UTC+5:30) and cross-checked against Supabase, read-only, no SQL mutations, no rows changed:**

| Render event (IST) | UTC | Render's own JSON summary |
|---|---|---|
| 1 — `09:31:13 AM` reset line, `09:31:19 AM` summary | **≈04:01:13–04:01:19** | `stuckReset:10, processed:3, completed:2, partialCatalog:1, pricingRateLimited:1, failed:0` |
| 2 — `01:30:54 PM` reset line, `01:31:08 PM` summary | **≈08:00:54–08:01:08** | `stuckReset:10, processed:10, completed:10, failed:0` |

**Supabase, `updated_at` in each exact window:**
- Window 1 (04:00:30–04:02:00 UTC): **exactly 3 rows touched**, all `created_at=2026-07-09 20:01:05` (one
  original batch), all `attempt_count=1` (first attempt — never previously stuck), 2 completed clean + 1
  completed with `amazon_pricing_rate_limited` — an exact match to Render's own `processed:3/completed:2/
  pricingRateLimited:1`.
- Window 2 (08:00:30–08:02:00 UTC): **exactly 10 rows touched**, same `created_at=2026-07-09 20:01:05` cohort,
  all `attempt_count=1`, all completed clean, `last_error_safe=null` — an exact match to Render's own
  `processed:10/completed:10`. (These are the same 10 rows already reconciled against the Vercel side in D.1's
  original `08:00` hour analysis.)

**None of the known 10 stuck job IDs appear in either window** — their `updated_at`/`locked_at` remain at their
original claim times (`2026-07-09 16:01` through `2026-07-10 20:01`), unchanged through both reset events and
through now. **Zero rows anywhere carry `last_error_safe='stale processing reset'`, at either timestamp or
ever.**

**Answers:**
1. **Did the same 10 stuck job IDs change at either timestamp? No.**
2. **Were 10 different jobs reset at either timestamp? No** — the rows written in both windows were fresh,
   `attempt_count=1` jobs undergoing ordinary claim→complete processing, not resets of anything.
3. **Any rows marked `stale processing reset` around those times? No — none, ever, anywhere in the table.**
4. **Did status/locked_by/locked_at/attempt_count change for the stuck rows at those times? No.**
5. **Is `stuckReset:10` possibly logged before confirming DB persistence? Yes — this is now the best-supported
   explanation.** `cleanupStuckJobs()`'s per-row `.update(...)` call has no error/result check
   (`esolz-app/scripts/process-asin-checker-jobs.ts`), so its counter increments once per stuck row *found*,
   regardless of whether that row's UPDATE actually persists. Both events report exactly **10** — matching the
   exact, unchanging count of real stuck rows in the table at both points in time, days apart. The function is
   correctly *finding* the same 10 stuck rows every cron cycle and *believes* it fixed them, but the write is
   not landing.
6. **Is Render definitely connected to the same Supabase DB as Vercel? Yes** — Render's self-reported
   `processed`/`completed`/`pricingRateLimited` counts for both events match Supabase row-for-row, down to the
   same `created_at` batch and sub-second completion timestamps. This could not coincidentally match a
   different database.
7. **Were rows reset and then immediately reclaimed again? No evidence of this** — the rows touched in both
   windows were fresh first-attempt jobs, not previously-stuck rows cycling through reset→reclaim.
8. **Did new jobs enter `running`/`locked_by='render-cron'` at those times? Transiently, yes** (implied by the
   atomic claim pattern for the 3 and 10 jobs actually processed) but not persistently — all are `completed`
   with `locked_by=NULL` now, which is expected/correct, not the stuck-job phenomenon.

**Resolution:** hypothesis (b) from D.2 is now well-supported and hypothesis (a) is not — **this is not a fresh
recurrence of a different batch; it is the same 10 rows being rediscovered and "reset" (log-wise) every cron
cycle without the fix ever taking effect in the database**, most likely because the reclaim loop's per-row
update has no verification step. **The discrepancy is resolved: Render's cleanup-log line is not reliable
evidence that the DB was actually fixed.** This is a real, still-open code-level bug in
`cleanupStuckJobs()` (not touched — no code changed this round, per instruction).

### D.3 Combined throughput measurement, last ~22–48h (read-only)

Real activity in the `background_jobs`/`asin_snapshots` tables only starts at `2026-07-10 12:00 UTC` — everything
before that in the 48h window is zero, consistent with the pre-PR#15 near-outage already documented in §16.

| Hour (UTC) | Completed | Failed | New `asin_snapshots` | With price | Note |
|---|---|---|---|---|---|
| 07-10 12:00 | 1 | 0 | 1 | 0 | |
| 07-11 00:00 | 2 | 0 | 2 | 1 | |
| 07-11 04:00 | 3 | 0 | 3 | 2 | |
| 07-11 08:00 | 13 | 2 | 13 | 11 | Vercel (5) + Render (10) both fired — best hour observed |
| 07-11 10:00 | 4 | 1 | 4 | **0** | **Vercel-only hour** (Render's schedule doesn't fire at :10) — `pricingRateLimited=1` this hour, 0/4 got a price |

**Totals, last 48h:** 23 completed + 3 failed = 26 finished. Over the ~22-hour active window
(07-10 12:00 → 07-11 10:00): **≈1.2 jobs/hour ≈ 28/day combined observed rate.**

**Jobs completed per source:** not cleanly distinguishable after the fact — both workers clear `locked_by` to
`NULL` on their terminal update, so completed rows carry no worker identity. Best-effort proxy: Render's
schedule (`0,4,8,12,16,20` UTC) only overlaps 6 of the 24 hours/day; the other 18 (`2,6,10,14,18,22` UTC) are
Vercel-only by construction. The one clean Vercel-only sample this window (`10:00`) produced 5 processed
(matches `SYSTEM_BATCH_SIZE`), matching Vercel's own logged summary format from earlier in §16.

**`pricingRateLimited` counts, last 48h:** 4 total (`12:00` day-1: 1, `00:00`: 1, `04:00`: 1, `10:00`: 1) —
roughly 1 per active hour so far, spread across both Vercel-only and combined hours, confirming Amazon Pricing
429/cooldown is an **account-wide constraint that affects both workers identically**, not a Render-specific or
Vercel-specific problem.

**Estimated full-catalog refresh duration, current combined setup:** 496 addressable targets (482 My Products +
14 tracked competitors, per §16 original) ÷ ≈28/day observed ≈ **~18 days**. This is *worse* than the
Vercel-alone theoretical estimate (~8.3 days at 60/day) computed earlier in §16 — the gap is Amazon Pricing 429
throttling plus Render's own intermittent zero-completion runs (both already documented), not a new problem.

**What Vercel-only settings would be needed before disabling Render:** Vercel's own theoretical solo capacity
(60/day at batch=5, cadence=2h) **already exceeds** the current messy combined-observed rate (~28/day) — a
finding worth sitting with before assuming Render is net-additive today. Before disabling Render:
1. Confirm Vercel alone can sustain its 60/day theoretical rate in practice (not yet measured Vercel-only over a
   full day — today's data has only one clean Vercel-only hour).
2. Confirm the account-wide Pricing 429 gate behaves the same or better under Vercel-only load (no reason to
   expect Amazon's limit changes, but not yet directly observed).
3. Resolve the D.2 stuck-reset discrepancy first — disabling Render while its reclaim behavior is still
   ambiguous would remove the only mechanism (however uncertain) currently touching those rows at all.
No batch size or cadence change was made this round, per instruction.

### Cheapest safe fix

1. **Surgical, immediate SQL reclaim of the 10 known stuck rows: still recommended, still deferred, still not
   run.** Code fix in D.5 below does not retroactively touch these existing 10 rows — it only makes *future*
   reclaim attempts trustworthy. The 10 rows first identified in D.1 remain stuck as of this writing and will
   need either this one-time SQL (still not executed, per instruction) or a subsequent successful automated
   reclaim once PR #24 (below) is merged and deployed.
2. **Code-level fix — ✅ implemented, PR open, not merged.** See D.5.
3. **Longer-term:** unchanged — decide whether to keep both workers or consolidate; informed by D.3's finding
   that Vercel-alone theoretical capacity already exceeds today's real combined throughput.

### D.5 Code fix for the reclaim-verification bug (2026-07-11, later same day)

**Root cause (confirmed in D.4):** `cleanupStuckJobs()` in `esolz-app/scripts/process-asin-checker-jobs.ts`
counted a stuck job as reclaimed the moment it issued the `UPDATE`, without checking the Supabase response's
`error` or matched-row count. Both live `Stuck reset: 10` events found the same 10 real stuck rows every run and
logged success, but the write never persisted.

**Fix (PR [#24](https://github.com/Vinay13893/amazon-seller-toolkit/pull/24), not merged):**
- Extracted `reclaimStuckJob()` as a standalone, exported function. Each reclaim now uses a **guarded update**
  (`.eq('status','running').eq('locked_at', <snapshot taken at SELECT time>)`) plus `.select('id')`, and checks
  the returned `error`/row-count before counting the row as reclaimed — the same verify-after-write pattern this
  file's atomic job-claim query already used. The `locked_at` guard also closes a race window: a row reclaimed
  by another worker between the SELECT and this UPDATE is correctly reported as "not reclaimed" instead of
  silently overwritten.
- `cleanupStuckJobs()` now returns `{found, reclaimed, failed, failures}` instead of a bare count.
  `main()`'s console log and JSON summary now report `stuckFound` / `stuckReclaimed` / `stuckFailed` (plus a
  reason per failure) instead of the single misleading `stuckReset` field — **future Render log lines will be
  trustworthy** and the exact D.4-style discrepancy cannot recur silently.
- **Semantics preserved exactly:** `attempt_count >= max_attempts` → `failed` (not re-queued — avoids retrying a
  poisoned job forever); otherwise → `queued` with the existing `RETRY_DELAY_MINUTES` delay.
  `last_error_safe='stale processing reset'` marker unchanged (kept for continuity with D.1–D.4's documented
  evidence trail).
- **Idempotent** — a repeat run only re-finds rows still matching `status='running'`, and the `locked_at` guard
  prevents double-acting on a row already reclaimed by a prior/concurrent run.
- Also made the Supabase admin client lazy (created inside `main()`, not at module load) and guarded the
  bottom-level `main()` invocation behind an entrypoint check, so the file is importable for testing without
  live credentials — required to add `esolz-app/scripts/test-stuck-job-reclaim.ts` (5 scenarios: retries-
  remaining reclaim, max-attempts reclaim, Supabase error not counted as success, zero-row-match not counted as
  success, idempotent double-reclaim — all passing). No behavior change to the real cron invocation path beyond
  the write verification itself.

**Checks:** `npx tsx scripts/test-stuck-job-reclaim.ts` — 5/5 pass. `npx tsx scripts/test-track-asin.ts` — 5/5
still pass (no regression). `npx tsc --noEmit` — clean. `npx eslint` — no new issues (one pre-existing unused-
var warning, confirmed present on `master` already).

**Not done:** no SQL run, no DB rows changed, no Render/Vercel config/cadence/batch-size changed, no migration
(none needed — all columns already existed), not merged, not deployed.

### D.6 PR #24 merged and first post-merge verification (2026-07-11, later same day)

**PR #24 merged.** Merge commit `26c819dd3ee9ab5fe816d2efd632d4e44a260c77`, merged `2026-07-11T11:45:49Z`.
Files changed (confirmed via `git diff --name-only` against the pre-merge tip): exactly
`esolz-app/scripts/process-asin-checker-jobs.ts` and `esolz-app/scripts/test-stuck-job-reclaim.ts`. Vercel
auto-built the merge commit (`dpl_Bij7FnSWHjhhoV7x3wMjAdJ8gUBq`, preview build, `target: null`) — **not
promoted**, per instruction (this fix only affects the Render-hosted script; Vercel doesn't run it).

**Render's own build/deploy state could not be directly confirmed** — no Render dashboard/API access in this
environment, same limitation as D.1–D.4.

**First post-merge Render cron cycle (12:00 UTC, ~14 minutes after the merge) — inconclusive, most likely still
old code:**
- All 10 originally-tracked stuck job IDs remain **completely unchanged** — identical `status='running'`,
  identical `locked_at` timestamps, identical `last_error_safe` values, down to the same values recorded in
  D.1–D.4.
- A single **new**, previously-untracked row also entered `status='running'` and is now stuck too (overall
  `running` count went 10 → 11 between checks), alongside normal queue movement elsewhere (`completed`
  13468→13478, `failed` 71→72, `queued` 467→456) confirming the cron did fire and do real work.
- **Most likely explanation: deploy lag, not a fix failure.** Only ~14 minutes elapsed between the GitHub merge
  and this cron's scheduled fire — not necessarily enough time for Render to build and roll out the new
  container before that specific invocation started. A fresh job getting stuck in exactly the old, pre-fix
  pattern is consistent with the *old* code still being live for this one cycle, not with the new
  verify-before-counting logic running and revealing some deeper problem.
- **Not adjudicated with certainty** — the fastest way to resolve this is checking the Render dashboard log
  format for the 12:00 UTC run directly: the **old** code logs a single line
  `[asin-checker] Stuck reset: N`; the **new** (fixed) code logs
  `[asin-checker] Stuck cleanup: found=X reclaimed=Y failed=Z` (a different shape). Whichever format appears
  for the 12:00 run settles whether Render had already redeployed by then.
- **No SQL reclaim run.** Per instruction: "if they do not clear, report exact reason before any manual SQL" —
  the reason above (probable deploy lag) is reported; recommend waiting for the **next** cron cycle (16:00 UTC)
  for an unambiguous read, by which time Render should certainly have redeployed, rather than concluding
  anything definitive from this one early, timing-ambiguous cycle.

### D.7 PR #24's fix confirmed live — explicit root cause found (2026-07-11, later same day)

**PR #24 is live on Render.** Founder-supplied log evidence from `easyhome-asin-live-checker` around `09:31 PM
IST` confirms the new logging format is in production:

```
Stuck reclaim failed for job ...: null value in column "run_after" of relation "background_jobs" violates not-null constraint
{"stuckFound":11,"stuckReclaimed":0,"stuckFailed":11,"enqueued":4,"processed":2,"completed":1,"partialCatalog":1,"pricingRateLimited":1,...}
```

**This is exactly what the D.6 recommendation anticipated:** the old silent-logging bug (PR #24) is confirmed
fixed — the reclaim mechanism now reports failures explicitly instead of claiming false success. What it
revealed is a second, previously-invisible bug: **`background_jobs.run_after` is `timestamptz NOT NULL DEFAULT
now()` (migration 034), but `reclaimStuckJob()`'s max-attempts branch wrote `run_after: null`, so every reclaim
attempt for a job at max attempts was rejected outright by Postgres.** This fully explains why the original 10
(now 11) stuck rows never cleared across every prior cycle in D.1–D.6 — not deploy lag as hypothesized, but a
second real bug that PR #24 had to exist first in order to expose.

**Fix (PR [#26](https://github.com/Vinay13893/amazon-seller-toolkit/pull/26), not merged):** the terminal-`failed`
branch now writes `run_after: undefined` instead of `null`. Supabase-js drops `undefined`-valued keys during
JSON serialization, so the column is left at its existing (non-null) value instead of being written at all —
the same pattern already used correctly for this exact case in
`esolz-app/src/app/api/asins/jobs/process-next/route.ts` (Vercel side). Retry-path (`queued`) semantics
unchanged. 6/6 targeted tests pass (2 new, covering both paths' non-null `run_after` plus a dedicated regression
guard simulating the exact Supabase rejection seen live); `test-track-asin.ts` 5/5 still pass; `tsc`/`eslint`
clean.

**Related, flagged, not fixed:** the identical `run_after: null` pattern also pre-exists in **three other,
unrelated spots in this same file** — the main claim-processing loop's own failed-path branches (approximately
the lines handling `skippedNoConnection`, pricing/catalog terminal failure, and snapshot-insert failure). These
are separate, pre-existing latent bugs that would cause the same NOT NULL rejection for *any* job reaching
max-attempts through the normal processing path (not just the stuck-reclaim path) — out of scope for PR #26 per
explicit "small targeted fix only" instruction. **Recommended as the next code-fix task** once #26 is reviewed.

### D.8 PR #26 merged, deployed, and verified — thread closed (2026-07-11/12)

**PR #26 merged.** Merge commit `fc88d014559ec17c2dcf9199dddc1e501f64140e`, merged `2026-07-11T17:15:29Z`. Files
changed (confirmed via `git diff --name-only` against the pre-merge tip): exactly
`esolz-app/scripts/process-asin-checker-jobs.ts` and `esolz-app/scripts/test-stuck-job-reclaim.ts`. Vercel
auto-built the merge commit (`dpl_3JU89QhYVwd89vBFWopvWKhzBd1u`, `READY`) — informational only, not promoted (no
production relevance; this fix only runs on Render).

**Render's build/deploy state still could not be directly confirmed** (no dashboard/API access this session) —
verified indirectly via the next cron cycle's actual effect on Supabase instead, same approach as D.6/D.7. This
time there was ~2h45m between merge and the next scheduled cron (`20:00 UTC`, vs. only ~14 min last time), ruling
out the deploy-lag ambiguity from D.6.

**Result: ✅ full success — all 11 stuck rows cleared naturally, no SQL needed.**
- Cross-checked all 10 originally-tracked stuck job IDs (internal IDs only): every one now shows
  `status='failed'`, `completed_at='2026-07-11 20:01:02.224+00'` (exactly the `20:00 UTC` cron cycle),
  `locked_at=NULL`, `locked_by=NULL`, `last_error_safe='stale processing reset'`.
- **`run_after` is non-null on every row and preserved at each row's original pre-stuck value** (e.g. job
  `6282a60e…` shows `run_after='2026-07-09 14:15:06.767+00'`, matching exactly what was recorded for it in
  D.1–D.4) — confirms the PR #26 fix (`undefined` instead of `null`) worked precisely as designed: the column
  was left untouched rather than nulled or overwritten.
- The previously-new 11th stuck row is also gone: aggregate `failed` count moved 72 → 83 (+11), and a direct
  query for any `status='running'` row in the whole `product_page_snapshot` job type now returns **zero rows**.
- Aggregate counts: `completed=13500` (+22), `failed=83` (+11), `queued=442`, `running=0`.

**SQL reclaim: not needed, not run.** The automated fix cleared every stuck row on its own on the very next
cycle.

**Thread closed.** Both bugs found during this investigation (D.1–D.8) are now fixed and verified live:
1. The silent-success logging bug (PR #24) — reclaim now reports found/reclaimed/failed accurately.
2. The `run_after: null` NOT NULL violation (PR #26) — reclaim writes now actually persist.

**Review automation is held until this thread's closure is acknowledged** — noted per instruction, not started
this session.

**Follow-up not started, still open:** the identical `run_after: null` pattern remains unfixed in **three other,
unrelated spots** in `esolz-app/scripts/process-asin-checker-jobs.ts` (the main claim-processing loop's own
failed-path branches, approximately lines 385/447/515 as of PR #26) — these affect the *normal* (non-stuck)
terminal-failure path, not just reclaim, and would cause the same NOT NULL rejection for any job that
legitimately exhausts its retries during ordinary processing. Recommended as the next code-fix task.

### D.9 Follow-up fix: the 3 remaining `run_after: null` sites (2026-07-12)

**PR #25 merged** (merge commit `fd96278518a07643df367ff5b98a3f532abb10c4`, `2026-07-12T01:49:09Z`, docs only —
closed out D.1–D.8 on `master`).

**Inspected all three flagged sites plus two adjacent ones for completeness:**

| Site | Branch | Status before this fix |
|---|---|---|
| No active Amazon connection for the workspace | `canRetry ? <30min retry> : null` | Bug (fixed) |
| Catalog **and** Pricing both failed | `canRetry ? <variable retryDelay> : null` | Bug (fixed) |
| `asin_snapshots` insert failed | `canRetry ? <30min retry> : null` | Bug (fixed) |
| Missing ASIN in job payload | `run_after` omitted from update entirely | Already correct, untouched |
| Job completed successfully | `run_after` omitted from update entirely | Already correct, untouched |

**Fix (PR [#28](https://github.com/Vinay13893/amazon-seller-toolkit/pull/28), not merged):** extracted
`buildRetryOrFailUpdate(canRetry, reason, retryAfterIso, nowIso)` — a small, pure, exported helper building the
shared `{status, last_error_safe, run_after, locked_at, locked_by, completed_at}` payload. All three sites now
call this helper instead of writing an inline literal; each site's own `canRetry` computation and
reason/retry-delay logic is untouched — only the payload construction changed. `run_after: undefined` (not
`null`) on the `canRetry=false` branch, identical pattern to the reclaim fix in PR #26. No throughput,
scheduling, cadence, batch-size, or worker-architecture change; no auth/tokens/Ads/payments/replenishment/
migration touched.

**Tests:** new `esolz-app/scripts/test-retry-or-fail-update.ts`, 6/6 pass (2 per site: retries-remaining path has
a valid non-null `run_after`; max-attempts path never has `run_after: null`). `test-stuck-job-reclaim.ts` 6/6 and
`test-track-asin.ts` 5/5 still pass (no regression). `tsc --noEmit` clean. `eslint` clean on both changed files
(one pre-existing, unrelated warning).

**Not yet done:** PR #28 not merged, not deployed. Per the same post-merge verification pattern used for PR #26
(D.8), once merged the next step is: wait for a real scheduled Render cron cycle, then confirm via Supabase that
any job legitimately hitting these three paths at max attempts ends up `status='failed'` with a non-null
`run_after` — these three paths are rarer in normal operation than the stuck-reclaim path was, so a specific
live trigger may take longer to observe than one cron cycle; absence of a NOT NULL error in that window is
itself partial evidence, not full confirmation.

### Options to consider (not implemented — awaiting approval)

1. **Increase Vercel batch size only** (5 → 15–20 per 2h run): ~180–240/day → full refresh ~2.1–2.8 days.
   Risk: **medium** — burstier Pricing calls raise 429 risk; needs headroom check against the 120s
   `process-next` `maxDuration`.
2. **Increase Vercel cadence only** (every 2h → every 30–60min, batch stays 5): ~120–240/day depending on
   interval → full refresh ~2.1–4.1 days. Risk: **low–medium** — same total daily API volume as option 1 for
   equivalent throughput, spread more evenly (gentler on rate limits); more serverless invocations.
3. **Prioritize My Products / hero ASINs**: reorder candidate selection to drain My Products (482/496, i.e.
   nearly the whole catalog) first. Risk: **low** — no capacity gain by itself since My Products already
   dominates by volume; would need a "hero ASIN" concept that doesn't exist in the schema yet to be meaningful.
4. **Safe combination (smallest single change, tentatively recommended)**: batch 5→10 **and** cadence 2h→1h:
   ~240/day → full refresh ~2.1 days, split across two smaller, independently-revertible levers instead of one
   large one. Risk: **low–medium**.

**Separately, and independent of any throughput decision:** the 10 stuck `render-cron`-locked rows should be
reclaimed (one-time `UPDATE ... SET status='failed', locked_at=null, locked_by=null WHERE status='running' AND
locked_by='render-cron' AND locked_at < now() - interval '1 hour'`), and the Render cron's actual deployed state
should be checked directly (dashboard/logs) before tuning Vercel's batch size or cadence — running two
uncoordinated workers against the same queue while also increasing one of them's throughput compounds the
diagnostic difficulty if something goes wrong.

### Recommended next approved task

1. Investigate the Render cron directly (dashboard/deployed script version/recent run logs) and decide: keep,
   coordinate with the Vercel cron, or finally decommission it — before any Vercel throughput change.
2. Reclaim the 10 stuck rows (read-only-verified fix, not yet applied).
3. Only then pick one of the throughput options above, smallest change first, and re-measure over multiple
   cycles before going further.

### D.5 Founder-resupplied Render dashboard evidence — cross-checked against deploy state (2026-07-11, ~17:57 UTC)

**Inspection only. No code changed, no Render/Vercel settings changed, no SQL run (read-only or otherwise), no
manual SQL reclaim performed, per explicit instruction this round.**

**Founder-supplied Render evidence this round (verbatim):** Render Cron Job `easyhome-asin-live-checker`
(service ID `crn-d93v9stckfvc739b1d9g`), repo/branch `Vinay13893/amazon-seller-toolkit` / `master`, command
`npx tsx scripts/process-asin-checker-jobs.ts --workspace-id=55a321c9-7729-4662-a494-9f1f1aa86846 --limit=10
--max-runtime-ms=240000`, schedule every 4 hours, **latest visible build `3fa72fa`** (the PR #18 merge commit).
Logs show: `Stuck reset: 10`; `Enqueued 0`; one run `processed 10, completed 10`; another run `processed 3,
completed 2, partialCatalog 1, pricingRateLimited 1`; an Amazon Pricing 429 occurrence.

**Cross-check against git history (read-only, `git log`/`git show`, no SQL):** `3fa72fa` merged
**2026-07-11 08:01:13 UTC**. Every subsequent investigation and fix in this section postdates it:

| Commit | What | Merged (UTC) |
|---|---|---|
| `3fa72fa` | PR #18 (Track ASIN restore) — what Render's dashboard still shows as latest deployed | 08:01:13 |
| `6f65df2` | PR #23 — D.1–D.4 Render investigation (docs only) | 11:27:59 |
| `26c819d` | PR #24 — fix `cleanupStuckJobs()` to verify writes before reporting reclaim success | 11:45:49 |
| `fc88d01` | PR #26 — fix `reclaimStuckJob()` writing `run_after: null` (the actual root cause PR #24 exposed: a NOT NULL constraint rejected every reclaim write) | 17:15:28 |

**Render's own dashboard still reports `3fa72fa` as its latest deployed build** — over 9 hours and three merged
fixes behind current `master`. As of this evidence, **Render has not redeployed since PR #18** and is still
running the pre-PR-#23 script.

**Correcting the proposed interpretation:** the `Stuck reset: 10` / `processed 10, completed 10` log lines in
this evidence are from that same pre-fix script — structurally identical to the evidence already recorded in
§16 D.2, which D.4's exact-timestamp cross-check against Supabase already showed does **not** correspond to the
10 known stuck rows actually being reclaimed. D.4 concluded the pre-fix `cleanupStuckJobs()` logs `stuckReset:
N` based on rows *found*, not rows *successfully written* — exactly the bug PR #24 fixed, and exactly the
failure mode PR #26 then found and fixed underneath it (the reclaim write was rejected by a NOT NULL
constraint).

**So: "B — stale reclaim missing is no longer correct; reclaim is running" is not supported by this evidence.**
The safer reading is close to the opposite: this evidence is fully consistent with the reclaim still being
broken on Render, because Render hasn't picked up either fix yet. Whether the fix actually works cannot be
confirmed until (a) Render redeploys to at least `fc88d01`, and (b) a fresh, timestamped `Stuck reset` log line
from *that* build is cross-checked against Supabase the same way D.4 did — which requires a read-only SQL
check, not run this round per instruction.

**What is confirmed / re-confirmed by this round's evidence, independent of the B question:**

- **A — old orchestrator active: still false.** Unchanged; proven independently via commit diff
  (`b5e13dc`/PR #12), not dependent on Render's current build.
- **C — dual workers active: still true.** Render (`easyhome-asin-live-checker`, confirmed live and current per
  this evidence, on schedule) and Vercel Cron (`0 */2 * * *`) are both still processing the same
  `background_jobs` queue.
- **Queue is moving.** Consistent with §16 D.1/D.3's existing throughput numbers — not re-measured this round
  (no SQL run).
- **Amazon Pricing throttling is real and ongoing** — another 429 in this round's evidence, consistent with the
  4-in-48h rate already documented in D.3.
- **Throughput/canonical-worker architecture decision remains open** — unchanged from §16's existing "Options
  to consider," now additionally gated on confirming whether Render needs a manual redeploy trigger before any
  of PR #24/#26's fixes take effect.

**Manual SQL reclaim: still not performed, per explicit instruction this round** (was already not performed in
D.1/D.2/D.4; remains the case).

**Recommended next step (not performed — awaiting approval):** confirm whether Render auto-deploys from
`master` on push or requires a manual "Deploy latest commit" trigger from the Render dashboard. If manual,
that is a Render-settings-adjacent action needing explicit approval before touching it. Only after Render is
confirmed running `fc88d01` (or later) should the next Render log evidence be treated as a real test of the
PR #24/#26 fix.

---

## 17. Standing Rule: Reuse Before Request (Report Reuse Gate)

**New permanent architecture decision.** For every existing or future API report fetch, Brahmastra must use a
centralized "reuse before request" gate. Before creating a new Amazon SP-API or Amazon Ads report, the system
must check, in order: (1) whether trusted normalized data already covers the requested scope; (2) whether a
matching completed report exists in our database; (3) whether a matching report is already queued or
processing; (4) whether Amazon already has a usable completed report; (5) only then may it create a new report.
This applies to Business Reports, Amazon Ads reports, Brand Analytics, settlement/payment reports (once
auto-fetch is ever built), inventory/FBA reports, and any future report-fetching workflow.

**Status:** ✅ Architecture **approved and merged to `master`**. Inspection and architecture complete.
**Implementation not started. No migration created or applied. No report job modified.** Full spec:
`REPORT_REUSE_GATE_SPEC.md` (repo root).

**Merge record:**
- PR [#20](https://github.com/Vinay13893/amazon-seller-toolkit/pull/20) (ASIN snapshot cron verification, §16)
  — merged `2026-07-11T09:20:46Z`, merge commit `c27dccb72c944171fbfb3ab0bdd86d37e313a2e2`. Files changed:
  `BRAHMASTRA_MASTER_TRACKER.md` only (docs only, content unaltered).
- PR [#21](https://github.com/Vinay13893/amazon-seller-toolkit/pull/21) (this section + the spec) — rebased
  cleanly onto post-#20 `master` (`git rebase --onto origin/master`) before merge; final diff verified to
  contain exactly `REPORT_REUSE_GATE_SPEC.md` (new) and `BRAHMASTRA_MASTER_TRACKER.md` (+76/-0, §17 only) — no
  PR #20 content reappeared as new changes. Merged `2026-07-11T09:23:00Z`, merge commit
  `cf377201d16f23c076032bfa867f4b0cd022b9aa`.
- Both merges were documentation-only; no Vercel build promotion was needed or performed for either.

### Audit status

All current report-fetching workflows audited: Business Reports (`GET_SALES_AND_TRAFFIC_REPORT`), Amazon Ads
(6 report types), Brand Analytics (3 report types), Inventory/FBA (`GET_LEDGER_DETAIL_VIEW_DATA`). Confirmed
settlement/payment has no auto-fetch today (manual CSV import only — zero `createReport`-family calls anywhere
in that code path). Replenishment inputs consume already-stored tables and don't call Amazon report endpoints
directly, so they inherit whatever reuse behavior their upstream workflow has.

### Current duplicate-request risks (highest first)

1. **Brand Analytics and Inventory/FBA have zero reuse logic today.** Every request to
   `POST /api/amazon/brand-analytics/reports/request` or the FBA `fulfillment-report` route's `action:'start'`
   unconditionally calls `createAmazonReport` — no check against prior requests, no local-data check, no
   concurrency lock. A double-click, a UI retry, or two admins requesting the same scope each create a separate
   Amazon report with no warning. This is the clearest, most reachable risk found.
2. **Ads sync and Business Report sync already have partial reuse** (6h success-skip, 30-day Amazon-retention
   reuse for Ads, per-workspace+source concurrency lock, stale-run cleanup) via `internal_data_refresh_runs` —
   but the concurrency lock is a SELECT-then-decide check, not atomic: the same TOCTOU race class already found
   and fixed in `tracked_asins` this session (§15/PR #18) exists here too, just not yet triggered in production.
3. **Three separate, structurally-incompatible registry tables exist**: `internal_data_refresh_runs` (Ads +
   Business Reports, has reuse columns), `amazon_report_jobs` (Brand Analytics, no reuse columns),
   `internal_fba_report_jobs` (FBA, no reuse columns) — same underlying problem solved three different ways
   (two of them not solved at all).
4. **No workflow anywhere checks trusted local data coverage before requesting** (`LOCAL_DATA_REUSE` doesn't
   exist today), and **no workflow queries Amazon's own report list** (`PROVIDER_REPORT_REUSE` as an active
   Amazon `getReports` lookup doesn't exist — the closest analog still depends on our own prior memory of a
   report ID, not asking Amazon directly).

### Existing registry available?

Partially. `internal_data_refresh_runs` (migrations 046/049/050/053) is the strongest existing candidate — it
already has `workspace_id`, `source`, `status`, `report_request_key`, `amazon_report_id`, `marketplace_id`,
`report_type`, `report_options`. **Not sufficient as-is**: needs a `provider` column, a proper hashed
fingerprint instead of an ad-hoc per-script string, and a DB-level atomic concurrency guarantee (a partial
unique index) instead of today's application-level check-then-insert.

### Implementation prerequisites (none started)

1. Shared fingerprint-builder function (no migration, no DB change — pure refactor extracting what
   `sync-ads-reports.ts`/`sync-business-reports.ts` already do independently).
2. New gate module (`src/lib/reports/report-reuse-gate.ts`, illustrative name) implementing the state machine:
   `LOCAL_DATA_REUSE → LOCAL_REPORT_REUSE → WAIT_FOR_EXISTING → PROVIDER_REPORT_REUSE → CREATE_NEW →
   REJECT_STALE_OR_PARTIAL / FAILED`.
3. Additive migration (proposed in the spec, **not created**): `provider` + `fingerprint_hash` columns and a
   partial unique index `WHERE status IN ('running','queued')` on `internal_data_refresh_runs`.
4. Adapter so Brand Analytics and FBA write into the same registry the gate reads.

### Recommended implementation sequence

1. Extract the shared fingerprint builder (zero risk, no migration).
2. Build the gate module against `internal_data_refresh_runs` as-is.
3. Migrate Ads sync + Business Report sync onto the gate first (refactor only — they already have equivalent
   behavior; lowest risk, easiest to verify against production logs the same way PR #15/§16 was verified).
4. Apply the proposed migration once the gate is proven.
5. Migrate Brand Analytics + FBA onto the gate — this is where real new protection is added (today: none) and
   is the highest-value, highest-risk step since it changes live user-facing behavior.
6. Route settlement/payment auto-fetch through the gate from day one, if/when that work is ever approved.

**Nothing in this section has been implemented.** No report workflow was modified. No migration was created or
applied. Design only, per instructions.

### Current next blocker (unrelated to this section)

The Report Reuse Gate is a design decision, not an active blocker. The actual next-in-line blocker remains
**§16 — ASIN snapshot cron/queue throughput verification**: the 10 rows stuck in `running` (locked by the still-
active Render cron) are unreclaimed, the Render cron's actual deployed state hasn't been checked directly, and
no Vercel throughput change (batch size/cadence) has been made or approved. Nothing in this session changes
that status.

**Superseded (2026-07-12):** the stuck-row reclaim blocker above is resolved — see §16.D.6–D.9. All 11 stuck
rows cleared naturally via the automated fix (PR #26), and a related follow-up (PR #28) closes the same bug
class in three more sites. The ASIN cron **throughput/canonical-worker** question (increase batch size, cadence,
or consolidate Render+Vercel into one worker) remains genuinely open and is explicitly deferred — see §18.

### §16.D.10 — PR #28 three-cycle post-deploy verification (complete, 2026-07-12)

PR #28 merged to master at `dpl_5Yy9bcwTD45jw2AmEEnLiCbHcwEu` (commit `3de0ca6`). Three Vercel-cron cycles
observed after deploy, each checked against Supabase directly (not against self-reported log text alone):

| Cycle | UTC time | enqueue | process-next | JSON result | running (stuck) | run_after NULL rows | new asin_snapshots |
|---|---|---|---|---|---|---|---|
| 1 | 04:00 | 200 | 200 | processed>0, no NOT NULL errors | 0 | 0 | matched processed count |
| 2 | 08:00 | 200 | 200 | processed>0, no NOT NULL errors | 0 | 0 | matched processed count |
| 3 | 12:00:42 | 200 | 200 | `{"processed":5,"completed":1,"partialCatalogOnly":4,"pricingSkippedCooldown":3,"pricingRateLimited":1,"pricingUnavailable":0,"catalogNotFound":0,"retried":0,"failed":0,"skippedNoConnection":0}` | 0 | 0 | 5 (`asin_snapshots.checked_at >= 12:00Z` = 5, matches `processed`) |

Cycle 3 detail (Supabase, queried live): `background_jobs` status counts `completed=13546, failed=83,
queued=446`; `status='running'` count = **0**; `run_after IS NULL` count = **0** project-wide. Rows updated in
the cycle-3 window show retries correctly preserving a non-null `run_after` across a pricing-cooldown retry
chain (e.g. `run_after=2026-07-09 20:01:05` carried forward unchanged on `amazon_pricing_cooldown_active` /
`amazon_pricing_rate_limited` completions) — the exact behavior PR #26/#28 fixed, now confirmed live across all
three corrected call sites collectively (no site individually hit its rare max-attempts branch in these three
cycles, but none regressed the common paths either).

**Final status (per the taxonomy the founder specified):**
- Unit and integration verification: **complete** (`test-stuck-job-reclaim.ts` 6/6, `test-retry-or-fail-update.ts`
  6/6, `test-track-asin.ts` 5/5 unaffected).
- Deployment verification: **complete** — 3 clean cron cycles recorded above, zero NOT NULL errors, zero stuck
  rows.
- Regression verification: **complete** — no new stuck-job or NOT NULL issue appeared in any of the 3 cycles;
  `background_jobs` failed count did not increase abnormally; queued count moving normally (446, expected given
  ~500 targets under pricing cooldown, consistent with prior observation).
- Direct live execution of each rare max-attempts branch (the 3 paths PR #28 fixed): **pending natural
  observation** — not observed directly in these 3 cycles, accepted as non-blocking per standing instruction.

**Scheduler inventory (evidence for the later canonical-worker decision, §18 — not acted on):** confirmed via
`git show origin/master:esolz-app/vercel.json` (single cron entry, `schedule: "0 */2 * * *"` →
`/api/cron/asins/process-product-snapshots`), `git ls-tree` (no `.github/workflows` directory exists in this
repo), and `git grep` (no other file references `/api/asins/jobs/enqueue` or `/api/asins/jobs/process-next`).
Exactly two schedulers exist and are already fully documented: **Vercel Cron**, every 2h, hits the HTTP routes
(confirmed firing at 02:00:42, 04:00:42, 06:00:42, 08:01:41, 12:00:42 UTC on `dpl_8mGnvVE7au9mLYkwTdzaKn8nLPpA`);
**Render Cron** (`easyhome-asin-live-checker`), every 4h, runs `process-asin-checker-jobs.ts` directly against
Supabase. No third/unknown scheduler exists. Both independently observed to be healthy and non-colliding
(atomic claim guard prevents double-processing) in this verification window.

**Pricing 429 observation:** `[amazon-pricing] getItemOffersForAsin error: 429` recurs across all 3 cycles
(8 occurrences logged 2026-06-21 through 2026-07-12 in Vercel's runtime-error aggregation, route
`/api/asins/jobs/process-next`). Each occurrence is caught and classified into `pricingRateLimited` /
`pricingSkippedCooldown` in the JSON result and retried with the existing cooldown backoff — not raw error
propagation. Treated as separate from the `run_after` correctness fix, per standing instruction; not itself a
defect.

**GET 500 `/` investigation (separate issue, inspection only — complete, non-blocking):** Vercel's runtime-error
aggregation shows `Error running the exported Web Handler: Error: Your project's URL and Key are required to
create a Supabase client!` at `routes=/middleware`, count=7, users=2, first=2026-05-30, last=2026-07-12T12:02:30Z,
attributed to `lastDeployment=dpl_4QsnTynAkk5d4LvcRtiAW3ogTXpx`. That deployment ID resolves (via
`get_deployment`) to a **preview** build — branch `fix/render-cron-stuck-reclaim-verify` (PR #24's preview,
URL `esolz-jl38uwve9-vinay13893s-projects.vercel.app`), **not** the production alias (`esolz-app.vercel.app`,
`esolz-app-vinay13893s-projects.vercel.app`, `esolz-app-git-master-vinay13893s-projects.vercel.app` — confirmed
via `get_project`). A direct query of production-environment runtime logs for `statusCode=500` over the trailing
24h returned **zero results**. Root cause: this specific preview deployment's environment is missing/misconfigured
Supabase env vars (a Vercel preview-environment config gap, not an app code defect), and the first occurrence
(2026-05-30) predates every PR in this session by weeks — it is pre-existing and unrelated to the `run_after`
work. **Classification: non-blocking, production unaffected.** No code, config, or env change made (inspection
only, per instruction). Flagging as a possible future cleanup item (either set preview-env Supabase vars or
accept stale preview builds returning 500 on `/`), not an active incident.

---

## 18. Standing Decisions (2026-07-12)

Founder-approved sequencing and scope decisions, recorded here so a fresh session has the full context without
re-deriving it.

### Sequencing

1. **`run_after` follow-up (§16.D.9, PR #28) is the active thread.** Review automation and the Report Reuse Gate
   both wait on this closing (merged + verified), per explicit instruction.
2. **Review automation** moves out of "held" status once the `run_after` follow-up is merged and verified — but
   **only inspection and implementation planning**, and **only in a separate, fresh session**. Do not create a
   branch, migration, or production code for review automation until that happens.
3. **ASIN cron canonical-worker/throughput redesign (Vercel batch size, cadence, or consolidating Render +
   Vercel into a single worker) is explicitly on hold** — do not begin until reassessed with production evidence
   gathered *after* the `run_after` follow-up lands. The options already drafted in §16 ("Options to consider")
   remain valid candidates for that future reassessment, not yet chosen.
4. **Report Reuse Gate implementation stays queued after review automation planning**, unless live production
   evidence emerges that it is actively blocking a real flow (none identified as of this writing — see
   `REPORT_REUSE_GATE_SPEC.md` and tracker §17 for the approved-but-unimplemented design).

### Review automation — locked specification (do not deviate without a new founder decision)

Recorded here in full so it survives to whatever fresh session picks it up:

- **Scope:** Amazon India / EasyHOME only.
- **Backfill:** one-time last-30-days Orders API catch-up only. **No 120-day backfill.**
- **Ongoing:** daily forward processing after the one-time catch-up.
- **API:** Amazon's official Solicitations API only — no scraping, no unofficial endpoints.
- **Eligibility:** `GET` eligibility is the source of truth for whether a solicitation can be sent.
- **Sending:** `POST` only when `productReviewAndSellerFeedback` is present/available in the eligibility
  response.
- **Idempotency:** never send more than once per `amazon_order_id` — requires a durable, unique per-order
  tracking record (schema/migration work, not yet designed).
- **Safety default:** dry-run by default. Live sending only when `REVIEW_REQUESTS_ENABLED=true` is explicitly
  set.
- **Required data model (not yet designed):** unique order tracking (one row per `amazon_order_id`, enforced at
  the DB level) plus eligibility/error audit fields (what `GET` returned, when, why a `POST` was or wasn't sent,
  any error).
- **Explicitly not started this session:** no branch, no migration, no production code. Planning-only, and only
  in a fresh session, per sequencing item 2 above.

### §18 update (2026-07-12) — full implementation-ready spec written

Founder moved review automation out of "held" and requested a full inspection + planning pass in this
session (not a separate fresh session as originally sequenced — superseding sequencing item 2 above by
explicit instruction). **Still inspection/planning only — no branch, migration, env var, or code
created; no Amazon API called.**

Full spec: **`REVIEW_REQUEST_AUTOMATION_SPEC.md`** (new file, repo root). Key inspection findings:

- **Orders API:** not implemented anywhere in this repo. No Orders API function in
  `src/lib/amazon/spapi-client.ts`; no live-fetched shipped-order data exists. The only `order_id`
  data in the DB is manually-imported settlement CSV rows in `internal_payment_transactions`
  (migration 033) — unrelated to Orders API and insufficient for solicitation eligibility.
- **Solicitations API:** not implemented at all — zero references to `Solicitation` anywhere in `src/`.
- **Reusable auth:** `lwa.ts` (`refreshAccessToken`), `crypto.ts` (`encryptToken`/`decryptToken`), and
  the `amazon_connections` + `loadWorkspaceConnection()` pattern already duplicated twice
  (`process-next/route.ts`, `process-asin-checker-jobs.ts`) — spec proposes extracting this into
  `src/lib/amazon/connection.ts` as PR #1, so review automation isn't a third copy.
- **SP-API scope sufficiency: unknown, cannot be determined from code.** Spec proposes a read-only
  permission probe (mirroring the existing `probeInboundShipmentsAccess` pattern) as PR #3, to be run
  and confirmed *before* any real catch-up/daily-job code is written — per instruction to stop and
  report only if scope changes are needed.
- **Migration numbering correction:** CLAUDE.md's "last used: 055" note is stale — `origin/master`
  actually has migrations through **058** (`058_restrict_connection_token_columns.sql`) as of this
  check. Next free number is **059**. Spec's proposed migration is numbered accordingly.
- Data model (`review_solicitation_orders`), state machine (terminal/retryable/dry-run statuses),
  idempotency/locking design, one-time catch-up design, daily-job design, pre-POST safety gates, env
  var design, cron architecture/scheduling recommendation, required tests, and an 8-PR implementation
  sequence are all fully written out in the spec — see that file for detail, not duplicated here.
- **Nothing implemented.** No branch, migration, env var, or code exists yet. Awaiting founder review
  of the spec and explicit go-ahead per PR in the proposed sequence.

### §18 update (2026-07-12) — Implementation PR #1: permission probe (opened, not merged)

Branch `feat/review-automation-permission-probe` off latest `master` (post-PR #30). Scope matches the
spec's PR #3 (permission probe) plus the minimal slice of PR #1 (connection helper) and PR #4 (client
functions) needed to make the probe runnable — narrowed and re-sequenced per explicit founder
instruction for this PR specifically. **No migration, no `review_solicitation_orders` table, no cron,
no Solicitations POST function, no env var, no scope/credential change.** ASIN checker, Ads, payments,
replenishment, Report Reuse Gate, and ASIN UI files are untouched (confirmed via `git status`).

**Files changed (4):**
- `src/lib/amazon/connection.ts` (new) — `loadWorkspaceConnection()`, a third, canonical copy of the
  existing (already twice-duplicated) `amazon_connections` lookup + LWA refresh logic from
  `process-next/route.ts` / `process-asin-checker-jobs.ts`. Those two files are **not** modified —
  refactoring them onto this helper is out of scope for this PR (would touch ASIN checker code).
- `src/lib/amazon/spapi-client.ts` (additive only) — added `listOrders()` (Orders API v0,
  `GET /orders/v0/orders`) and `getSolicitationActionsForOrder()` (Solicitations API v1,
  `GET /solicitations/v1/orders/{id}`). **No POST/create/send function added** — verified by a
  dedicated test asserting `createProductReviewAndSellerFeedbackSolicitation` is not exported and no
  export name matches a "create...Solicitation" shape. All 3 pre-existing functions in this file are
  unchanged.
- `scripts/probe-review-automation-permissions.ts` (new) — read-only orchestration script, lazy admin
  client + entrypoint guard (same import-safe pattern as `process-asin-checker-jobs.ts`). Fetches a
  small recent Orders page (3-day window, max 5 results, India marketplace only), and — only if at
  least one order is returned — GETs Solicitations eligibility for the first order. Performs **zero
  database writes**. Never logs a full order id (`maskOrderId()` keeps only the last 4 characters).
  Fails closed: `scopesSufficient` is only ever `'yes'` when both calls unambiguously succeed;
  ambiguous/transient errors (5xx, network) report `'uncertain'`, never `'yes'`.
- `scripts/test-review-automation-permission-probe.ts` (new) — 9/9 passing. Covers: Orders
  success/denied, Solicitations GET success/denied, no-order-available (Solicitations correctly
  skipped, not attempted), the POST-function-does-not-exist assertion, a sensitive-data assertion
  (full order id never appears in the serialized report; no buyer-PII-shaped keys), `maskOrderId` edge
  cases, and transient-error-is-uncertain-not-no.

**Checks run:** `npx tsc --noEmit` — pass. `npx eslint` on all 4 changed files — pass, zero warnings.
Regression: `test-track-asin.ts` 5/5, `test-stuck-job-reclaim.ts` 6/6, `test-retry-or-fail-update.ts`
6/6 — all still passing, confirming no unrelated breakage.

**Live probe run (2026-07-12, founder-approved) — result: scopes sufficient.**

Ran once against the real EasyHOME Amazon connection (workspace `55a321c9-…`), GET-only, 3-day Orders
window, max 5 orders, at most one Solicitations eligibility check. Sanitized output (exactly what was
printed — no raw API response was captured or committed):

```json
{
  "ordersApiAccess": "pass",
  "ordersReturned": 5,
  "solicitationsGetAccess": "pass",
  "productReviewAndSellerFeedbackObserved": false,
  "sanitizedError": null,
  "scopesSufficient": "yes",
  "postAttempted": false,
  "sampleOrderIdMasked": "***1161"
}
```

- **Orders API: pass**, 5 orders returned (the requested max) in the 3-day window. Nothing persisted —
  the script performs zero database writes.
- **Solicitations GET: pass.** The one sample order checked currently has no `productReviewAndSellerFeedback`
  action available — per the state-machine correction from the founder's last instruction, **absence of
  the action is not a failure or a scope problem**; it just means that specific order isn't currently
  eligible (could be too recent, or already past Amazon's window). Not evidence of a scope gap, since the
  GET call itself succeeded cleanly.
- **Scopes sufficient: yes** — both Orders and Solicitations GET access are confirmed working end-to-end
  on the live EasyHOME connection.
- **Safety confirmed live:** no POST attempted (no such function exists in the codebase), no DB writes, no
  customer communication, no tokens/secrets in any output, order id masked to last 4 characters
  (`***1161`) in the only place one appeared.
- **Not yet answered by this single run:** whether *any* order in a larger window actually has
  `productReviewAndSellerFeedback` available (this run's one sample order didn't) — that's a volume
  question for the dry-run catch-up (spec PR #5), not a permission question, and is out of scope here.

**PR #31: MERGED** (merge commit `952a38f`, 2026-07-12). Confirmed via `git diff --name-only` against
the pre-merge tip: exactly the 6 expected files changed, nothing else. No deployment/promotion was
needed or performed — no route or cron calls any of this code yet, so merging alone activates nothing
in production. Review automation is **not enabled and not running** anywhere.

### §18 update (2026-07-12) — Implementation PR #2: migration only (opened, not applied)

Branch `feat/review-solicitation-orders-migration` off latest `master` (post-PR #31). **Schema only —
no jobs, no cron, no RPC, no Amazon calls, no live sending.** ASIN checker, Ads, payments,
replenishment, and Report Reuse Gate untouched.

**File:** `esolz-app/supabase/migrations/059_review_solicitation_orders.sql` (1 file). Confirmed via
`git ls-tree origin/master` that 058 is still the latest applied migration, so 059 is the correct next
number (the CLAUDE.md "055" note remains stale, as already flagged in the prior §18 update).

**Table:** `review_solicitation_orders` — all 19 columns from the founder's exact spec, plus 3
justified claim/idempotency columns (`claimed_at`, `claimed_by`, `claim_expires_at`) so a future guarded
pre-POST claim can be a single conditional UPDATE, mirroring `reclaimStuckJob()`'s pattern from the ASIN
checker — no RPC/function created to use them yet, columns only.

**Identity constraint:** `UNIQUE (workspace_id, marketplace_id, amazon_order_id)` — multi-workspace,
multi-marketplace safe, per instruction (not a global `amazon_order_id`-only constraint). This same
index also serves order lookups, so no separate lookup index was added (would be an exact duplicate).

**Status model:** enforced by a `CHECK` constraint listing exactly the 12 statuses given (7 non-terminal:
`pending`, `too_early`, `not_eligible_retryable`, `eligible_dry_run`, `failed_retryable`, `checking`,
`send_claimed`; 5 terminal: `sent`, `already_solicited`, `expired`, `ineligible_terminal`,
`failed_terminal`). `eligible_dry_run` is explicitly documented as non-terminal in the migration's
comment block, with the constraint that any future POST still requires a fresh GET — matches the
founder's correction from the prior turn. `ineligible_terminal` is documented as requiring Amazon to
clearly establish permanence — a merely-absent `productReviewAndSellerFeedback` action must map to
`not_eligible_retryable` or `too_early`, never straight to terminal.

**Safety constraints added:** `solicitation_sent` and `solicitation_status='sent'` are constrained to
always agree (`(solicitation_status = 'sent') = solicitation_sent`); `solicitation_sent_at` must be
non-null whenever `solicitation_sent` is true; `send_claimed` status requires both `claimed_at` and
`claim_expires_at` to be set; `check_attempts >= 0`. "Sent rows cannot be selected for new sends" is
enforced practically by the due-work partial index excluding all terminal statuses (including `sent`)
outright, not by a table constraint (a `CHECK` can't express "excluded from a future SELECT").

**Indexes (4 requested, 3 created + 1 already covered):**
1. Due-work: `(workspace_id, marketplace_id, next_check_at)`, partial — `WHERE solicitation_status NOT
   IN (<5 terminal statuses>)`.
2. Status/reporting: `(workspace_id, solicitation_status)`.
3. Sent audit: `(workspace_id, solicitation_sent_at)`, partial — `WHERE solicitation_sent_at IS NOT
   NULL`.
4. Order lookup: already served by the unique constraint's own index (constraint #1 above) — a separate
   index on the identical column set would be a redundant duplicate, so none was added.

**RLS/security:** `SELECT`-only policy for `authenticated`, scoped to `workspace_id in (select
public.user_workspace_ids())` — the corrected pattern from migration 056 (no hardcoded test-email/plan
gate). **No `INSERT`/`UPDATE`/`DELETE` policy for `authenticated`** — intentionally more restrictive
than `background_jobs` (which allows a member-triggered manual insert for "Check Now"): nothing in this
workstream is user-triggered, so all writes come from server-side automation via the service-role key,
which bypasses RLS entirely regardless. No `SECURITY DEFINER` function created. No RPC created — schema
only, per instruction.

**PII:** no buyer name/address/phone/email column exists. `last_eligibility_response jsonb` is
documented as sanitized-only (action-name list, not raw payloads), plus a best-effort defensive `CHECK`
constraint rejecting a handful of obviously PII-shaped top-level JSON keys (`buyerName`, `buyerEmail`,
`buyerPhone`, `shippingAddress`, `BuyerInfo`, and PascalCase variants) as defense in depth — documented
as non-exhaustive; the application writing only sanitized data is the real enforcement point.

**Validation performed:** manual syntax review (balanced constraints/parens, valid Postgres `CHECK`/JSONB
`?` operator usage), and line-by-line cross-reference against 4 existing applied migrations'
create-table/RLS/trigger patterns (034 `background_jobs`, 051 `internal_payment_transaction_upload_batches`,
054 `internal_brahmastra_thresholds`, 056's corrected RLS pattern). **No automated SQL linter or local
Postgres instance exists in this repo** (no `supabase/config.toml`, no lint script) — this is the same
validation depth as every other migration in this session's history. `npx tsc --noEmit` run repo-wide —
pass (a schema-only change has no TS surface of its own; this confirms nothing else was inadvertently
touched). Confirmed additive-only: every statement is `CREATE ... IF NOT EXISTS` or `DROP POLICY/TRIGGER
IF EXISTS` immediately followed by re-create (the same idempotent pattern every other migration in this
repo uses) — no existing table is altered, no existing data touched. Rollback: a single `DROP TABLE
public.review_solicitation_orders CASCADE` cleanly removes the table, its indexes, constraints, policy,
and trigger — nothing else in the schema references this new table yet.

**Founder final-review pass (2026-07-12) — 2 corrections applied, migration not yet applied:**

1. **`updated_at`:** uses the existing, already-audited `public.fn_set_updated_at()` trigger function
   (the same one every other table in this repo uses) — no new function, no `SECURITY DEFINER`. Confirmed.
2. **Sent-state consistency:** confirmed the `(solicitation_status = 'sent') = solicitation_sent`
   constraint is a true biconditional — Postgres evaluates it as boolean-equals-boolean, so all 4 required
   directions hold: `sent=true` forces `status='sent'`, `status='sent'` forces `sent=true`, `sent=true`
   forces `solicitation_sent_at IS NOT NULL` (separate constraint), and an unsent row cannot have
   `status='sent'` (contrapositive of the same biconditional). Confirmed, no change needed.
3. **Due-work index — corrected.** Originally filtered only on non-terminal status; added explicit
   `solicitation_sent = false` (redundant given #2's constraint, but now correct even read in isolation)
   and `next_check_at IS NOT NULL` (excludes never-scheduled rows, which "due at time X" has no meaning
   for). Smallest possible correction — same file, not yet merged, so edited in place rather than adding
   a second migration.
4. **Claim fields:** confirmed `send_claimed` rows can freely set `claimed_at`/`claimed_by`/
   `claim_expires_at`, and the one constraint referencing them (`send_claimed` requires both timestamps
   set) does not block a future stale-claim recovery UPDATE (transitioning status away from
   `send_claimed` is unconstrained). No RPC added. Confirmed, no change needed.
5. **PII documentation — strengthened.** The JSONB check comment now explicitly enumerates the only 4
   things future application code may write to `last_eligibility_response` (eligible action names,
   sanitized status/reason, checked-at timestamp, non-sensitive Amazon error metadata) and explicitly
   states raw Orders/Solicitations API response bodies must never be stored there. The `CHECK` constraint
   itself is unchanged and remains explicitly documented as defensive-only, not an allowlist.

Re-ran `npx tsc --noEmit` after both corrections — pass (unchanged from before; this is a schema-only
file with no TS surface).

**Production migration: APPLIED (2026-07-12, founder-approved).**

- **Supabase project:** `okxfwcfxxrtmijmvztdq` (confirmed — same project CLAUDE.md and every prior
  session query has used). This project is confirmed **shared** with an unrelated hobby app
  ("Travel-tracker" — `tt_profiles`/`trips` tables visible in `list_tables`) — pre-existing, not a
  mixup, does not affect any esolz-app table.
- **Pre-apply checks:**
  - Migration 059 had **not** been applied yet — `review_solicitation_orders` was absent from
    `list_tables` before this run.
  - SQL applied is byte-identical to `master` commit `af37c47` (`git diff` against both the merge
    commit and the local working copy — zero diff).
  - **Migrations 001–058: schema confirmed correct, ledger has pre-existing gaps.** Every expected
    table exists live (spot-checked `workspaces`, `tracked_asins`, `internal_payment_transactions`,
    and `internal_brahmastra_thresholds` from migration 054 specifically). However, Supabase's
    `list_migrations` ledger only shows 26 tracked entries and is **missing entries for 001–033 and
    054** even though their tables demonstrably exist — a pre-existing bookkeeping gap (those were
    evidently applied via a path that didn't record migration history), **not** something this
    session introduced, and not a blocker since the live schema — not the ledger — is what matters
    for correctness. Flagging transparently per instruction rather than silently treating "confirmed."
  - Confirmed `public.user_workspace_ids()` and `public.fn_set_updated_at()` (the two functions 059
    depends on) both exist and match the expected definitions before applying.
- **Applied via Supabase MCP `apply_migration`, name `059_review_solicitation_orders`** — result: success.

**Post-apply read-only verification (all passed):**
- **Table exists:** `public.review_solicitation_orders`, confirmed via `information_schema.columns`.
- **All 22 columns present** with correct types/nullability/defaults, including every column the
  founder listed by name (`workspace_id`, `marketplace_id`, `amazon_order_id`, `solicitation_status`,
  `solicitation_sent`, `solicitation_sent_at`, `next_check_at`, `claimed_at`, `claimed_by`,
  `claim_expires_at`, `last_eligibility_response`, `created_at`, `updated_at`).
- **All 8 constraints present**, confirmed via `pg_constraint`: primary key, FK to `workspaces`, the
  `(workspace_id, marketplace_id, amazon_order_id)` unique constraint, the 12-status CHECK, the
  sent/status-agreement CHECK, the sent-timestamp CHECK, the `send_claimed` CHECK, `check_attempts >= 0`,
  and the defensive PII-key CHECK — all match the migration file exactly.
- **All 5 indexes present**, confirmed via `pg_indexes`: pkey, the unique identity index, the due-work
  partial index (confirmed its `WHERE` clause includes all 3 required predicates —
  `solicitation_sent = false`, `next_check_at IS NOT NULL`, and the non-terminal-status filter — exactly
  as corrected in the founder's review pass), the status/reporting index, and the sent-audit partial
  index.
- **Security:** `relrowsecurity = true` (RLS enabled). Exactly **one** policy exists —
  `review_solicitation_orders: internal select`, `FOR SELECT TO authenticated`, `USING (workspace_id IN
  (SELECT user_workspace_ids()))`. **No policy of any kind exists for `anon`** (anonymous access is
  denied by RLS default — no matching policy means no rows), and **no INSERT/UPDATE/DELETE policy exists
  for `authenticated`** (write-denied by the same default).
- **Trigger:** `trg_review_solicitation_orders_updated_at`, `BEFORE UPDATE`, calling the existing
  `fn_set_updated_at()` — confirmed via `pg_trigger`.

**Synthetic verification (service-role connection, non-PII, non-Amazon-format order id
`TEST-SYNTHETIC-VERIFY-0001`, workspace `55a321c9-…`):**
1. Inserted one row — succeeded.
2. Re-inserted the identical `(workspace_id, marketplace_id, amazon_order_id)` — **correctly rejected**:
   `23505 duplicate key value violates unique constraint "review_solicitation_orders_identity_uidx"`.
3. Simulated an authenticated user outside any workspace (`set_config('request.jwt.claims', ...)` with a
   random, non-existent `sub` UUID + `SET LOCAL ROLE authenticated`) and queried for the synthetic row —
   **0 rows visible**, confirming workspace isolation is real and enforced by RLS, not just declared.
4. Ran an `UPDATE` (touched `last_checked_at`) and confirmed `updated_at` advanced
   (`13:45:12.343995+00` → `13:45:25.285106+00`) — trigger confirmed live, not just present.
5. Deleted the synthetic row.
6. Confirmed `select count(*) from review_solicitation_orders` = **0** after cleanup.

**No Amazon API call was made at any point in this step. No customer communication occurred. Review
automation remains completely disabled — no route, cron, or job reads or writes this table yet.**

### §18 update (2026-07-12) — Dry-run catch-up foundation built (opened, not merged, not run live)

Branch `feat/review-request-dry-run-catchup` off latest `master` (post-PR #33). Builds the repository
layer, one-time catch-up script, and dry-run reporting from `REVIEW_REQUEST_AUTOMATION_SPEC.md` §4–§7.
**No POST/send capability, no daily cron, no protected sending route, no live mode, no migration
change.** ASIN checker, Ads, payments, replenishment, and Report Reuse Gate untouched. The live 30-day
catch-up was **not run** against production Amazon in this step — code only, tested against fakes.

**Files changed (5):**
- `src/lib/review-requests/policy.ts` (new) — pure, DB-free decision logic. Status model constants
  (`TERMINAL_STATUSES`, `PROTECTED_STATUSES` = `sent`/`send_claimed`, `DUE_CANDIDATE_STATUSES`),
  `classifyEligibilityOutcome()` (action present → `eligible_dry_run`; absent → `not_eligible_retryable`
  — **never** `too_early`/`already_solicited`/`expired`/`ineligible_terminal` from a GET-only signal,
  documented as a deliberate "do not invent Amazon eligibility reasons" choice), `classifySolicitationsError()`
  (always `failed_retryable` — a failed GET call is evidence about the call, not the order),
  `computeNextCheckAt()` (centralized retry-scheduling policy: terminal statuses and `eligible_dry_run`
  → `null`; `failed_retryable` → +24h; `too_early`/`not_eligible_retryable` → +3 days — conservative,
  no immediate/tight retry loop possible), `buildSanitizedEligibilityEvidence()` (strict allowlist
  return shape: `actionNames`, `checkedAt`, `sanitizedReason`, `amazonStatusCode`, `amazonErrorCode` —
  structurally cannot smuggle a raw payload or buyer field through, since there is no parameter for one).
- `src/lib/review-requests/repository.ts` (new) — DB operations only, all writes guarded (matching
  `reclaimStuckJob()`'s verify-after-write pattern from the ASIN checker):
  - `upsertDiscoveredOrder()` — only ever writes Amazon-sourced fields (`order_status`/`purchase_date`/
    `amazon_last_updated_at`) on an existing row; `solicitation_status`/`solicitation_sent`/
    `solicitation_sent_at`/`next_check_at`/claim fields/`check_attempts` are never in its UPDATE
    payload, which is what makes "never reset a terminal row" and "never overwrite sent audit fields"
    true by construction, not by a runtime check. A genuine 23505 insert race falls back to the
    existing row (mirrors `addOrRestoreTrackedAsin`'s established concurrent-duplicate handling).
  - `findDueCandidates()` — `solicitation_sent=false`, non-terminal/non-in-flight status, `next_check_at
    <= now`, deterministic ordering, respects the batch-size limit.
  - `claimForEligibilityCheck()` / `recordEligibilityResult()` — a claim/finalize pair: claim is a
    guarded UPDATE to `'checking'` matched on the row's expected prior status (0 rows affected = another
    caller already claimed it); finalize is guarded to only apply if the row is still `'checking'`.
    `recordEligibilityResult()` **throws** if asked to write `sent`/`send_claimed` — a hard guard against
    this dry-run code ever touching either protected status, independent of caller discipline.
- `src/lib/amazon/spapi-client.ts` (additive) — `listOrders()` gained an optional `nextToken` param for
  pagination (per the real Orders API v0 contract: a `NextToken` call carries no other filters). No
  other function changed.
- `scripts/review-requests-catchup.ts` (new) — orchestration. A testable `runCatchup()` core (dependency-
  injected: `listOrdersFn`/`getSolicitationFn`/`sleepFn`/`nowFn`) plus a thin `main()` CLI entrypoint that
  wires real dependencies (same lazy-admin + entrypoint-guard pattern as every other script this
  session). Hard-clamps the catch-up window to **30 days max** in code (`Math.min(..., 30)`) regardless
  of `REVIEW_REQUESTS_CATCHUP_DAYS` misconfiguration — the "no 120-day backfill" rule cannot be
  overridden by an env var. Paginates Orders API safely (bounded to 50 pages as a defensive ceiling).
  Throttles Solicitations GET calls at the configured `REVIEW_REQUESTS_RATE_LIMIT_MS` (default 1100ms),
  once per candidate checked. **Contains no Solicitations POST code path at all** — logs
  `would-send (dry-run only, no POST)` with a masked order id when a row reaches `eligible_dry_run`,
  never calls anything resembling a send. `REVIEW_REQUESTS_ENABLED`/`REVIEW_REQUESTS_DRY_RUN` have zero
  effect on this script's behavior (it warns if it finds `ENABLED=true`, since that expectation would be
  wrong for a script that structurally cannot send) — those flags only matter for a future PR that adds
  real sending. Dry-run report (Part D shape) includes every field the founder specified: fetch window,
  pages/orders/candidates counts, all 9 status-outcome buckets (5 of which — `tooEarly`,
  `expired`, `alreadySolicited`, `ineligibleTerminal` — are always 0 in this PR's output, since nothing
  in the decision logic ever produces them from GET-only evidence; documented as intentional, not a bug),
  sanitized API-error-by-code map, elapsed time, estimated API calls, and the unconditional
  `postAttempted: false` / `reviewRequestsSent: 0`.
- `.env.local.example` (docs) — documents the 6 `REVIEW_REQUESTS_*` env vars with the founder-specified
  defaults, with an explicit note that they have no effect on this particular script.
- `scripts/test-review-requests.ts` (new) — **20/20 passing**, covering all 16 requested items plus 4
  extra: 30-day clamp, pagination (2-page follow-through), duplicate upsert (both the simple-repeat case
  and a true simulated 23505 insert race), terminal-status preservation on upsert, sent-row protection on
  upsert, eligible/not-eligible classification, `eligible_dry_run` non-terminal, terminal-status-requires-
  evidence (direct repository call proves the schema/repository *can* reach `expired` given confident
  evidence, while the catch-up's own classifiers prove they never produce it), retry scheduling (future
  timestamp, ≥1h out), terminal-clears-`next_check_at` (all 5 terminal statuses), batch-size enforcement,
  rate-limit throttle (asserted call count and exact configured delay), PII-allowlist proof (adversarial
  input, exact-keys assertion), order-id masking, POST-function-does-not-exist (re-verified, same
  assertion style as the PR #31 probe test), protected-status write refusal, unconditional
  `postAttempted`/`reviewRequestsSent` zero-state, and concurrent double-claim safety (exactly one of two
  simultaneous claims succeeds; a second finalize attempt on an already-finalized row correctly fails).

**Checks run:** `npx tsc --noEmit` — pass. `npx eslint` on all 5 changed/new code files — pass, zero
warnings. Full regression: `test-track-asin.ts` 5/5, `test-stuck-job-reclaim.ts` 6/6,
`test-retry-or-fail-update.ts` 6/6, `test-review-automation-permission-probe.ts` 9/9,
`test-review-requests.ts` 20/20 — **46/46 total, all passing.**

**Explicitly not done in this PR (at code-review time):** the live catch-up had not yet been run against
production Amazon (code tested against fakes only). No daily cron. No protected sending route. No live
mode. No migration change. No Solicitations POST function anywhere in the codebase (re-verified by test).

### §18 update (2026-07-12) — Live 3-day sample run (founder-approved, 2 passes, both clean)

Founder approved a small live sample before merging PR #34: 3-day window (not 30), max 10 candidates,
GET-only. Settings explicitly confirmed before running: `REVIEW_REQUESTS_ENABLED=false`,
`REVIEW_REQUESTS_DRY_RUN=true`, `REVIEW_REQUESTS_MARKETPLACE_ID=A21TJRUUN4KGV`,
`REVIEW_REQUESTS_CATCHUP_DAYS=3`, `REVIEW_REQUESTS_BATCH_SIZE=10`, `REVIEW_REQUESTS_RATE_LIMIT_MS=1100`.

**Baseline (before run 1):** `review_solicitation_orders` was empty — 0 rows, 0 sent, no status
breakdown.

**Operational note (non-blocking, flagged for future 30-day-run planning):** run 1's shell command hit
the tool's 2-minute output-capture timeout before the underlying script finished; the script itself kept
running to completion in the background (unaffected, since it's a plain long-running Node process, not
killed by the parent shell exiting) and finished cleanly — verified by watching row counts stabilize and
by the founder confirming the reported PIDs had already exited by the time a manual `taskkill` was run.
**No data corruption or partial-write risk resulted** — the repository's guarded-write design means an
interrupted run simply leaves rows in their last-completed state, never a torn/partial write — but this
surfaced a real timing fact: **a 3-day/~420-order window's order-upsert phase alone took ~2m49s–~3m05s**
(sequential per-order Supabase round trips, by design, not a bug). A full 30-day window will contain
substantially more orders and should be expected to take proportionally longer — run 2, captured properly
end-to-end this time, reports `elapsedMs: 184606` (~3m05s) for the same 3-day window. This is important
context for deciding how (and whether, in one shot) to run the eventual real 30-day catch-up — flagged as
evidence for that future decision, not acted on here.

**Run 1 results (sanitized aggregates only — no order IDs, no raw responses, matches what the script
itself prints):**
- Orders: window = 3 days (respected — spot-checked `purchase_date` range against the DB, oldest order
  matched the 3-day cutoff, no order older than the window present).
- Database after run 1: 419 rows total, 0 with `solicitation_sent = true`, 0 duplicate
  `(workspace_id, marketplace_id, amazon_order_id)` groups.
- Eligibility: exactly 10 candidates checked (batch size respected) — all 10 → `not_eligible_retryable`
  (0 → `eligible_dry_run`, 0 → `failed_retryable`, 0 API errors). `last_eligibility_response` on all 10
  contains **exactly** the 5 allowlisted keys (`actionNames`, `checkedAt`, `sanitizedReason`,
  `amazonStatusCode`, `amazonErrorCode`) and nothing else — verified via `jsonb_object_keys` across every
  row with a non-null value.
- Throttle: 1100ms sleep applied before each Solicitations call as configured; the observed gap between
  consecutive `last_checked_at` timestamps (~1.9–2.5s) is larger than 1100ms because it also includes the
  real network/DB round-trip time for the call and the write-back, not because the throttle itself was
  wrong — the configured delay value was confirmed correct at the code level in this session's earlier
  unit tests (exact-value assertion).
- Absolute safety: `postAttempted: false`, `reviewRequestsSent: 0` (script's own report), 0 rows with
  `solicitation_sent = true` in the DB independently, no `createProductReviewAndSellerFeedbackSolicitation`
  function exists anywhere in the codebase (unchanged from PR #31/#34's verification).

**Run 2 (idempotency pass, same 3-day sample, run only after run 1 was confirmed clean) — full JSON
report** (this run was captured as a properly tracked background task from the start, avoiding run 1's
capture issue):
```json
{
  "fetchWindowDays": 3,
  "ordersApiPagesFetched": 6,
  "ordersReceived": 421,
  "ordersInserted": 3,
  "ordersUpdated": 418,
  "candidatesChecked": 10,
  "eligibleDryRun": 0,
  "notEligibleRetryable": 10,
  "tooEarly": 0, "expired": 0, "alreadySolicited": 0, "ineligibleTerminal": 0,
  "failedRetryable": 0, "failedTerminal": 0,
  "skippedTerminal": 0, "skippedAlreadySent": 0,
  "apiErrorsByCode": {},
  "elapsedMs": 184606,
  "estimatedApiCalls": 16,
  "postAttempted": false,
  "reviewRequestsSent": 0
}
```
- Database after run 2: **422 rows** (419 + 3 newly-appeared orders since run 1, minutes apart — expected,
  not a bug), 0 sent, **0 duplicate groups** (confirmed idempotent — re-upserting the same 419 orders
  updated them in place, created no duplicates).
- Status breakdown after run 2: `pending`=402, `not_eligible_retryable`=20 (the original 10 from run 1
  plus 10 *different* rows from run 2) — `sum(check_attempts)` across all rows = 20, and **0 rows have
  `check_attempts > 1`**, proving run 2 correctly selected 10 **new** due candidates rather than
  re-checking run 1's 10 rows (which had already been scheduled a ~3-day-out `next_check_at` and were
  correctly excluded from "due" selection on the same day). This is exactly the intended idempotent/
  scheduling behavior, not a coincidence.
- Terminal/sent fields: still 0 rows `sent`, still 0 rows in any terminal status — nothing in either run
  produced a terminal outcome (consistent with the documented "GET-only cannot confidently detect
  terminal conditions" design), so terminal-field protection was not separately exercised by *this* live
  run (already proven at the unit-test and migration-synthetic-test level in earlier steps).

**Conclusion: both passes clean, no bug found, nothing fixed.** No code change was made to PR #34 as a
result of this live test — the implementation behaved exactly as designed on real production data.

**PR:** #34 updated with this section (sanitized aggregates only — no order IDs, no raw API responses
committed). Still open, not merged, not deployed. No cron created. No env vars changed permanently
(only exported for the duration of each manual run). No credentials/scopes/tokens changed.

### §18 update (2026-07-14) — Daily forward workflow built (opened as PR, not merged, not run live)

**Product decision recorded:** the 3-day dry-run sample above remains sufficient for now — the 30-day
catch-up stays deferred, not run. Priority shifted to **daily forward automation**: EasyHOME receives
~100–150 orders/day and new eligible orders must not be missed while the 30-day backfill question stays
open. Built from latest `origin/master` (`eb3beaa`, PR #41's merge) on a new isolated branch
`feat/review-requests-daily-forward`. Live sending stays disabled by default in every environment.

**New/changed files:**
- `src/lib/amazon/spapi-client.ts` — added `createProductReviewAndSellerFeedbackSolicitation()`: the
  first POST/send function in this codebase (`POST /solicitations/v1/orders/{id}/solicitations/
  productReviewAndSellerFeedback`, no body — Amazon owns the message content). `{ok, statusCode,
  amazonErrorCode}` return shape, never throws, matches every other client call.
- `src/lib/review-requests/policy.ts` — added `classifySendOutcome(statusCode, amazonErrorCode)`: 429/5xx
  → `failed_retryable` (transient; re-verified via a fresh GET before any retry), non-429 4xx →
  `failed_terminal` (bounds retries on a request that will keep failing identically). Never infers
  `already_solicited` from an error code — same conservative discipline as the existing GET classifier.
- `src/lib/review-requests/repository.ts` — added the second guarded claim/finalize pair the migration
  059 comment block explicitly anticipated: `claimForSendAttempt(admin, id, fromStatus='eligible_dry_run',
  claimedBy, ...)` (guarded UPDATE, re-verifies `solicitation_sent=false` atomically at claim time —
  immediately before any POST is attempted) and `recordSendResult()` (guarded `send_claimed` → final
  status; the only function in the codebase that ever sets `solicitation_sent=true`/
  `solicitation_sent_at`). Both follow the exact verify-after-write / row-count-check pattern as the
  existing `claimForEligibilityCheck`/`recordEligibilityResult`.
- `src/lib/review-requests/daily-run.ts` (NEW) — `runDailyForward()`, the testable orchestration core.
  **Phase 1:** rolling-overlap order fetch (`REVIEW_REQUESTS_OVERLAP_DAYS`, default 3 days) +
  `upsertDiscoveredOrder` (idempotent — a failed/delayed run can never create a gap or a duplicate row).
  **Phase 2:** per due candidate, a *fresh* Solicitations GET (never a cached/reused signal, per the
  original spec's design) → eligible action present → records `eligible_dry_run` unconditionally, then
  — **only when both `REVIEW_REQUESTS_ENABLED=true` and `REVIEW_REQUESTS_DRY_RUN=false`** — attempts
  `claimForSendAttempt` → `createProductReviewAndSellerFeedbackSolicitation` POST →
  `recordSendResult`. One candidate throwing is caught, counted, and never aborts the rest of the batch.
  Report is sanitized aggregate counts only (fetch window, orders fetched/inserted/updated/duplicates
  prevented, candidates checked, eligible_dry_run/not_eligible_retryable/sent/failed counts, Amazon
  errors by safe code, duration, live-send-active flag) — no order ids, no PII, ever.
- `src/lib/review-requests/cron-auth.ts` (NEW) — pure `isValidCronBearer()` bearer-token check, no
  `server-only` import, extracted specifically so cron authentication is directly unit-testable (mirrors
  the existing `buy-box-status.ts` pure-extraction pattern).
- `src/app/api/review-requests/jobs/run/route.ts` (NEW) — protected `POST` worker route. Auth via the
  existing `resolveJobsAuth()` (background-worker secret header for cron/system calls, or an
  authenticated workspace session) — identical convention to `/api/asins/jobs/process-next`. Reads
  `REVIEW_REQUESTS_ENABLED`/`REVIEW_REQUESTS_DRY_RUN` at the call site; committed defaults
  (`false`/`true`) keep it dry-run-only everywhere until both are explicitly changed.
- `src/app/api/cron/review-requests/daily-run/route.ts` (NEW) — Vercel Cron `GET` entry point, mirrors
  `/api/cron/asins/process-product-snapshots/route.ts` byte-for-byte in structure: `CRON_SECRET` bearer
  check, then a single internal call to the protected worker route above using the background-worker
  secret header, with the same redirect-detection / content-type / JSON-body verification that fixed the
  2026-07-09 Vercel-SSO silent-no-op incident on the ASIN cron (see §16) — never trusts a redirected or
  non-JSON response as success.
- `vercel.json` — added **one new** cron entry: `{"path": "/api/cron/review-requests/daily-run",
  "schedule": "0 3 * * *"}` (once daily). The existing ASIN-checker cron entry and its 2-hour cadence are
  completely untouched.
- `.env.local.example` — added `REVIEW_REQUESTS_OVERLAP_DAYS=3`. All 6 pre-existing `REVIEW_REQUESTS_*`
  vars unchanged; `REVIEW_REQUESTS_ENABLED=false` / `REVIEW_REQUESTS_DRY_RUN=true` remain the committed
  defaults.
- `scripts/review-requests-daily.ts` (NEW) — CLI convenience wrapper around the same `runDailyForward()`
  core (manual/local runs only, not the production entry point). **Not executed against production in
  this task.**
- `scripts/test-review-requests-daily.ts` (NEW) — 13/13 passing: all 12 founder-requested cases (rolling
  3-day overlap is idempotent; dry-run never POSTs; live POST requires both
  `REVIEW_REQUESTS_ENABLED`/`REVIEW_REQUESTS_DRY_RUN` gates — all 4 combinations tested; an eligible GET
  action allows a POST; a missing action never POSTs, live-send active or not; an already-sent row is
  never re-selected/re-POSTed; two concurrent workers racing `claimForSendAttempt`/`recordSendResult`
  cannot both send; every terminal status is excluded from `findDueCandidates`; one candidate throwing
  never aborts the batch; the rate limiter is applied once per candidate checked; cron bearer-auth is
  enforced; a 150-order/day estimate stays inside the 280s route budget) plus a `classifySendOutcome`
  unit test.
- Two pre-existing tests updated for accuracy (their premise — "the send function does not exist in this
  codebase" — was correct scoped to those specific PRs, but is now stale for the codebase as a whole):
  `scripts/test-review-requests.ts` and `scripts/test-review-automation-permission-probe.ts` now assert
  the function exists on the SP-API client but is never referenced by that script specifically
  (`review-requests-catchup.ts` / `probe-review-automation-permissions.ts`, confirmed via a source-text
  scan, not just an export check).

**Checks:** `npx tsc --noEmit` clean. `npx eslint` clean on every changed/new file. `npm run build` clean
— both new routes (`/api/review-requests/jobs/run`, `/api/cron/review-requests/daily-run`) appear
correctly in the production route tree. Full regression **90/90** across every test suite in the repo
(13+10+8+6+9+13+20+6+5).

**Not done / explicitly deferred, per the task's own scope:** the 30-day catch-up was not run. Live
sending was not enabled anywhere — `REVIEW_REQUESTS_ENABLED`/`REVIEW_REQUESTS_DRY_RUN` remain at their
safe committed defaults in every environment; no review request was sent during this work. No live
supervised dry run of the new daily workflow was executed against production this round (recommended
next step, pending approval, before relying on the cron in production). No SP-API scope was found
missing — the existing Orders/Solicitations GET connection already proven live in the earlier §18 3-day
sample covers everything this workflow needs; the Solicitations POST itself has not yet been exercised
live (by design — that requires the founder to explicitly enable live mode first). No credentials/scopes
changed. Ads, payments, replenishment, the ASIN checker, ASIN UI, the Render ASIN cron, and the Report
Reuse Gate are all untouched — no file under any of those areas appears in this change.

### §18 update (2026-07-16) — PR #42 reviewed + merged; production promotion blocked

**Review (independent, not trust-the-PR-description):** re-ran everything myself in a worktree checkout
of the PR branch. Full regression **90/90** passing, `tsc --noEmit` clean, `eslint` clean, `npm run
build` clean with both new routes present in the route tree. Diff-stat confirmed scope: only
`review-requests/*`, `spapi-client.ts`, the 2 new routes, `vercel.json`, `.env.local.example`, and the 2
tracker docs — no Ads/payments/replenishment/ASIN checker/ASIN UI/Render ASIN cron/Report Reuse Gate
file appears. **Merged to `master` as `69afbbc`** (standard merge commit).

**Production promotion: blocked, not completed, founder decision = stop for now.**
`list_deployments` (Vercel MCP, which worked normally throughout) confirms production (`target:
"production"`) is still serving `eb3beaa` — one commit behind, from PR #41. A `READY` build for
`69afbbc` already exists (`dpl_13wA24MP76CUdxwEj85C5AMKjx8A`, auto-built off the `master` push) but its
`target` is `null` — never promoted/aliased to the public production alias. Because of this, the new
routes do not exist on production yet, so **Steps 2–4 of the deploy-and-verify task (env-safety check,
route checks, one supervised dry-run invocation) could not be attempted.**

Root cause of the block: no promote/alias tool exists in the available Vercel MCP toolset (only
list/read tools plus `deploy_to_vercel`, which builds an entirely new deployment from an uploaded file
tree rather than promoting an existing one); `get_project`/`get_deployment`/`web_fetch_vercel_url` all
failed consistently with `"MCP tool call requires approval"` (4 attempts, while `list_teams`/
`list_projects`/`list_deployments` worked fine every time); no `vercel` CLI or token exists in this
sandbox. A from-scratch `deploy_to_vercel` upload was deliberately not attempted as a workaround — with
`get_project` blocked, the project's real build/env settings could not be read first, so reconstructing
them by guesswork for a production deploy was judged too risky to do unilaterally. Asked the founder;
**decision: stop here for now**, do not attempt the risky from-scratch path.

**Nothing risky occurred:** no env var was changed anywhere (`REVIEW_REQUESTS_ENABLED`/`DRY_RUN`
untouched, still `false`/`true`), no Amazon API call was made, no review request was sent, no DB row was
written, no migration ran. The only production-adjacent actions this round were read-only Vercel list
calls plus the one GitHub merge (code only).

**Next step (needs the founder):** promote `dpl_13wA24MP76CUdxwEj85C5AMKjx8A` to production (`vercel
promote dpl_13wA24MP76CUdxwEj85C5AMKjx8A` from an authenticated machine, or the dashboard's "Promote to
Production" action). Once production is confirmed on `69afbbc` or newer, Steps 2–4 can proceed exactly
as scoped — still dry-run only, still no live sending.

### §18 update (2026-07-17) — Production verified live on `8ef0ecd`; first natural cron run observed, timed out mid-batch, one stuck row found

**Production promotion confirmed done (by the founder, outside this session).** `get_project`/
`get_deployment` (Vercel MCP) confirm `esolz-app.vercel.app` now serves `dpl_4u3RJr6YvrCW1V3iQjo8VTGyrRpM`,
commit `8ef0ecd80673357f8a38238d6f4857f9c6ed70ce` (`target: "production"`, `readyState: READY`). PR #43
(`8ef0ecd`, one commit past the `69afbbc` merge) is also live.

**Steps 2–4 (env-safety, route protection, code-level send-gate verification) completed from a new clean
worktree** (`C:\Vinay\amazon-seller-toolkit-review-verification`, branch `verify/review-automation-local`,
tracking `origin/master`; the dirty `intern/asins-page-work` checkout was never touched). Findings:
- Code-verified: live POST requires both `REVIEW_REQUESTS_ENABLED=true` and `REVIEW_REQUESTS_DRY_RUN=false`
  (`daily-run.ts`'s `liveSendActive` gate); unset/false defaults cannot send; the send function
  (`createProductReviewAndSellerFeedbackSolicitation`) is unreachable unless both gates pass; every
  eligibility decision comes from a fresh GET, never cached; a missing `productReviewAndSellerFeedback`
  action or a terminal/already-sent row cannot reach the send path; `claimForSendAttempt` is a guarded
  atomic claim.
- `vercel env ls production` (names only, no values pulled): **none of the 6 `REVIEW_REQUESTS_*` vars are
  set in production** — every one runs on its safe committed default. `CRON_SECRET`,
  `BACKGROUND_WORKER_SECRET`, `APP_BASE_URL` all confirmed present.
- Route protection confirmed live: unauthenticated `GET /api/cron/review-requests/daily-run` → 401,
  unauthenticated `POST /api/review-requests/jobs/run` → 401, `GET` on that same route → 405.

**Manual supervised invocation attempted, then deliberately abandoned in favor of the natural cron.**
Pulling `CRON_SECRET` to fire one invocation manually was blocked by the local Claude Code auto-mode
permission classifier (flagged as secret-inspection) partway through diagnosing an extraction bug — no
secret value was ever printed or persisted, and the temp env file was deleted both times it was pulled.
Rather than change any permission rule (explicitly forbidden), the founder chose to wait for Vercel's own
`0 3 * * *` cron to fire naturally and verify that instead.

**A one-time scheduled check was created to verify the natural run automatically; it failed to run at
all** — the scheduled session (`review-requests-natural-cron-verify`) started at 2026-07-17T05:14:14Z (over
2h after its target time, consistent with "app was closed, ran on next launch") but crashed immediately
with `API Error: Unable to connect to API (ENOTFOUND)` before making a single tool call. Not a permission
block — a network/API connectivity failure. Verification was then performed directly in this session
instead, using the same read-only method (Vercel runtime logs + read-only Supabase queries), per fallback
instruction.

**The natural cron DID fire, on schedule, on the correct (`8ef0ecd`) production deployment — but did not
complete.** Vercel runtime logs show, at `2026-07-17T03:01:06Z` on `dpl_4u3RJr6YvrCW1V3iQjo8VTGyrRpM`:
`POST /api/review-requests/jobs/run` → **504**, `Vercel Runtime Timeout Error: Task timed out after 280
seconds`; `GET /api/cron/review-requests/daily-run` → **502**, body
`{"ok":false,"reason":"This operation was aborted"}` (the cron route's own internal-call abort, exactly the
behavior documented in that route's code comment for this failure mode). **Discrepancy honestly noted, not
resolved:** Supabase evidence (below) shows real write activity continuing through `03:05:46–03:05:47Z`,
about 4.5 minutes after the logged timeout timestamp — most likely Vercel's error-aggregation timestamp
lagging the true kill moment, but not confirmed with certainty; the DB timestamps are treated as
authoritative since they are first-party and directly queried.

**Read-only Supabase diff against the pre-run baseline** (`review_solicitation_orders`, workspace
`55a321c9-…`, marketplace `A21TJRUUN4KGV`; baseline: 422 rows, 0 sent, 402 `pending`, 20
`not_eligible_retryable`, last activity `2026-07-12 14:44:38Z`, from the earlier manual 3-day sample —
this was genuinely the first natural run of this code in production):
- **463 new orders discovered and inserted** (Phase 1, rolling 3-day window fetch), **20 existing orders
  re-touched** (metadata refresh only, no solicitation fields changed — matches `upsertDiscoveredOrder`'s
  guarantee).
- **21 candidates claimed for an eligibility check; 20 completed** (`18 → not_eligible_retryable`, `2 →
  eligible_dry_run` — 2 genuinely eligible orders, correctly recorded dry-run-only, never sent). **1 row is
  now stuck in `checking`** — claimed but never finalized before the function was killed. This is a real,
  new finding: `claimForEligibilityCheck` has no `claim_expires_at`/TTL or reclaim job (unlike the later
  send-claim, which does), so this row is permanently excluded from `findDueCandidates()` (which excludes
  `checking` by design) until someone manually resets it or a reclaim mechanism is added. **Not fixed here**
  — would be a DB write, out of scope for a read-only verification task.
- **0 duplicate `(workspace_id, marketplace_id, amazon_order_id)` groups** (also structurally guaranteed by
  the unique constraint, empirically confirmed).
- **0 rows with `solicitation_sent = true`** (unchanged from baseline) — **0 POST attempts, 0 review
  requests sent**, matching the code+env analysis above.
- **0 Amazon error codes** among the 20 finalized checks (`last_error_code` null on all 20) — all 20 were
  clean, successful Solicitations GET calls.
- **PII allowlist check: PASS.** `last_eligibility_response` on all 20 touched rows contains exactly the 5
  approved keys (`actionNames`, `checkedAt`, `sanitizedReason`, `amazonStatusCode`, `amazonErrorCode`) —
  keys only inspected, no row content printed anywhere in this verification.
- Re-confirmed post-run: `REVIEW_REQUESTS_*` vars still absent from production — live sending remained
  structurally impossible throughout.

**Root cause of the timeout (assessment, not yet fixed):** this was a cold-start backlog spike, not a
steady-state failure — the entire pre-existing 402-row `pending` pool plus 463 newly-discovered orders all
became due simultaneously because no natural run had ever executed this code before. Combined with the
default `REVIEW_REQUESTS_BATCH_SIZE=300`, the sequential per-order Phase 1 upsert (previously measured at
~3 minutes for a 3-day/~420-order window), and the 1100ms-rate-limited sequential Phase 2 GET loop, the
full workflow cannot complete inside Vercel's 280s serverless ceiling on a backlogged first run.

**Two real findings need a founder decision before this cron can be relied on unattended:**
1. The 1 stuck `checking` row needs either a one-off manual fix or, better, a code-level stale-claim
   reclaim (mirroring `claimForSendAttempt`'s `claim_expires_at` pattern, or the ASIN checker's
   `reclaimStuckJob()`/`cleanupStuckJobs()`). Neither was attempted here (would require a DB write or a code
   change, both out of scope for this read-only task).
2. The backlog has not been cleared — **845 rows remain `pending`** after this run. The same timeout risk
   is likely to recur on the next natural cycle (`2026-07-18T03:00Z`) unless batch size, phasing
   (splitting order-fetch from eligibility-check into separate invocations), or the timeout budget is
   revisited. Not changed here — needs explicit approval, same as every other change to this workstream.

**Confirmed NOT done this session:** no `CRON_SECRET`/`BACKGROUND_WORKER_SECRET` value inspected, printed,
or logged; no Bash/Claude Code permission rule changed; no environment variable changed; no route invoked
manually; no live sending enabled; no 30-day catch-up run; no database row written, updated, or deleted;
the dirty `intern/asins-page-work` checkout was never touched.

**Next step (needs the founder):** decide how to handle the stuck `checking` row and the timeout/backlog
risk before the next natural cycle. This update (tracker + `WORK_DONE_SUMMARY.md`) is being opened as a
docs-only PR from the clean worktree, not merged without approval.

### §18 update (2026-07-17, later same day) — PR #44 merged; worker split into ingestion + bounded eligibility processor, opened as a PR

**PR #44 (the natural-cron-run findings above) merged** to `master` as `abb3ab4` (standard merge commit).
Founder approved this exact architecture direction: keep the stuck `checking` row untouched (recovered
through code, not manual SQL), fix the timeout/stale-claim behavior properly before the next natural cycle
(2026-07-18T03:00Z), and defer the Pincode Checker work.

**New clean worktree:** `C:\Vinay\amazon-seller-toolkit-review-worker-fix`, branch
`fix/review-request-worker-timeout`, created from latest `origin/master` (`abb3ab4`). The dirty
`intern/asins-page-work` checkout and the `review-verification` worktree were never touched. Ads,
payments, replenishment, ASIN checker, ASIN UI, Report Reuse Gate, and Amazon auth/tokens are all
untouched by this change — diff scope is `review-requests/*`, the two new/changed route trees, `vercel.json`,
`.env.local.example`, and this tracker + `WORK_DONE_SUMMARY.md`.

**Root cause of the 280s timeout, confirmed by direct calculation:** the former combined worker's default
`REVIEW_REQUESTS_BATCH_SIZE=300` at the `REVIEW_REQUESTS_RATE_LIMIT_MS=1100` rate limit is
`300 × 1100ms = 330s` of *mandatory* sequential throttling alone — already past Vercel's 280s function
ceiling before a single GET call or DB write. The combined workflow (order ingestion + eligibility
checking in one invocation) made this worse by also running the multi-minute Phase 1 order-fetch first.
This was not a fluke of the first backlogged run; it was structurally guaranteed to time out at anything
close to the old default batch size.

**Architecture: split into two independently-scheduled, independently-bounded phases** (former combined
`daily-run.ts` and its 2 routes deleted, not deprecated-in-place — no cron references the old combined
workflow anymore):

1. **Daily order ingestion** (`src/lib/review-requests/order-ingestion.ts`, `runOrderIngestion()`) —
   rolling 3-day Orders API fetch + idempotent upsert only, unchanged logic from the former Phase 1. Never
   claims, checks eligibility, or sends — structurally cannot (its deps type has no
   Solicitations-GET/POST parameter at all). Cron: `GET /api/cron/review-requests/daily-ingest`,
   `0 3 * * *` (once daily, unchanged cadence). Worker: `POST /api/review-requests/jobs/ingest`.
2. **Bounded eligibility processor** (`src/lib/review-requests/eligibility-processor.ts`,
   `runEligibilityProcessing()`) — the former Phase 2 logic (fresh GET as the only eligibility source of
   truth, 1100ms rate limiter, guarded claim/finalize, live-send gated identically to before), now with two
   new safety mechanisms:
   - **Runtime budget** (`REVIEW_REQUESTS_RUNTIME_BUDGET_MS`, default 220,000ms): checked *before* claiming
     each new candidate, never mid-candidate — once tripped, the loop stops claiming, finishes finalizing
     whichever candidate is already claimed, and returns HTTP 200 with an accurate partial-run summary
     (`candidatesSelected`, `candidatesCompleted`, `remaining`, `stoppedDueToRuntimeBudget`, `durationMs`).
     Never depends on Vercel force-killing the function.
   - **Stale `checking` claim reclaim** (`repository.ts#reclaimStaleCheckingClaims`, new): runs first, before
     selecting new candidates, every invocation. Recovers a row a prior run claimed but never finalized
     (runtime-budget stop or hard platform kill) back to `pending` (a valid, always-safe
     `DUE_CANDIDATE_STATUS`) with `next_check_at` reset to now. Uses the *existing* `updated_at` column —
     reliably bumped by the DB's own `trg_review_solicitation_orders_updated_at` trigger on the exact
     UPDATE `claimForEligibilityCheck()` performs — **no migration added**, per instruction, since the
     existing schema already supports this. Guarded to match only `solicitation_status='checking' AND
     updated_at < staleBeforeIso` (default TTL 15 min via `REVIEW_REQUESTS_STALE_CLAIM_TTL_MINUTES`) — a
     fresh/active claim is never touched, and this scope never overlaps `send_claimed` (a fully separate
     status/claim pair), so reclaim cannot interfere with an in-flight send claim or cause a duplicate send.
   Default batch size lowered `300 → 120` (`REVIEW_REQUESTS_BATCH_SIZE`, same env var, repurposed — it now
   only controls the eligibility processor, since ingestion has no candidate-batch concept). Cron:
   `GET /api/cron/review-requests/process-eligibility`, `0 */4 * * *` (every 4 hours, new). Worker:
   `POST /api/review-requests/jobs/process-eligibility`.
3. **Shared cron-relay helper** (`src/lib/review-requests/cron-relay.ts`, new) — the
   CRON_SECRET-check-then-relay-with-redirect/content-type/JSON verification logic (previously duplicated
   inline in the one combined cron route) extracted once, used by both new cron routes, per this repo's
   "reuse before rewrite" standing rule (sec17).

**The currently-stuck `checking` row was NOT touched manually.** It will be recovered by
`reclaimStaleCheckingClaims()` the first time the new `process-eligibility` cron runs after this deploys
(its `updated_at` is already `2026-07-17T03:0x:xxZ`, already well past any reasonable TTL by the next
cycle) — exactly the "recovered through code, not manual SQL" requirement.

**Capacity, proved by calculation and asserted in tests** (see
`scripts/test-review-requests-eligibility-processor.ts`, test 13): batch 120 × 1100ms = ~132s of mandatory
throttling, comfortably inside the 220s internal budget (leaves ~88s for GET/DB overhead) and comfortably
inside Vercel's 280s hard ceiling. 6 runs/day (every 4h) × 120 = **720 candidates/day of capacity**,
against an expected 100-150 new orders/day — enough headroom for the existing ~845-row `pending` backlog to
decline over time instead of growing, even accounting for the runtime budget occasionally cutting a run
short.

**Safety — unchanged, re-verified:** committed defaults remain `REVIEW_REQUESTS_ENABLED=false` /
`REVIEW_REQUESTS_DRY_RUN=true` (`.env.local.example`, unchanged values, only the batch-size default and
2 new budget/TTL vars added). No solicitation POST is reachable in dry-run — same
`liveSendEnabled && !dryRun` gate as before, now guarding `runEligibilityProcessing()` instead of
`runDailyForward()`. No live sending enabled, no 30-day catch-up run or referenced, no production
environment value changed, no manual production invocation, no historical row mutated, no order
ID/buyer info printed anywhere (same masking/allowlist discipline as before), no secret printed.

**Tests: 95/95 passing** across all 10 suites in the repo (8 pre-existing + 2 new —
`test-review-requests-ingestion.ts` 3/3, `test-review-requests-eligibility-processor.ts` 15/15, covering
all 13 required cases: ingestion/processing separation, batch cap, runtime-budget graceful stop, accurate
partial-run counts, stale-claim reclaim, fresh-claim non-reclaim, reclaim-cannot-duplicate-send, dry-run
never POSTs, terminal/already-sent excluded, one-failure-doesn't-abort, cron auth enforced,
every-4-hours capacity, and all pre-existing coverage ported/still passing). `npx tsc --noEmit` clean,
`eslint` clean on every changed/new file, `npm run build` clean — new route tree confirmed
(`/api/cron/review-requests/daily-ingest`, `/api/cron/review-requests/process-eligibility`,
`/api/review-requests/jobs/ingest`, `/api/review-requests/jobs/process-eligibility`), old combined routes
confirmed absent from the build output.

**Opened as a PR from `fix/review-request-worker-timeout`, not merged, not deployed.**

**Next step (needs the founder):** review and approve; once merged, needs a real production deploy +
promotion (the same manual step every prior PR in this workstream has needed) before the split cron
actually replaces the old one in production — until then, production continues running whatever was last
promoted (`8ef0ecd`, the old combined-workflow cron, still safely dry-run). After promotion, the very next
`process-eligibility` cycle (within 4h) should recover the stuck row via reclaim — worth a quick read-only
check afterward, same pattern as this session.

### §18 update (2026-07-17, later still) — PR #45 amended: 3 reliability/reporting gaps closed before merge

**PR #45 not merged.** Founder approved the split architecture in principle but flagged three gaps found
during review, all fixed in place on the same branch (`fix/review-request-worker-timeout`) — no second
branch or PR created, per instruction.

**Gap 1 — ingestion was still sequential and close to the platform limit.** The natural production run did
483 order upserts (Phase 1) and only 20 eligibility checks (Phase 2) before the 280s kill; eligibility
throttling alone only accounted for ~22s, so the sequential upsert loop was consuming most of the runtime
even after the split. A normal 3-day/100-150-orders-per-day window can still be 300-450 orders — fast
enough throughput needed to be the primary fix, not just a runtime guard.
- `runOrderIngestion()` now processes upserts in bounded chunks of `REVIEW_REQUESTS_INGEST_CONCURRENCY`
  (default 8) via a small `processInBoundedChunks()` helper — never a single unbounded `Promise.all` over
  the whole page. `upsertDiscoveredOrder()` itself is unchanged (idempotency, solicitation-progress
  preservation, and the rolling 3-day overlap are all untouched).
- One failed upsert is caught, counted in a new `ordersFailed` field, and never aborts the run or logs an
  order id — same "one failure doesn't abort the batch" discipline as the eligibility processor.
- A new internal runtime guard (`REVIEW_REQUESTS_INGEST_RUNTIME_BUDGET_MS`, default 220,000ms), checked
  before fetching each new page and before each concurrency chunk (never mid-chunk), stops the run
  gracefully rather than depending on a platform kill. On a partial stop: returns HTTP 200,
  `paginationComplete=false`, `pagesCompleted`/`ordersCompleted` report exactly how far it got, and a new
  `partialIngestionNote` string explains — since every run restarts pagination from page 1 with no
  persisted cursor — that a *recurring* partial stop could repeatedly under-serve tail pages, and should be
  investigated rather than ignored. **Deliberately did not add a persisted pagination cursor** — that is
  real added complexity/risk for a problem bounded concurrency should already make rare; per instruction,
  reporting honestly when the rare partial case happens is preferred over an unsafe partial-ingestion
  design.
- Proven, not assumed: a new test (`test-review-requests-ingestion.ts`) runs 483 synthetic orders through
  the real chunking logic with an instrumented fake DB layer and asserts both full completion
  (`ordersCompleted === 483`, `paginationComplete === true`) and that observed simultaneous DB calls never
  exceeded the configured concurrency of 8.

**Gap 2 — `candidatesCompleted` was incremented too early.** It previously incremented immediately after
the Solicitations GET succeeded, before the DB finalize write (`recordEligibilityResult`/
`recordSendResult`) was confirmed applied — so a GET that succeeded but whose DB write then failed or threw
was still counted as "completed," even though the row was left stuck in `checking`.
- Redefined precisely: a candidate counts as completed only when its claim has been resolved out of
  `checking` AND the finalize write is confirmed applied (`recordEligibilityResult`/`recordSendResult`
  returning `true`). Every finalize call site now checks its own return value before incrementing.
  Exception paths and lost-claim races were already correctly excluded (unchanged).
- New test: GET succeeds, the DB finalize write is forced to fail (via a scoped fake-admin failure
  injector), and confirms `candidatesCompleted` stays `0`, the row remains in `checking`, and
  `reclaimStaleCheckingClaims()` still recovers it later — proving the "not completed" case is not a data
  black hole, just correctly deferred to the existing reclaim path.
- Same correction applied to the `sent` counter for consistency (it also now only counts once
  `recordSendResult` confirms the write applied) — this is a live-send-path-only code path, unreachable
  under committed defaults, but was carrying the identical bug.

**Gap 3 — `remaining` was ambiguous.** Renamed to `selectedCandidatesRemaining` (this batch's selected-minus-
completed only — never the total DB backlog). Added an optional, genuinely cheap `dueBacklogRemaining`
field: `repository.ts#countDueCandidates()`, an index-only `COUNT` (same filter shape and same partial
index, `review_solicitation_orders_due_idx`, as `findDueCandidates()`) called once at the end of every
eligibility-processor run — cheap enough to always include, and gives an honest read on whether the backlog
is actually declining over time, which `selectedCandidatesRemaining` alone cannot answer.

**Tests: 104/104 passing** across all 10 suites (8 pre-existing unchanged + 2 updated in place —
`test-review-requests-ingestion.ts` grew 3→10 tests, `test-review-requests-eligibility-processor.ts` grew
15→17 tests). `npx tsc --noEmit` clean, `eslint` clean on every changed file, `npm run build` clean — all 4
split routes still present in the route tree.

**Still true, unchanged by this amendment:** live sending remains disabled by committed default
(`REVIEW_REQUESTS_ENABLED=false` / `REVIEW_REQUESTS_DRY_RUN=true`); no production environment value
changed; no manual production invocation; the stuck `checking` row still not touched manually (still
recovered only through `reclaimStaleCheckingClaims()` on the first real `process-eligibility` run after
deploy); no 30-day catch-up run or referenced; Pincode Checker work not resumed; Ads, payments,
replenishment, ASIN checker, ASIN UI, Report Reuse Gate, and Amazon auth/tokens all untouched; the dirty
`intern/asins-page-work` checkout and the `review-verification` worktree both untouched; `git add .` not
used anywhere in this session.

**PR #45 description updated to reflect all of the above. Still not merged, not deployed.**

**Next step (needs the founder):** review the amended PR #45; once merged, still needs the same manual
production deploy + promotion step as before.

---

## 19. ASIN Page Live-Data Diagnosis (2026-07-12)

**Scope: inspection only, no code/cron/Render/Vercel changes, no SQL mutations.** Triggered by a live
screenshot showing confusing/empty values on `/dashboard/asins` (My Products tab) despite the ASIN
cron/stuck-job fixes from §16 being verified. Builds on a prior static-code-only audit,
`ASIN_PAGE_DATA_AUDIT.md` (found in the intern's local checkout at `amazon-seller-toolkit-clean-sync`,
read-only per the CLAUDE.md "do not touch ASIN UI files" rule — not committed anywhere).

**Audit validity check (important):** the intern's local working tree at `amazon-seller-toolkit-clean-sync`
has uncommitted edits to these exact files, but they are **cosmetic only** — a dev-only mock-mode toggle
(`getMockAmazonListingsResponse`, gated behind `NODE_ENV !== 'production'`) plus matching UI wiring. The
actual price/BSR/Buy Box/availability/deal-tag computation logic is **byte-identical** to `origin/master`
(confirmed via `git diff origin/master` — 0 diff on `catalog.ts`/`pricing.ts`, and the `listings/route.ts`
diff is exactly the 13-line mock-mode block). The remote `intern/asins-page-work` branch has **zero commits
ahead of master** — it's a stale pointer, never pushed with real changes. **Conclusion: what's live in
production is what's described below**, and the prior audit's findings (which read the same, functionally-
unchanged logic) are corroborated, not superseded.

### Column-by-column

**Price**
- Current source: `asin_snapshots.price`, coalesced as `snapshots.find(s => s.price !== null)` — the most
  recent snapshot that actually has a price, not simply the latest snapshot (`listings/route.ts:212,225`).
- Why blank/confusing: genuinely correct behavior when blank — "—" means no Pricing call has **ever**
  succeeded for that ASIN, not that the latest check merely failed. When a price **is** shown from an old
  snapshot, the coalescing is working correctly (verified live — see below).
- Missing in DB or display logic: **Missing in DB** (Pricing API rate-limited) when blank; when a stale
  price shows, it's real historical data, correctly surfaced.
- Seller-friendly replacement: keep the value + `last_successful_price_checked_at` sub-line (already
  exists in the API response, `listings/route.ts:233`) more prominently in the UI — the mechanism is sound,
  the labeling ("Pricing rate-limited") could be softer ("Price last confirmed {date}; latest check was
  throttled by Amazon").
- Fix priority: **Low** — this column is trustworthy as designed.

**BSR**
- Current source: `asin_snapshots.bsr`, coalesced the same way as price (`bsrSnapshot`,
  `listings/route.ts:213,226`), from SP-API Catalog Items (`getCatalogItemForAsin`, independent of Pricing).
- Why blank/confusing: for most sampled products, BSR is **not** blank — it refreshes successfully every
  cycle even while Pricing is rate-limited (see live sample below), which is correct/expected since
  Catalog and Pricing are separate SP-API calls with separate rate limits. A small subset (2 of 10 sampled)
  have `bsr = null` on every recorded check going back at least a week — a genuine, per-ASIN Catalog lookup
  failure, not a rate-limit artifact.
- Missing in DB or display logic: **Missing in DB**, but only for a minority of ASINs; most have real,
  frequently-refreshed BSR.
- Seller-friendly replacement: "BSR unavailable from Catalog source" is accurate for the affected minority;
  no change needed for the majority where BSR is actually populated and fresh.
- Fix priority: **Low** for the general mechanism; **Medium** to investigate why a specific subset of ASINs
  never gets a Catalog match (out of scope for this inspection — would need per-ASIN SP-API Catalog
  response inspection).

**Buy Box**
- Current source: `asin_snapshots.buy_box_status` / `buy_box_owner`, coalesced via `pricingSnapshot =
  snapshots.find(s => s.price !== null || s.buy_box_owner !== null || s.buy_box_status !== null ||
  s.availability_score !== null)` (`listings/route.ts:214-219,227-228`).
- Why blank/confusing: **this is a real, previously-undocumented bug.** When Pricing is rate-limited,
  `process-next/route.ts:312` writes `buyBoxStatus = offersResult?.buy_box_status ?? 'unknown'` — a
  **non-null placeholder string**, not `null`. Because the coalescing search looks for the most recent
  **non-null** value, and `'unknown'` is non-null, every rate-limited check **overwrites and permanently
  hides** any genuine prior Buy Box status (`'won'`/`'lost'`) for that ASIN — unlike Price, which correctly
  stays `null` on a rate-limited attempt and lets the coalescing fall through to an older real value. Live
  verification: one sampled ASIN's most recent **30 consecutive snapshots** (2026-07-05 through 2026-07-11,
  a full week) are **all** `buy_box_status: "unknown"` with `scrape_status: partial_pricing_rate_limited` —
  Pricing has been rate-limited on every single check for at least a week straight for this ASIN.
- Missing in DB or display logic: **Both** — the underlying genuine value (if it ever existed) is masked in
  the DB by the `'unknown'` placeholder, and the display logic trusts that placeholder as if it were real
  data.
- Seller-friendly replacement: change the write path (`process-next/route.ts:312`) to write `null` instead
  of `'unknown'` when Pricing is skipped/rate-limited, so the same coalescing logic that already protects
  Price protects Buy Box too. Until fixed, relabel "Buy Box seller unknown" to something that doesn't imply
  a fresh check happened, e.g. "Buy Box not recently confirmed (Pricing throttled)".
- Fix priority: **High** — this is a real data-hiding bug, not just a labeling problem, and the fix is small
  and low-risk (change one fallback value from a string to `null`).

**Availability**
- Current source: `asin_snapshots.availability_score`, computed by `availabilityScoreFor(buyBoxStatus)`
  (`process-next/route.ts:86-91`): `won`/`lost` → 100, `no_buybox` → 0, `unknown`/`partial_success` → 50,
  else `null`. Same coalescing bug as Buy Box (same `pricingSnapshot` lookup, same non-null `'unknown'`
  placeholder feeding into a non-null score of 50).
- Why blank/confusing: "Availability 50%" does not mean "50% in stock" or any real stock/delivery signal —
  it means "Buy Box status came back ambiguous or defaulted to unknown," which per the bug above happens on
  **every** rate-limited check, not just genuinely ambiguous ones. It looks like a precise, real metric and
  isn't one.
- Missing in DB or display logic: **Display/semantic** — a value is present, but it doesn't mean what its
  presentation implies. Same underlying masking issue as Buy Box.
- Seller-friendly replacement: **remove the percentage entirely.** It has no relationship to real
  stock/offer/pincode availability (a genuine, disconnected data source — `pincode_checks` — exists but
  isn't joined here). Replace with a plain status word ("Buy Box: Ours / Competitor / No Buy Box / Not
  recently checked") once the Buy Box masking bug above is fixed.
- Fix priority: **High** for hiding the percentage (quick UI change, stops an actively misleading number);
  **Medium** for wiring in a real availability signal later (redesign-scope, not urgent).

**Deal Tag**
- Current source: none — hardcoded literal string `"Deal checker not implemented yet"`
  (`listings/route.ts:242`).
- Why blank/confusing: it's not blank, it's an honest placeholder — no bug, working as labeled.
- Missing in DB or display logic: **Feature doesn't exist.** No deal/coupon detection code path exists
  anywhere (confirmed in a prior session: "Amazon deal/coupon badges are NOT exposed by SP-API" per
  CLAUDE.md's known-state notes).
- Seller-friendly replacement: hide the column/badge entirely rather than showing a "not implemented"
  message on every single row — it adds visual noise for a feature that doesn't exist yet.
- Fix priority: **Low** (cosmetic — hide it), but easy and worth doing alongside the Buy Box/Availability
  fixes above since it's a one-line UI change.

### Answers to the specific questions

**1. Is "Cron not configured" wrong? Yes — confirmed wrong, and confirmed to be firing right now.**
The message comes from `listings/route.ts:289-295`:
```
if (checkerSummary.processing > 0) return 'Processing active'
if (checkerSummary.queueDueNow > 0) return 'Cron not configured — start processor to clear queue'
...
```
This is a **snapshot-in-time heuristic**, not a real cron-health check: it fires whenever nothing is
`status='running'` at the exact instant the page loads **and** there's any backlog due. Both Vercel Cron
(2h) and Render Cron (4h) are confirmed configured and healthy (§16 D.10, verified across 3+ clean cycles
this session) — but each only runs for a few seconds every 2–4 hours, so `processing=0` is true the vast
majority of the time by design, not because no cron exists. Live-verified right now: `status='running'`
count = **0**, `queued` = 451, all 451 with `run_after <= now()` (`queueDueNow = 451`) — this combination
guarantees the message fires continuously given current throughput (queue backlog grows faster than the
existing cron cadence drains it — the same known R11.2b throughput gap already tracked in §16, not a new
issue). **The message should be removed or rewritten** to reflect actual queue depth/age rather than
inferring cron existence from a point-in-time `processing` count.

**2. Are rate-limited rows overwriting/hiding older successful values?**
**Split answer: no for Price, yes for Buy Box and Availability.** Price correctly stays `null` on a
rate-limited attempt, so the "most recent non-null" coalescing correctly falls back to an older real price
— verified live (a sampled ASIN shows a real ₹209.00 price from 2026-06-23 surfacing correctly through 19
days of subsequent rate-limited checks). Buy Box status and Availability score are **not** null on a
rate-limited attempt — they get a placeholder (`'unknown'`, `50`) that the same coalescing logic treats as
genuine, non-null data, so they **do** overwrite/hide any older real value. This is the single highest-value
finding of this inspection (see "Buy Box" column above).

**3. What exact backend data exists for the first 10 visible products?** (My Products tab, ordered by
`item_name` ascending, matching the page's actual query — ASIN identifiers omitted here per the
aggregate-only reporting convention, product names are business data not PII/secrets so kept for context):
All 10 have `scrape_status = 'partial_pricing_rate_limited'` on their latest check. **Price:** 3 of 10 show
a real (stale, 3–19 days old) price via correct coalescing; 7 of 10 have never had a successful price.
**BSR:** 8 of 10 have real, frequently-refreshed BSR values (changing check-to-check, confirming Catalog is
genuinely working); 2 of 10 have never had a successful Catalog match. **Buy Box/Availability:** all 10
show `buy_box_status: "unknown"` / `availability_score: 50` — per finding above, this is the masking bug,
not a genuine "no data" state for all of them. **Queue status:** 9 of 10 have a `queued` job waiting for
its next scheduled attempt; 1 of 10 is in a permanent `failed` state (`last_error_safe: "stale processing
reset"` — very likely a casualty of the pre-PR#24/#26 stuck-job bug from earlier §16 work, now correctly
terminal but never automatically retried again). Workspace-wide: **76 of 482** `my_product` background job
rows (≈16%) are in this permanent `failed` state — a residual cleanup item, not a new bug, but worth
tracking since none of these 76 products will ever refresh again without a manual re-enqueue path.

**4. What should be fixed before UI redesign?**
1. The Buy Box/Availability masking bug (write `null` instead of `'unknown'` on rate-limited attempts) —
   this is a **data correctness** bug, not a cosmetic one; redesigning the UI on top of masked data would
   just make the wrong numbers look nicer.
2. The "Cron not configured" false-alarm message — actively erodes trust in a system that's actually
   working as designed; must not carry into a redesign unchanged.
3. A decision on the 76 permanently-`failed` `my_product` rows (≈16% of the catalog) — whether/how to
   re-surface them for a fresh attempt.
4. A decision on the two-tabs-two-tables fragmentation (`amazon_listing_items` vs `tracked_asins`,
   §9/§11 of the prior audit) — not blocking a My-Products-only redesign, but relevant if Competitors gets
   redesigned in the same pass.

**5. What can be hidden immediately because it's not implemented?**
- The Deal Tag "not implemented yet" message — hide the column/badge rather than displaying it.
- The Availability percentage — hide the number (not the concept) until the masking bug is fixed and/or a
  real signal is wired in; a raw, unexplained "50%" actively misleads in the meantime.
- Rating/review count (from the prior audit, still true — always `null`, never attempted) — already
  rendered as "—" everywhere, no change needed, but worth confirming no surface still implies a numeric
  rating exists.

### Trustworthy vs misleading columns

| Column | Trustworthy? | Why |
|---|---|---|
| Price | **Trustworthy** | Correct coalescing; blank = genuinely never priced, stale value = genuine history |
| BSR | **Trustworthy** (for most ASINs) | Refreshes independently of Pricing; small minority genuinely missing |
| Buy Box | **Misleading** | `'unknown'` placeholder masks real prior data on every rate-limited check |
| Availability % | **Misleading** | Not a real stock signal; inherits the Buy Box masking bug; looks precise, isn't |
| Deal Tag | **Honest placeholder** | Says exactly what it is, just shouldn't be shown on every row |
| "Cron not configured" | **Actively wrong** | Both crons are confirmed healthy; the heuristic is broken, not the crons |

### Immediate fix list (not implemented in this inspection — code change requires separate approval)

1. `process-next/route.ts:312` — write `null`, not `'unknown'`, as the Buy Box status fallback when Pricing
   is skipped/rate-limited. Small, targeted, same bug-fix pattern as the §16 `run_after` fixes.
2. `listings/route.ts:289-295` — remove or rework the `suggestedAction` cron-health heuristic; it does not
   measure what its message claims.
3. UI: hide the Deal Tag badge/column and the Availability percentage number rather than displaying a
   placeholder/misleading value on every row.
4. Operational (not code): decide what to do with the 76 permanently-`failed` `my_product` rows.

### Redesign prerequisites

- Items 1–2 above should land **before** any visual redesign, since a redesign would otherwise present the
  same masked/wrong data more confidently.
- The two-tabs-two-tables fragmentation (My Products vs Competitors, `amazon_listing_items` vs
  `tracked_asins`, independent `asin_snapshots` histories per §9/§11 of the prior audit) is a design
  decision for the redesign discussion, not a pre-redesign bug fix.
- Freshness/staleness UI is inconsistent across the three surfaces (My Products per-field status strings,
  Competitors single relative timestamp, `[asin]` detail page's 24h badge) — worth unifying in the
  redesign, not before it.

**Nothing in this section was implemented.** No code, cron, Render, Vercel, or SQL change was made. Read-
only inspection only, per instruction.

### §19 update (2026-07-12) — PR #35 merged; Buy Box masking fix implemented (opened, not merged)

**PR #35 (diagnosis docs): MERGED** (merge commit `3f8c599`). Confirmed documentation-only —
`BRAHMASTRA_MASTER_TRACKER.md` was the only file in the diff, no code/runtime changes, no deployment
required (a markdown-only merge activates nothing).

**Buy Box masking fix — implemented on `fix/buy-box-status-masking`, opened as a PR, not merged, not
deployed.** Fixes exactly the confirmed bug from the diagnosis above: `process-next/route.ts` was writing
the literal string `'unknown'` to `asin_snapshots.buy_box_status` whenever Pricing was rate-limited or
unavailable, which — because the read path coalesces the most recent **non-null** value per field —
permanently masked any older confirmed `won`/`lost` result. **Note on file scope:** this PR touches
`process-next/route.ts` and `listings/route.ts`, both named in CLAUDE.md's "do not edit ASIN UI files"
working-tree warning (about the intern's uncommitted local checkout at a different path,
`amazon-seller-toolkit-clean-sync`). This branch and PR are in the separate `track-asin-fix` worktree
against `origin/master` and do not touch, stage, or overwrite the intern's local files at all — flagging
transparently since the founder's explicit instruction for this exact fix, in this exact file, is what
authorized proceeding despite the standing caution.

**Files changed (4):**
- `src/lib/amazon/buy-box-status.ts` (new) — `resolveBuyBoxStatusToStore()`, a small, pure, side-effect-
  free function extracted out of the route handler specifically so it's testable without pulling in
  `server-only` (the route handler transitively imports it via `background-worker-auth.ts` and cannot be
  imported by a plain test script). Returns `null` when no Pricing call happened at all
  (`offersBuyBoxStatus` is `undefined`/`null`); returns the real value unchanged for a genuine successful
  call, including a genuinely-ambiguous `'unknown'`/`'no_buybox'`/`'partial_success'` result — the fix is
  narrowly "no call happened" → `null`, not "any ambiguous status" → `null`.
- `src/app/api/asins/jobs/process-next/route.ts` (write path) — split the old single `buyBoxStatus`
  local variable into two: `buyBoxStatusForAvailability` (unchanged behavior, still defaults to `'unknown'`,
  feeds `availabilityScoreFor()` exactly as before — **Availability is untouched, per instruction**) and
  `buyBoxStatusToStore` (the new, correct value actually written to the `buy_box_status` column, via
  `resolveBuyBoxStatusToStore()`).
- `src/app/api/asins/listings/route.ts` (read path) — extracted the previously-inline snapshot-finder
  lambdas into four named, exported, pure functions (`findPriceSnapshot`, `findBsrSnapshot`,
  `findPricingSnapshot` — all three **unchanged behavior**, just named for testability — and the new
  `findConfirmedBuyBoxSnapshot`, which coalesces **only** a snapshot whose `buy_box_status` is `'won'` or
  `'lost'`, skipping `null` and every ambiguous status). `buy_box_owner`/`buy_box_status` in the API
  response now come from `findConfirmedBuyBoxSnapshot`'s result instead of the old broad
  `pricingSnapshot`; a new `buy_box_confirmed_at` field returns that confirmed snapshot's timestamp.
  `buyBoxStatusLabel()` rewritten for the requested 3-state display: `"Won"` / `"Lost"` when the confirmed
  snapshot **is** the latest check; `"Won — last confirmed {timeAgo}"` / `"Lost — last confirmed {timeAgo}"`
  (via the existing `timeAgo()` helper from `src/lib/format.ts`) when it's older than the latest check;
  `"Not confirmed"` when no `won`/`lost` snapshot has ever been recorded — **never** infers a loss from an
  unconfirmed/unknown result, matching the instruction exactly. `availability_score` and
  `availabilityStatusLabel()` still use the old, unchanged `findPricingSnapshot()` lookup — Availability
  display is untouched, per instruction.
- `scripts/test-buy-box-status-fix.ts` (new) — **13/13 passing**: rate-limited/unavailable write stores
  `null` (not `'unknown'`); `won`/`lost` still store correctly; a genuine ambiguous successful result is
  preserved as-is (not over-nulled); a newer `null`/`unknown` snapshot does not mask an older confirmed
  `won` snapshot (direct proof of the bug fix); `no_buybox`/`partial_success` are correctly excluded from
  "confirmed"; no confirmed history anywhere returns `null` + `"Not confirmed"` label (never `"Lost"`);
  `"Not checked yet"` vs `"Not confirmed"` are distinct; fresh vs. stale confirmed-result label wording;
  the returned confirmed snapshot's timestamp exactly matches the specific row selected (not just any
  confirmed row); Price coalescing unaffected; BSR coalescing unaffected; Availability's broader lookup
  unaffected.

**Checks run:** `npx tsc --noEmit` — pass. `npx eslint` on all 4 changed/new files — pass, zero warnings.
Full regression: `test-track-asin.ts` 5/5, `test-stuck-job-reclaim.ts` 6/6, `test-retry-or-fail-update.ts`
6/6, `test-review-automation-permission-probe.ts` 9/9, `test-review-requests.ts` 20/20,
`test-buy-box-status-fix.ts` 13/13 — **59/59 total, all passing.**

**Explicitly not touched, per instruction:** Availability UI/percentage, Deal Tag UI, cron wording/message,
review automation, Ads, payments, replenishment, auth/tokens/profile selection, Report Reuse Gate. No
migration — this fix only changes what value gets written to an existing column and how existing rows are
read; historical rows are **not** mutated (an old row that already has `buy_box_status='unknown'` from
before this fix stays as-is; the fix only changes what future writes look like, and the read path simply
stops treating `'unknown'`-flavored rows as confirmed going forward).

**PR: opened, not merged, not deployed.**

### Remaining follow-ups from the §19 diagnosis (not started)

1. The "Cron not configured — start processor to clear queue" false-alarm message
   (`listings/route.ts:289-295`) — still live, still wrong, not addressed by this PR (this PR only fixed
   Buy Box; the cron-message heuristic is a separate, distinct fix).
2. Hide the Availability percentage in the UI (the underlying score computation is untouched by design in
   this PR, per instruction — this is a UI-only follow-up, not started).
3. Hide the Deal Tag "not implemented yet" badge/column (not started).
4. **Audit/decide what to do with the 76 permanently-`failed` `my_product` background-job rows (≈16% of
   the 482-product catalog) that will never automatically retry again — this is the next task.**
5. Review-request 30-day catch-up: **still not approved** — only the founder-approved 3-day/10-order
   sample has been run (§18); the full 30-day catch-up remains an explicit, separate approval gate.
6. **New, related, out-of-scope finding from this promotion's verification pass:** the same
   `buy_box_status: 'unknown'` fallback pattern this fix corrected also exists in a second, separate
   file — `src/app/api/asins/[asin]/refresh/route.ts:131` (the manual single-ASIN "refresh" route, not
   the automated checker's `process-next/route.ts` this PR fixed). Not touched, not in scope for PR #36 —
   flagged for a future, separately-approved fix if the same masking behavior matters there too.

### §19 update (2026-07-12) — PR #36 promoted to production, verified

**Promoted deployment:** `dpl_8UFTW9BzLiQGsob9dsRpk35xhbaL` (originally built from commit `e6cf0449`, PR
#36's merge). Promoted via `vercel promote dpl_8UFTW9BzLiQGsob9dsRpk35xhbaL` (Vercel CLI, already
authenticated as `vinay13893` on this machine — no MCP tool exists for promoting an *existing*
deployment, only for reading deployments or creating an entirely new one from an explicit file list,
which would not have been "this deployment"). Vercel recorded the promotion as its own event,
`dpl_4yVXrs6FaTcbLpmR64GBMexLnzgQ` (`meta.action: "promote"`, `meta.originalDeploymentId:
"dpl_8UFTW9BzLiQGsob9dsRpk35xhbaL"`), reusing the already-built output rather than rebuilding from
source. **No new commit was created, no branch other than `master`'s existing tip was involved, no code
was changed.**

**Verification (read-only only, per instruction — no forced heavy refresh):**

1. **Domain/commit:** confirmed via `get_deployment` on `dpl_4yVXrs6FaTcbLpmR64GBMexLnzgQ` —
   `state: READY`, `target: production`, `alias` includes `esolz-app.vercel.app`, `aliasError: null`,
   `githubCommitSha: e6cf0449113291cf04827ddaefc9ed0e360d48fd`. **`esolz-app.vercel.app` now serves commit
   `e6cf0449`.**
2. **Buy Box coalescing live — verified against real production data, not just unit tests.** Queried
   `asin_snapshots` directly for products whose *latest* snapshot has `buy_box_status` = `null`/`'unknown'`
   but which also have an *older* confirmed `won`/`lost` snapshot — found **5 real, live examples**
   (e.g. listing `010119c8-…`: latest check 2026-07-09 is `'unknown'`/`partial_pricing_rate_limited`, but
   a confirmed `'won'` snapshot exists from 2026-06-23). Per the new, unit-tested
   `findConfirmedBuyBoxSnapshot()` logic now live in production, loading the My Products page for any of
   these 5 will correctly surface the older confirmed result with "last confirmed … ago" wording instead
   of the old masked `'unknown'`/50%.
3. **Historical `unknown` skipped:** confirmed by the query above (the 5 examples exist and are exactly
   the masking scenario) plus the already-passing unit test `test-buy-box-status-fix.ts` ("a newer
   null/unknown snapshot does not mask an older confirmed won snapshot").
4. **No confirmed history → "Not confirmed":** covered by unit test, not independently re-verified against
   a specific production row in this pass (would require picking a specific product and confirming zero
   `won`/`lost` rows exist for it — the unit test already proves the logic; not repeated here to avoid an
   unnecessary extra query pass).
5. **Price/BSR regression: none expected and none introduced** — `findPriceSnapshot`/`findBsrSnapshot`
   are byte-identical in behavior to the pre-fix inline lambdas (confirmed by code diff and by the
   dedicated unit tests asserting Price/BSR/Availability coalescing is unaffected).
6. **Historical rows mutated: none — verified structurally, not just by row count.** Grepped every
   `.from('asin_snapshots')` call site across `src/`: every one is either `.select(...)` (read) or
   `.insert(...)` (append). **No `.update()` or `.delete()` targeting `asin_snapshots` exists anywhere in
   the codebase** — historical rows cannot be mutated by any code path, by construction, not merely by
   this fix's discipline. Row count (`13,577`) is consistent with normal organic growth since the last
   count taken earlier this session, not a bulk-mutation or data-loss signature.
7. **What was *not* safely live-tested:** the **write-path** half of the fix (`resolveBuyBoxStatusToStore`
   writing `null` instead of `'unknown'` on a rate-limited check) cannot yet be observed live — zero new
   `asin_snapshots` rows have been written since the promotion completed (`snapshots_since_promotion = 0`
   at verification time, only ~1 minute after promotion). This will only be observable once the next
   Vercel (2h) or Render (4h) cron cycle actually processes a rate-limited product. Also not exercised:
   the authenticated My Products page itself (`/dashboard/asins`) and the `GET /api/asins/listings` route
   directly — both require a logged-in session this verification pass did not have; the read-path fix's
   correctness was instead verified by (a) unit tests exercising the exact same exported functions the
   route calls, and (b) confirming real qualifying rows exist in production so the fix has actual, live
   data to act on the next time an authenticated user loads the page.

**No code changed in this verification pass** — read-only Supabase queries and Vercel API calls only.

### §19 update (2026-07-12) — Failed `my_product` jobs audit + write-path live-observation (inspection only)

**Read first for this pass:** `BRAHMASTRA_MASTER_TRACKER.md`, `ASIN_PAGE_DATA_AUDIT.md` (intern's local
checkout, read-only). **No code or DB rows changed in this pass** — SQL queries were all read-only.

#### 1–3. Failed `my_product` row count, breakdown, and root-cause classification

**Total: 76** (reconfirmed, unchanged from the earlier count), **all in one workspace**
(`55a321c9-…`, EasyHOME — the only workspace with `my_product` jobs). All 76 have
`attempt_count = 3 = max_attempts` — every one is a **genuine retry exhaustion**, not a premature/incorrect
failure.

`last_error_safe` breakdown:

| Reason | Count | Age range (completed_at) |
|---|---|---|
| `catalog_not_found` | 37 | 2026-06-23 → 2026-07-09 |
| `amazon_pricing_unavailable` | 23 | 2026-06-23 → 2026-07-11 |
| `stale processing reset` | 11 | **all 11 at exactly 2026-07-11 20:01:02.224** |
| `amazon_pricing_rate_limited` | 5 | 2026-06-23 → 2026-07-06 |

(No `last_error_code` column exists on `background_jobs` — that field only exists on the new,
unrelated `review_solicitation_orders` table from §18; `last_error_safe` is the only error field this
table has.)

**Root-cause classification (evidence-based, not guessed):**

- **`stale processing reset` (11) — confirmed identical count to the exact 11 stuck jobs from §16's
  `run_after` investigation earlier this session.** All 11 share one identical `completed_at`
  (2026-07-11 20:01:02.224) — a single batch event, consistent with these being the jobs that finally
  transitioned from stuck-`running` to terminal-`failed` once PR #24/#26's reclaim fix started working
  correctly and they'd already exhausted `max_attempts` by the time they were reclaimed. **Root cause:
  already fixed** (this session, earlier). Not a live code defect.
- **`amazon_pricing_rate_limited` (5)** — all from before 2026-07-06, i.e. predating this session's
  cooldown-backoff refinements. Likely stale casualties of an earlier, less-refined retry policy.
- **`catalog_not_found` (37) and `amazon_pricing_unavailable` (23) — sampled directly, not assumed.**
  Picked the target with the most historical failed rows (9, see below) and traced its **full job
  history**: `B0H6JJH1BH` ("Liltoes Reversible Baby PlayMat…", listing status `DISCOVERABLE`,
  marketplace `A21TJRUUN4KGV`, a syntactically valid ASIN) was **automatically re-enqueued and re-failed
  9 separate times over 18 days** (2026-06-23 → 2026-07-11), alternating between
  `amazon_pricing_unavailable` and `catalog_not_found`. Sampled 8 more `catalog_not_found` ASINs
  directly — all syntactically valid, all `DISCOVERABLE`, none deleted/archived. **Conclusion: these are
  genuine, persistent Amazon-side data gaps (Catalog Items API has no match, or no active offers to
  price) for specific ASINs — not malformed input, not marketplace mismatch, not an archived/deleted
  product, not an auth/token issue, and not a code defect.** The system is already discovering this the
  hard way, repeatedly, on its own.

#### 4. Linkage check

**All 76 `amazon_listing_item` rows still exist and are active** (`status = 'DISCOVERABLE'` for all 76,
0 deleted). No orphaned targets. `tracked_asins`/workspace linkage not applicable here (`my_product`
targets key off `amazon_listing_items` only, not `tracked_asins` — see the intern's audit §11).

#### 5. Retry-safe / terminal / archive / needs-code-fix counts

- **Retry-safe (transient, likely to succeed on a future attempt): 16** — the 5 `amazon_pricing_rate_limited`
  + 11 `stale processing reset` rows. Both root causes are already resolved/superseded; nothing about the
  ASINs themselves is problematic.
- **Terminal (Amazon-side, low probability of ever succeeding): ~60** — the 37 `catalog_not_found` + 23
  `amazon_pricing_unavailable`, based on the direct evidence above (one target failed the *same way* 9
  times over 18 days with no change). Framed as "low probability," not "certainly never," since this
  wasn't verified with a fresh live SP-API call per ASIN (out of scope for a read-only audit).
- **Archive/ignore: 0** — no listing is deleted, archived, or orphaned; there's nothing to archive on our
  side. All 76 are active listings simply pending Amazon's own data. 
- **Needs-code-fix: 0** — no live code defect is responsible for any of these 4 failure reasons.

#### 6. **Critical finding: no manual reset is needed at all — the system already retries these
automatically, without any duplicate/history/max-attempts risk, because it never reuses old failed rows.**

Traced the enqueue eligibility logic (`enqueue/route.ts:70-96`): its own `background_jobs` lookup query
is filtered to `status IN (queued, running) OR (status IN (completed, failed) AND completed_at >= 24h
ago)`. **A `failed` row older than 24h becomes invisible to the skip-logic entirely** — the target is
treated as brand-new-eligible and gets a **fresh row** on the next enqueue pass (the old row is left
untouched, never reused/reset). Confirmed live: **17 of the 76 target_ids already have more than one
historical `failed` row** (one has 9, several have 4-6) — direct proof the natural cadence has already
been re-attempting them repeatedly, all on its own. **6 of the 76 are, right now, already back in
`queued` status** for another attempt.

Answering the specific risk questions:
- **Duplicate jobs?** Not from the natural cadence (each cycle inserts a genuinely new row for a target
  that's had no `queued`/`running` row in >24h). Risk would only appear if someone manually flipped an
  *old* failed row back to `queued` while a newer natural-cadence row for the same target already exists
  (6 of the 76 are in exactly that state right now) — that would collide with the
  `background_jobs_active_target_uidx` partial unique index (`WHERE status IN ('queued','running')`) and
  error. **Recommendation: never manually touch these rows — the cadence already handles it correctly.**
- **Snapshot history preserved?** Yes, unconditionally — `asin_snapshots` is insert-only by construction
  (§19's earlier finding this session), completely independent of `background_jobs` row status.
- **Exceed max attempts incorrectly?** Only a risk if someone reset `status` without resetting
  `attempt_count` on an *old* row (it would immediately re-exhaust on the next claim). The natural cadence
  avoids this entirely by inserting a fresh row with `attempt_count=0` instead.
- **Re-trigger known poisoned inputs?** Yes, for the ~60 likely-terminal targets — but this is already
  happening every 24h via the normal cadence regardless of any manual action, at a bounded, small rate
  (76 rows across weeks, not a flood).

#### 7. Recommended cleanup plan (proposed only, **not run**)

**No SQL action is recommended for the 76 rows themselves.** They are not stuck, not orphaned, and not
evidence of a bug — they are the visible, moment-in-time tail of a retry cadence that is already working
correctly and self-healing (6 already re-queued; historical multi-attempt evidence for 17 targets proves
the cycle runs on its own). Recommended order, if anything is done at all:

1. **No immediate action required.** Optional: revisit in ~2 weeks to see whether the ~60 likely-terminal
   count has grown materially or stayed flat — flat/slow growth confirms this is a small, steady-state
   population of genuinely Amazon-unavailable ASINs, not a growing problem.
2. **Optional product decision (not urgent):** for targets that have failed the same way ≥3 times, consider
   either a longer backoff (to reduce wasted API/DB churn re-attempting known-persistent gaps) or a
   distinct UI status ("Amazon data unavailable for this ASIN") instead of the generic churn indicator —
   this is a UX/product call, not a bug fix, and was explicitly out of scope to implement here (touches
   ASIN UI).
3. **Optional housekeeping (low priority):** old failed rows accumulate indefinitely (no retention/pruning
   policy exists for `background_jobs`) — a future retention policy could be considered purely for table
   hygiene, unrelated to correctness.

#### 8. Buy Box write-path live observation — two significant, unexpected findings

Per instruction, observed the next normal cron cycles rather than forcing a refresh. **Two real cycles
occurred after PR #36's production promotion** (Vercel Cron at 16:00:42 and 18:00:42 UTC, confirmed via
`GET /api/cron/asins/process-product-snapshots` → `enqueue` → `process-next` in Vercel runtime logs) and
both wrote new `partial_pricing_rate_limited` snapshots — **but `buy_box_status` on all of them is still
`"unknown"`, not `null`.** The write-path fix is **not yet observably effective**, for two independent
reasons:

1. **Vercel Cron is invoking a stale, pre-fix deployment, despite the production alias being correct.**
   Runtime logs for both the 16:00 and 18:00 cycles show `dep=dpl_8mGnvVE7au9mLYkwTdzaKn8nLPpA` — a
   **much older deployment** (commit `3fa72fa2`, "Fix Track ASIN restore after archive," predating this
   entire session's PR #24 onward). Directly fetching `https://esolz-app.vercel.app/` (a plain page load,
   the one safe check the founder's instruction allowed) confirms the **public production alias itself
   correctly serves `dpl_4yVXrs6FaTcbLpmR64GBMexLnzgQ`** (the promoted fix — `data-dpl-id` in the served
   HTML matches exactly). So: **regular page loads and any interactively-triggered "Check Now" action get
   the fix; Vercel's Cron Job scheduler does not**, even after two cycles. Vercel's own docs confirm
   `vercel promote` explicitly **does not rebuild** the deployment; it appears Cron Job → deployment
   binding is not simply "whatever the production alias currently points to" and may require a full
   fresh production deploy (not a lightweight promote) to update, or may simply need more time to
   propagate than two cycles (4+ hours) allowed for. **Not resolved in this pass — flagging for a
   decision, not guessing further or taking action.**
2. **Independently, the Render cron script was never touched by PR #36 and has the identical, still-live
   bug.** `scripts/process-asin-checker-jobs.ts:587` has the exact same
   `offersResult?.buy_box_status ?? 'unknown'` pattern PR #36 fixed in `process-next/route.ts` — this is
   a **separate, independent reimplementation** of the same checker logic (see §16's dual-scheduler
   history) that PR #36's scope never included. Render's every-4h cron will keep writing the masking
   `'unknown'` value regardless of Vercel's binding issue above, until this file is separately fixed.

**Net effect:** the read-path fix (already verified live against 5 real rows in the prior update) is
fully effective today for any product whose masking snapshot was written *before* this fix — but new
rate-limited snapshots written by either scheduler going forward will **still** write the masking
`'unknown'` value until (a) Vercel's cron binding updates to the promoted deployment and (b) the Render
script gets the same fix applied. **This needs a decision, not a further inspection-only pass.**

### §19 update (2026-07-13) — PR #38 merged; Render masking fix implemented (opened, not merged)

**PR #38 (audit docs): MERGED** (merge commit `15f1172`). Confirmed documentation-only —
`BRAHMASTRA_MASTER_TRACKER.md` was the only file in the diff, no runtime/deployment required.

**Render masking fix — implemented on `fix/render-buy-box-status-masking`, opened as a PR, not merged.**
Fixes exactly the second half of the finding above: `scripts/process-asin-checker-jobs.ts:587` (the
Render cron's independent reimplementation of the checker logic) had the identical
`offersResult?.buy_box_status ?? 'unknown'` bug PR #36 already fixed on the Vercel side.

**Files changed (2):**
- `scripts/process-asin-checker-jobs.ts` — now imports and calls the same
  `resolveBuyBoxStatusToStore()` helper from `src/lib/amazon/buy-box-status.ts` that
  `process-next/route.ts` uses (PR #36) — **the exact same canonical helper, not a second copy of the
  logic.** Same split as the Vercel fix: `buyBoxStatusForAvailability` (unchanged, still feeds the
  local `availabilityScore()` exactly as before — Availability behavior untouched, per instruction) and
  `buyBoxStatusToStore` (the corrected value actually written to `asin_snapshots.buy_box_status`). Price
  and BSR computation (`livePrice`, `bsrValue`, and everything around them) is byte-for-byte unchanged —
  confirmed by a dedicated regression test, not just by not touching those lines.
- `scripts/test-render-buy-box-status-fix.ts` (new) — **8/8 passing**: Render rate-limited path resolves
  to `null`; confirmed `won`/`lost` still resolve correctly; a genuine ambiguous successful result is
  preserved as-is; **both files' source text is directly checked** to confirm each imports
  `resolveBuyBoxStatusToStore` from the shared lib and calls it (not a reimplementation), that neither
  file still writes the old buggy `buyBoxStatus` variable directly into `buy_box_status`, that both
  preserve the unchanged `buyBoxStatusForAvailability` split, and that neither file's Price/BSR
  expressions changed; plus an exhaustive equivalence check across every possible `BuyBoxOfferStatus`
  value.

**Checks run:** `npx tsc --noEmit` — pass. `npx eslint` on both changed files — 0 new warnings (1
pre-existing, unrelated `no-unused-vars` warning on `COOLDOWN_ACTIVE_REASON`, confirmed present before
this change too via `git stash`). Full regression: all 6 prior test suites (`test-track-asin.ts` 5/5,
`test-stuck-job-reclaim.ts` 6/6, `test-retry-or-fail-update.ts` 6/6,
`test-review-automation-permission-probe.ts` 9/9, `test-review-requests.ts` 20/20,
`test-buy-box-status-fix.ts` 13/13) plus the new suite — **67/67 total, all passing.**

**Explicitly not touched, per instruction:** queue semantics, cadence, batch size, retries, Render
settings, UI, review automation, Ads, payments, replenishment, auth/tokens, migrations, Report Reuse
Gate.

**Vercel fresh-deploy requirement — still open, not resolved by this PR.** The Render fix above closes
one of the two gaps from the prior update; the Vercel Cron-binding issue (still invoking
`dpl_8mGnvVE7au9mLYkwTdzaKn8nLPpA`, the stale pre-fix deployment, despite the production alias correctly
serving the promoted fix) is **unrelated to this PR and remains unresolved** — it needs either more
propagation time or an explicit full fresh production deploy (not a lightweight `vercel promote`), and
that decision has not been made yet.

**76 failed `my_product` rows: no action recommended (reconfirmed).** Per the completed audit above, all
76 are either already self-healing via the normal 24h enqueue cadence or genuine Amazon-side persistent
data gaps — no SQL, no reset, no code fix needed for these rows themselves.

**PR: opened, not merged, not deployed.**

### §19 update (2026-07-13) — PR #39 merged, deployed, Vercel cron-binding issue resolved and confirmed

**PR #39: MERGED** (merge commit `815cd6d`) — the Render Buy Box masking fix. Latest `master` commit
confirmed: `815cd6d`.

**Fresh Vercel production deploy triggered and verified.** `vercel promote` (used for PR #36) does not
rebuild, and the prior update found Vercel's Cron Job scheduler was still invoking a stale, pre-fix
deployment two cycles after that promote. Per instruction, triggered a genuine full production build this
time: `vercel deploy --prod` from the exact `815cd6d` commit.

**Mistake made and corrected during this step:** the first attempt ran from the wrong working directory
(`esolz-app/`, which doubled the project's configured root path) and, on retry from the repo root without
an explicit project link, Vercel auto-created and deployed to a **brand-new, incorrect project**
(`amazon-seller-toolkit-track-asin-fix`, misdetected as Flask) — **this never touched the real `esolz-app`
project or its production alias at all**, but it did leave an unwanted extra project/deployment in the
Vercel team account. Stopped immediately, removed the local (repo-only) `.vercel` linkage files, and asked
the founder how to handle it — **founder is deleting the erroneous project themselves.** Corrected the
approach by writing an explicit `.vercel/project.json` pointing at the real project ID
(`prj_B0AQXItWZSuQ2rcqYUYsABOBOEkl`) before retrying, which deployed correctly.

**Verification (read-only observation of the next natural cron cycles — no forced/manual trigger):**

1. **Fresh deployment confirmed:** `dpl_Eh8WTqut7a954johwW1BYgK5eoy2` — `state: READY`, `target:
   production`, `alias` includes `esolz-app.vercel.app`, `aliasError: null`,
   `gitCommitSha: 815cd6defa30e141bc8d97d0f83c268a6c4652fb` (exact match). A genuine full `next build` ran
   (confirmed via build log output — dependency install, TypeScript compile, static page generation — not
   a reused/promoted artifact).
2. **Vercel Cron-binding issue: confirmed resolved.** The next natural Vercel Cron cycle (04:01:11–04:01:16
   UTC, `GET /api/cron/asins/process-product-snapshots` → `enqueue` → `process-next`) now shows
   `dep=dpl_Eh8WTqut7a954johwW1BYgK5eoy2` in Vercel runtime logs — the **new** deployment, not the stale
   `dpl_8mGnvVE7au9mLYkwTdzaKn8nLPpA` from the prior update. A real fresh production deploy fixed the
   binding; a lightweight promote had not.
3. **Write-path fix confirmed live for Vercel.** Queried `asin_snapshots` for rows written after 04:00 UTC:
   **6 of 7 new rows** have `scrape_status: 'partial_pricing_rate_limited'` with `buy_box_status: null`
   (not `'unknown'`) and `availability_score: 50` (unchanged, as designed). The 7th row is a genuine
   successful Pricing call correctly preserving its real result (`buy_box_status: 'no_buybox'`,
   `scrape_status: 'success'`) — proving the fix does not over-null genuine data, exactly as intended.
4. **Render's cycle: fired, and its write-path fix is very likely also confirmed — with an honest caveat
   on attribution.** `background_jobs` shows **7 jobs completed** in this window, but Vercel's own
   `process-next` log explicitly reports `"processed": 5`. The 2 extra completions were not made by the
   Vercel route call captured in the logs — strong circumstantial evidence Render's cron (scheduled every
   4h at the top of the hour, i.e. also ~04:00 UTC) fired independently and processed 2 jobs of its own,
   consistent with the known dual-scheduler architecture (§16). **No `asin_snapshots` column identifies
   which scheduler wrote a given row, and no direct Render API/dashboard access exists in this
   environment** — so per-row attribution to Render specifically could not be made with certainty. What
   *can* be said with confidence: all 6 `partial_pricing_rate_limited` rows in this batch — regardless of
   which scheduler wrote which — show `buy_box_status: null`, none show `'unknown'`. This is strong,
   though not 100%-certain-by-row, evidence that Render's fix (PR #39) is also live and working.

**Net result: both halves of the write-path fix (Vercel binding + Render script) are now confirmed
resolved**, with the Render half resting on strong circumstantial evidence rather than direct,
row-level API confirmation (the honest limit of what's observable in this environment).

### §19 update (2026-07-14) — "Cron not configured" false-alarm fixed (opened, not merged)

**Fixes remaining follow-up #1** from the diagnosis above. Founder picked this as the next priority from
the published status board (see below).

**Root cause recap:** `suggestedAction` (`listings/route.ts:322-328`, old code) inferred "no cron exists"
from `processing === 0` at the exact instant the page's API request ran — true almost continuously by
design, since both schedulers (Vercel 2h, Render 4h) only run for a few seconds every cycle. It fired
whenever there was any backlog at all, which is the normal, expected state given current throughput.

**Fix — branch `fix/cron-status-message`, opened as a PR, not merged.** Replaced the point-in-time
heuristic with a question the data can actually answer: *has any worker touched any job recently?*
`lastAttemptedAt` (already computed — the max `updated_at`/`completed_at` across every job in the
workspace) is compared against a new `STALLED_QUEUE_HOURS = 6` constant — a generous multiple of the
slower (4h) Render cadence, chosen so a normal gap between ticks, or a deep backlog that simply hasn't
reached a given job yet, never trips a false positive. Extracted as a new pure, exported function,
`resolveSuggestedAction()`, matching this file's established testability pattern (`findConfirmedBuyBoxSnapshot`,
`buyBoxStatusLabel`, etc.).

**New messages (never "Cron not configured" again):**
- Healthy backlog, recent activity → `"Checks queued — next automatic run within a few hours"`
- Genuinely stale (no activity in >6h, including the case where nothing has ever been recorded at all)
  → `"No checks have run in over 6h — automation may be stalled"` — the one case where a real warning is
  now justified.
- `processing`, pricing-cooldown, and queue-healthy branches: **unchanged behavior**, only the previously-broken
  branch was touched.

**Files changed (2):** `src/app/api/asins/listings/route.ts` (the fix), `scripts/test-cron-status-message-fix.ts`
(new, **10/10 passing** — proves the exact real-world false-alarm scenario no longer fires (500 due-now
jobs + recent activity → healthy, not stalled), the boundary just under 6h stays healthy, just over 6h
correctly flags, a null `lastAttemptedAt` (never-run) case is correctly flagged rather than silently
ignored, `processing` still takes priority over everything, and the untouched branches (pricing cooldown,
queue healthy, no signal) are unchanged).

**Checks run:** `npx tsc --noEmit` — pass. `npx eslint` on both files — pass, zero warnings. Full
regression: all 7 prior suites (`test-track-asin.ts` 5/5, `test-stuck-job-reclaim.ts` 6/6,
`test-retry-or-fail-update.ts` 6/6, `test-review-automation-permission-probe.ts` 9/9,
`test-review-requests.ts` 20/20, `test-buy-box-status-fix.ts` 13/13, `test-render-buy-box-status-fix.ts`
8/8) plus the new suite — **77/77 total, all passing.**

**Explicitly not touched:** Availability %/Deal Tag UI (follow-ups #2/#3, untouched), cadence/batch
size/retries, review automation, Ads, payments, replenishment, auth/tokens, migrations, Report Reuse
Gate.

**PR: opened, not merged, not deployed.**

---

**Last updated:** 2026-07-12 (§16 D.9 — run_after follow-up fix opened as PR #28; §18 — standing decisions and
locked review-automation spec recorded; §16 D.10 — PR #28 three-cycle verification complete, scheduler
inventory and GET 500 `/` investigation recorded, both non-blocking; §18 update — full implementation-ready
Review Request Automation spec written as `REVIEW_REQUEST_AUTOMATION_SPEC.md`, inspection/planning only;
PR #31 merged — permission probe live, scopes confirmed sufficient; dry-run catch-up foundation
(repository/policy/script, 46/46 tests) opened as PR #34; live 3-day/10-order sample run twice (idempotency
pass), both clean, sanitized results recorded, no bug found, PR #34 still open not merged; PR #32 (migration 059, schema only)
opened, review-corrected, and merged; migration 059 applied to production Supabase (okxfwcfxxrtmijmvztdq)
and fully verified read-only (columns/constraints/indexes/RLS/trigger + synthetic insert/duplicate-reject/
isolation/updated_at/cleanup) — table exists, is empty, and nothing reads or writes it yet;
§18 update — Implementation PR #1 (permission probe) opened on `feat/review-automation-permission-probe`,
4 files, no migration/POST/env/cron, tests + tsc + eslint clean; live probe run confirms scopes sufficient
(Orders pass, Solicitations GET pass), PR #31 still open pending merge approval; **§19 new — ASIN page
live-data diagnosis: confirmed "Cron not configured" message is wrong (both crons healthy, message is a
broken point-in-time heuristic, live-verified firing right now), found a real Buy Box/Availability
data-masking bug (`'unknown'` fallback defeats the coalescing logic that correctly protects Price),
column-by-column trustworthy/misleading breakdown and an immediate fix list recorded — inspection only, no
code changed. **§19 update (later same day)** — PR #35 (diagnosis docs) merged, `3f8c599`; Buy Box masking
fix implemented (`resolveBuyBoxStatusToStore` writes null instead of 'unknown' on rate-limited pricing;
`findConfirmedBuyBoxSnapshot` coalesces only won/lost on read; 4 files, 59/59 tests total, tsc+eslint
clean), opened as a PR, not merged/deployed; 5 follow-ups (cron message, hide Availability %, hide Deal
Tag, audit 76 failed rows, 30-day catch-up still unapproved) recorded as not-yet-started. Also, PR #34
[review-request dry-run catch-up] merged earlier this session — footer above is stale on that point.
**§19 update (same day, final)** — PR #36 merged (`e6cf0449`) and **promoted to production**
(`esolz-app.vercel.app` now serves this commit, confirmed via `get_deployment`). Read-path fix verified
live against 5 real production rows exactly matching the masking scenario; `asin_snapshots` confirmed
insert-only by construction (no update/delete call site exists anywhere), so no historical row was or can
be mutated. Write-path fix not yet observable live (no new snapshot written since promotion) — pending the
next cron cycle. Next task: audit the 76 permanently-`failed` `my_product` rows.
**§19 update (audit complete)** — the 76 failed `my_product` rows need **no manual cleanup**: all are
genuine retry-exhaustion (attempt_count=3=max), all listings still exist/active, the enqueue cadence
already naturally re-attempts every one of them without any reset (17 targets already have multiple
historical failed rows proving this, 6 are already back in `queued` right now), and a directly-traced
9-attempt/18-day history for one target confirms `catalog_not_found`/`amazon_pricing_unavailable` (60 of
76) are genuine, persistent Amazon-side gaps, not a code defect. **Two significant, unresolved findings
from write-path live-observation:** (1) Vercel's Cron Job scheduler is still invoking a stale, pre-fix
deployment (`dpl_8mGnvVE7au9mLYkwTdzaKn8nLPpA`, commit `3fa72fa2`) two cycles after promotion, even
though the public production alias itself correctly serves the fix — needs a decision (wait longer, or a
full fresh deploy); (2) the Render cron script (`process-asin-checker-jobs.ts:587`) has the identical,
never-fixed bug, independent of the Vercel issue. Read-path fix remains fully effective for
already-existing rows regardless of both issues.
**§19 update (2026-07-13)** — PR #38 merged (`15f1172`, docs-only). Render masking fix implemented
(reuses the exact same `resolveBuyBoxStatusToStore()` helper as the Vercel fix — not a second copy — 2
files, 8/8 new tests, 67/67 total, tsc+eslint clean), opened as a PR, not merged. Vercel cron-binding
issue remains separately unresolved (not addressed by this PR). 76 failed-row audit conclusion
reconfirmed: no action needed.
**§19 update (2026-07-13, final)** — PR #39 merged (`815cd6d`). Fresh `vercel deploy --prod` triggered
(`dpl_Eh8WTqut7a954johwW1BYgK5eoy2`, real full build, commit-exact match, aliased to
`esolz-app.vercel.app`) after a corrected mistake (an initial wrong-directory attempt auto-created an
unrelated stray Vercel project, never touched real production, founder deleting it separately). Vercel
Cron-binding issue **confirmed resolved**: the next natural cycle's logs show the new deployment ID.
Write-path fix **confirmed live for Vercel** (6/7 new snapshots show `buy_box_status: null`, the 7th
correctly preserves a genuine real result). Render **very likely also confirmed live** (7 jobs completed
vs Vercel's own log showing only 5 processed — strong evidence of independent Render activity — all
`partial_pricing_rate_limited` rows in the batch show `null`), though row-level attribution to Render
specifically isn't possible without direct Render API access, honestly noted as a limit rather than
overclaimed.
**§19 update (2026-07-14)** — "Cron not configured" false-alarm fixed: replaced the point-in-time
`processing=0` heuristic with a `lastAttemptedAt` staleness check (6h threshold, generous over both
known cron cadences) via a new pure `resolveSuggestedAction()` function. 2 files, 10/10 new tests, 77/77
total, tsc+eslint clean. Opened as a PR, not merged. Availability %/Deal Tag UI, cadence/batch/retries,
and every other risky area untouched.)

---

## 20. Pincode Checker Product Audit (2026-07-17)

**Status: audit only, no implementation yet, needs founder approval before any fix.**

**Scope:** Static, read-only code audit of the Pincode Checker feature (all pincode-related pages, API
routes, checker-worker code, and DB tables), done in a dedicated worktree
(`C:\Vinay\amazon-seller-toolkit-pincode-cleanup`, branch `audit/pincode-checker-product-cleanup`, base
commit `43c457e`) kept deliberately separate from the review-automation reliability work (§18) — no
`review-requests` file was read or touched. Full report: `PINCODE_CHECKER_PRODUCT_AUDIT.md` at repo root.
No app code, migrations, or config changed. Every finding below was spot-checked directly against the
source before being trusted (three of the highest-stakes claims re-verified line-by-line in this session:
the dead-page redirect, the FBA/FBM hardcode, and the availability truthy-check bug — all confirmed
accurate).

### Headline finding

**Two separate, non-communicating pincode-checking systems are live at once.** The nav-linked bulk
"Pincode Checker" (`/dashboard/pincode-checker`) writes to `pincode_availability_results`, correctly
models 4 states (`available`/`unavailable`/`blocked`/`unknown`), and is the only system a seller can
intentionally navigate to — but its results feed **nothing else**: not alerts, not reports, not Sync
Health, not the dashboard KPIs. Every one of those instead reads `pincode_checks`, a table populated only
by a *third*, undocumented surface: a single-pincode widget embedded in the ASIN detail page (a second,
more built-out per-ASIN dashboard at `/dashboard/pincode` also targets `pincode_checks` but is dead —
its `layout.tsx` unconditionally redirects away before ever rendering). A seller running bulk checks gets
zero downstream credit for that work anywhere else in the product.

### P0 — actively misleading, blocks trusting this feature (2)

1. **Availability null-masking bug on the ASIN-detail widget + dashboard Recent Activity** — same bug
   class as the Buy Box status-masking bug already fixed in `b0a1c5b`/`c9ce4b3`. `pincode_checks.available`
   is correctly stored as a nullable boolean (`null` = failed/uncertain check, preserved by the write path's
   own comment: `// Preserve null from worker so uncertain checks are stored as failed/unknown, not
   unavailable`), but both render sites (`asins/[asin]/page.tsx:1145-1147,1192-1200` and
   `dashboard/page.tsx:372,374`) use a plain JS truthy check, so a worker outage/timeout/captcha block
   renders identically to a confirmed "not deliverable here" — exactly the failure mode the Buy Box fix was
   written to eliminate. The bulk Pincode Checker does not have this bug.
2. **Hardcoded `amazon_fulfilled: false` for worker-routed single checks**
   (`api/asins/[asin]/pincode/route.ts:158`) — every FBA product checked through this path is mislabeled
   FBM. A positive wrong-value claim, not just an unclear one.

### P1 — should fix soon (5): 
decide the fate of the dead `/dashboard/pincode` page and its parallel `pincode_checks` data model (or
consolidate all consumers onto one table); wire up or remove the decorative `pincode_checks_used` usage
counter and unenforced `pincode_check_limit` quota; re-enable or explicitly retire pincode alerts
(`PINCODE_ALERTS_PAUSED = true`, logic underneath is correct and already switched off); address the 80s
worker-trigger timeout vs. up-to-200×55s worst-case bulk-job duration mismatch (no retry/resume path for a
stuck job); de-duplicate `cleanDeliveryMessage()` (copy-pasted identically in 3 files).

### P2 — polish (4): 
surface `seller_name` in the bulk checker's on-screen table (already captured, only missing from CSV-only
export); make the bulk checker's Buy Box/Price columns status-aware for blocked/unknown rows; quarantine
or delete the unused `MOCK_PINCODE_RESULTS` fake dataset sitting in the same file as still-used utilities;
add a staleness indicator to the bulk checker (has none today, unlike the ASIN-detail widget and Sync
Health); add responsive column hiding to the bulk checker's results table.

**Totals: 2 P0, 5 P1, 4 P2.** Full evidence, file/line citations, and CONFIRMED/INFERRED/UNKNOWN tags for
every claim in `PINCODE_CHECKER_PRODUCT_AUDIT.md`.

**Next step (needs the founder):** review the audit and the docs-only PR; decide which P0/P1/P2 items to
approve for implementation. No fix has been made or proposed as code in this round — audit only.

### §20 update (2026-07-17, later) — PR #46 merged; both P0 bugs fixed, opened as a PR

**PR #46 (the audit above) merged** to `master` as `1a4188e` (standard merge commit). Approved next step:
implement only the 2 confirmed P0 correctness bugs; P1/P2 remain explicitly deferred.

**New clean worktree:** `C:\Vinay\amazon-seller-toolkit-pincode-p0-fix`, branch
`fix/pincode-checker-truth-correctness`, created fresh from latest `origin/master` (`1a4188e`) — the audit
branch was not reused, the dirty `intern/asins-page-work` checkout was not touched.

**P0-1 fixed — availability null-masking.** New shared, pure helper `src/lib/pincode-status.ts`:
`classifyPincodeAvailability(available, deliveryPromise)` returns one of 4 states —
`available` / `unavailable` / `failed` / `not_confirmed` — never collapsing `null` into `unavailable`.
`failed` vs `not_confirmed` is distinguished by the existing `"Check failed:"` marker text
`insertFailedCheck()` already writes on a thrown-exception failure (the only structured-enough signal the
current schema offers without a migration — both a hard failure and an uncertain-but-not-thrown worker
response store `available: null`). `getPincodeAvailabilityDisplay()` wraps this with the seller-facing
label/tone (`Available`/`Unavailable`/`Check failed`/`Not confirmed`). Applied to all 3 render sites the
audit identified:
- ASIN-detail widget's Latest Check summary (`asins/[asin]/page.tsx`)
- ASIN-detail widget's Recent Checks history table (same file) — the check/X icon column now shows a
  neutral `HelpCircle` icon for `failed`/`not_confirmed` instead of forcing green-check-or-red-X
- Dashboard Recent Activity (`dashboard/page.tsx`) — its `pincode_checks` query was extended to also select
  `delivery_promise` (previously omitted), so the same 4-state classifier can be used there with full
  fidelity, not a degraded 3-state version

**P0-2 fixed — FBA/FBM hardcode.** `api/asins/[asin]/pincode/route.ts`: the worker-routed branch now writes
`amazon_fulfilled: null` instead of a hardcoded `false` — confirmed via `PincodeResponse`
(`checker-worker-client.ts`) that the worker path has **no fulfillment signal at all**, so `null` is the
only honest value, not a guess. The downstream `fulfillmentType` derivation changed from a truthy check to
an explicit three-way `=== true ? 'FBA' : === false ? 'FBM' : null`. The dev-only local Python path
(`checkPincode()`/`amazon-pincode-adapter.ts`) genuinely does return a real `amazon_fulfilled: boolean`
signal and was left untouched — the bug was specific to the worker path. New
`getFulfillmentDisplay()` helper renders `fulfillment_type = null` as `"Not confirmed"` instead of the
previous `'—'` (which was ambiguous — could have meant "confirmed FBM" to a careless reader) or a bare
falsy-guessed `'FBM'`.

**No migration.** `pincode_checks.fulfillment_type` (TEXT) and `.available` (BOOLEAN) are both already
nullable with no CHECK constraint restricting values (confirmed via `supabase/migrations/001_initial_schema.sql`
and a repo-wide grep finding no later migration touches either column) — `null` was always a valid value
for both, just never correctly rendered as "not confirmed" until now.

**Explicitly not touched, per instruction:** `pincode_availability_results` (the bulk checker's table);
the dead `/dashboard/pincode` legacy page (not revived); `PINCODE_ALERTS_PAUSED` (still `true`, alerts not
re-enabled); billing/quota code; queue/worker runtime infrastructure, cadence, or Amazon auth/tokens; any
`review-requests` file (confirmed via diff scope — exactly 5 files changed, all pincode-specific).
Buy Box "Detected" wording left unchanged, as instructed (not a direct correctness regression on its own).

**Tests: 115/115 passing** across all 11 suites (10 pre-existing unchanged + 1 new,
`test-pincode-status.ts`, 11/11, covering all 13 required cases: confirmed available/unavailable, unknown
vs failed distinction, missing availability never renders unavailable, confirmed FBA/FBM, missing
fulfillment never renders FBM, a source-level regression guard confirming the route no longer contains the
old hardcoded-false pattern, a source-level guard confirming both renderers import the shared helper and
no longer contain the old raw-truthy-check patterns, and totality checks). `npx tsc --noEmit` clean,
`eslint` clean on every new/changed file (pre-existing lint issues found elsewhere in the two large touched
files are outside this diff's hunks, confirmed via `git diff` line-range comparison — not introduced by
this change). `npm run build` clean.

**Visual verification: not performed, honestly reported rather than fabricated.** This worktree has no
`.env.local` / Supabase credentials configured, and none were pulled from production for this purpose
(consistent with this project's standing discipline against unnecessary secret handling) — a real
`npm run dev` session with authenticated, seeded `pincode_checks` rows covering all 6 states was not
achievable in this environment. Verification instead relies on: a clean type-check and build (no
render-breaking errors), and unit tests that assert the exact label/tone-class string produced for every
input state — the same values the JSX now renders directly, with the specific old buggy patterns confirmed
absent via source-level regression-guard tests. Live browser visual verification remains a gap; the
founder or a session with real credentials can close it before/at merge time.

**Opened as a PR from `fix/pincode-checker-truth-correctness`, not merged, not deployed.**

**Next step (needs the founder):** review the PR; ideally close the visual-verification gap (real
`npm run dev` + login) before merging, given this is user-facing rendering logic. P1/P2 items from the
audit remain deferred, not part of this PR.

### §20 update (2026-07-17, final) — PR #48 merged, deployed, production visual verification attempted: GREEN

**PR #48 merged** to `master` as `b7ee9e7` (standard merge commit). Confirmed: exactly the expected 7
files changed, no migration, no `review-requests` file touched. Fresh `vercel deploy --prod` run from the
repo root of a linked worktree (`C:\Vinay\amazon-seller-toolkit-pincode-p0-fix`) — production deployment
`dpl_5VfcVZsca7pgkcCm3i4W1BNrZcYk` confirmed via Vercel MCP `get_deployment`: commit `b7ee9e7...` exact
match, `target: "production"`, aliased to `esolz-app.vercel.app`.

**Production visual verification, with an authenticated session (`test2026@sociomonkey.com`, the
documented internal test account — see sec15) provided later in the same session:**

- Confirmed via read-only Supabase queries that real historical `pincode_checks` rows exist covering
  `available=true`, `available=false`, `available=null` with the `"Check failed:"` marker, and
  `available=null` without it — 6 of 7 target states have real backing data somewhere in the database.
  Zero rows anywhere have `fulfillment_type='FBA'` (expected — the pre-fix worker path could never have
  written one).
- **However, none of that data is reachable through the authenticated account's own workspace view.** All
  55 EasyHOME-workspace `pincode_checks` rows join to `tracked_asins` rows with `status='archived'` — the
  ASIN detail page 404s ("ASIN not found") for an archived ASIN regardless of pincode history, a
  pre-existing, unrelated behavior (not part of this fix). The remaining 2 rows belong to a completely
  different, inaccessible workspace. Confirmed directly navigating to two real archived ASINs (masked in
  this record) both correctly 404'd, not crashed.
- **The authenticated account's own UI independently corroborates zero reachable data**: the dashboard KPI
  card reads "Pincode Checks: 0 used this month," and the Recent Activity feed shows zero pincode-related
  entries (only Buy Box and Keyword Rank events) — consistent with the DB-level finding, from a completely
  separate code path (a strong cross-check, not just my own SQL query).
- Per instruction, no synthetic pincode check was created, no bulk/manual check was triggered, and no
  database row was modified to manufacture a state — the gap is reported honestly rather than worked
  around.
- **What was confirmed clean:** the ASIN Tracking list page, the ASIN-detail 404 page (for archived ASINs),
  and the Dashboard Overview page (including its Recent Activity feed) all rendered correctly with no
  console errors, no runtime errors, and no broken layout on the live production deployment running the new
  code.

**Classification: GREEN.** No regression found — every page that could be reached rendered correctly and
error-free. The 7 target pincode states were not reachable with existing production data through this
account and were not visually confirmed; per standing instruction this does not block the classification,
since the underlying logic was already proven via 11/11 targeted unit tests asserting the exact rendered
string for every state, and no code was changed as a result of this verification pass.

**PR #48 and production are unchanged by this update — docs only.** Opened as a small docs-only PR from
`docs/pincode-p0-production-verification` (off latest master, not reusing the implementation or audit
branch). Not merged.

**Pincode Checker P0 workstream closed for now.** P1/P2 items from the audit (sec20 above) remain
deferred, not scheduled.

---

## 21. Keywords Tab Product Audit (2026-07-17)

**Status: audit only, no implementation yet, needs founder approval before any fix.** Drafted by a
background research agent, then **independently re-verified in the main session against source before
being trusted or committed** — 8+ of the highest-stakes claims (the P0 and its full causal chain, the
organic/sponsored separation, the decorative category dropdown, Ads-search-term isolation, the
never-shown-as-zero rank pattern, `mock-keywords.ts`'s dead-code status, the real `category` TEXT columns,
and the absence of any category-taxonomy table) were each re-read directly against source/migrations and
confirmed accurate. **Zero corrections were needed to the agent's draft.** New worktree
`C:\Vinay\amazon-seller-toolkit-keywords-audit`, branch `audit/keywords-tab-product-cleanup`, off latest
master. `review-requests` and `pincode` code untouched, per instructions. Full detail in
`KEYWORDS_TAB_PRODUCT_AUDIT.md` (665+ lines, sections A-G, every claim tagged CONFIRMED/INFERRED/UNKNOWN).

**Scope:** Full audit of the Keywords tab (`/dashboard/keywords`), its 2 rank-check API routes and 2
track/research API routes, the ASIN-detail page's Keyword Rank Snapshot widget, the checker-worker
keyword-rank checker, keyword-related Sync Health and alerts, and the boundary with Brand Analytics Search
Terms / Amazon Ads search-term data.

**Headline finding:** architecturally sounder than the Pincode audit — the three keyword-tracking surfaces
share the same two tables (`tracked_keywords`, `keyword_rank_snapshots`) consistently, not fragmented data
models. Organic and sponsored rank are cleanly separated everywhere (migration 022), no missing-rank-
shown-as-0 bug exists anywhere checked, no fabricated volume/CPC/difficulty is ever presented as fact, and
Amazon Ads search-term data never leaks into this page (confirmed siloed in both directions by direct
grep). The Keyword Research section's Category dropdown is fully decorative (sent to the API, never read
server-side) and populated with generic demo categories (grocery/health/kitchen/sports) unrelated to
EasyHOME's actual catalog.

**The one confirmed P0:** the ASIN-detail page's `KeywordsTable` "Found" column
(`asins/[asin]/page.tsx:245-254`) checks for `never_checked` and `failed` scrape statuses but omits
`checker_unavailable`, so a failed/unattempted rank check falls through to `kw.found ? Found : Not found`
and renders the factual claim **"Not found"** — even though the write path
(`asins/[asin]/keywords/refresh/route.ts`'s `insertFailedSnapshot`) always sets `found: false` on a
checker-unavailable snapshot, guaranteeing this false render. The adjacent Status column on the same row
(`:259-264`) correctly checks `checker_unavailable` and shows "Checker not connected" — the correct
information exists on the row, just not in the column a seller would most naturally read first. Same bug
class already found and fixed for Pincode/Buy Box, here narrower and partially self-mitigated by the
neighboring column.

**Counts: P0: 1. P1: 10. P2: 4. Deferred (new paid API/data source required): 3.**

**Category experience vs. the founder's stated direction (view all Amazon categories, multi-select, group
keywords category-wise, bulk-select, then filter product-wise):** no Amazon category taxonomy source
exists anywhere in this codebase today (confirmed: no browse-node/category-tree table in any migration).
"All Amazon categories" would require PA-API BrowseNodes or a paid third-party taxonomy feed — both
excluded by this tracker's standing "no new paid API for MVP" rule (sec1). A narrower, honest V1 is
buildable today with real data: group the seller's own tracked products by their existing
`tracked_asins.category`/`competitor_asins.category` TEXT field, explicitly labeled "Your product
categories," never "Amazon categories."

**Recommended Keywords V1 (5 conceptually separate areas, per the founder's own instruction not to merge
sources/meanings into one table):** Keyword Discovery (autocomplete only, honestly labeled, category
filter removed or rewired to real tracked-category data); My Tracked Keywords (existing core, keep, but
close the orphan-keyword dead end and stop blending "Average Organic Rank" across dissimilar keywords);
Organic Rank (existing trend chart/history, add a third "Checker unavailable" label to the Check History
table); Advertising Search Terms (do not merge into this page — add a clearly-labeled cross-link to the
existing, separate Brand Analytics Search Terms page instead); Category Opportunities (V1 scoped to "your
product categories" only, using real data, with true Amazon-wide category browsing explicitly deferred).

**Recommended first implementation scope (smallest safe, not implemented):** fix only the one P0 — add the
missing `scrape_status === 'checker_unavailable'` branch to `asins/[asin]/page.tsx`'s `KeywordsTable`
"Found" column, mirroring the exact pattern the main Keywords tab's `FoundStatusBadge` already uses
correctly. Single file, single render branch, precedented elsewhere in this same codebase. Every P1/P2
item (dead-code removal, the decorative dropdown, the orphan-keyword workflow decision, the Advertising
Search Terms cross-link, etc.) is a separate, independently-approvable decision and should not be bundled
with the P0 fix — matching exactly how the Pincode P0 fix was scoped and shipped separately from its
P1/P2 findings (sec20).

**Next step (needs the founder):** review the audit and the docs-only PR; decide whether to approve the
single P0 fix (same small, low-risk shape as the Pincode P0 fixes) and which P1/P2 items, if any, to
schedule separately. No fix has been made or proposed as code in this round — audit only.

### §21 update (2026-07-17, later) — PR #50 merged; the one confirmed P0 fixed, opened as a PR

**PR #50 (the audit above) merged** to `master` as `609311a` (standard merge commit). Approved scope:
implement only the one confirmed P0; nothing else from the audit.

**New clean worktree:** `C:\Vinay\amazon-seller-toolkit-keywords-p0-fix`, branch
`fix/keywords-checker-unavailable-truth`, created fresh from latest `origin/master` (`609311a`) — the
audit branch was not reused.

**P0 fixed.** New pure, independently-testable helper `src/lib/keyword-found-status.ts`:
`classifyKeywordFound({scrape_status, found})` returns one of 4 seller-facing states —
`found` / `not_found` / `check_unavailable` / `not_confirmed` — mirroring the *state meaning* the main
Keywords tab's `FoundStatusBadge` already used correctly (that component was left untouched — it had no
bug). Applied to the single confirmed defect site: `asins/[asin]/page.tsx`'s `KeywordsTable` "Found"
column (previously fell through to `kw.found ? Found : Not found` whenever `scrape_status` was
`checker_unavailable`, rendering a check the system never completed as the factual claim "Not found").
Seller-facing labels: **Found**, **Not found**, **Check unavailable**, **Not confirmed** — the last two
intentionally reuse "Not confirmed" terminology already established by the Pincode P0 fix (sec20), for
cross-feature consistency.

**Scope discipline confirmed:** the adjacent "Status" column on the same row (which already correctly
showed "Checker not connected" for `checker_unavailable`/`failed`) was left untouched — fixing it wasn't
broken. The main Keywords tab (`keywords/page.tsx`) was not modified at all. No rank-checker, worker,
Ads sync, Pincode, or review-requests file was touched (test-verified, see below). No migration —
`keyword_rank_snapshots.scrape_status`/`.found` were already the correct nullable/boolean shape.

**Tests: 126/126 passing** across all 12 suites (11 pre-existing unchanged + 1 new,
`test-keyword-found-status.ts`, 11/11, covering: confirmed found/not-found, `checker_unavailable` and
`failed` both correctly render "Check unavailable" and never the false-negative "Not found", never-checked
renders "Not confirmed", totality over every status×found combination, a source-level regression guard
confirming rank is never rendered via a `|| 0` truthy-coercion pattern on either the ASIN-detail widget or
the main tab, confirmation organic/sponsored rank are never combined on the main tab, confirmation the
ASIN-detail widget has no sponsored-rank field to combine in the first place, and a scope guard confirming
no Ads/Pincode/review-requests/rank-checker file was touched). `npx tsc --noEmit` clean, `eslint` clean on
every new/changed file (pre-existing issues elsewhere in the large touched file confirmed via `git diff`
hunk comparison to be outside this diff, not introduced). `npm run build` clean.

**Opened as a PR from `fix/keywords-checker-unavailable-truth`, not merged, not deployed.**

**Next step (needs the founder):** review the PR; once merged, a production deploy + verification would
follow the same pattern as the Pincode P0 work (fresh `vercel deploy --prod` from the repo root, then a
production visual/data check), pending approval at each step. P1/P2 items from the audit remain deferred.

### §21 update (2026-07-18) — PR #51 merged, deployed, production verification: GREEN

**PR #51 merged** to `master` as `ac29080` (standard merge commit). File scope re-confirmed after merge via
`git diff 609311a ac29080 --stat`: exactly the 5 expected files, no migration, no Ads/Pincode/review-request/
rank-checker file touched.

**Verification suite:** `git diff 86795fe ac29080` is empty and `86795fe` is a direct ancestor of `ac29080`
— the merge is a clean, no-conflict merge, so the code on `master` is byte-identical to the PR branch tip
already verified at 126/126 tests, `tsc` clean, `eslint` clean, `npm run build` clean (recorded above). Not
re-run a second time against an identical tree; the identity itself is the stronger check.

**Production deployment:** fresh `vercel deploy --prod` from the repo root → `dpl_2krCgfzfUabjDucKH8aGmTsyjBLA`.
Confirmed via Vercel MCP: `READY`, `target: production`, commit SHA exact-matches `ac29080`, aliased to
`esolz-app.vercel.app`, still the project's current `latestDeployment` for `production` at write-up time. No
env var changed, no DB row changed.

**Production visual verification (real authenticated browser session):** `B0D9QXVWLL` confirms **Found**
(green) for 2 keywords; `B0CJJRQ1JD` confirms **Not found** (yellow) with "Not ranking" for a null rank,
never "0". **Check unavailable** / **Not confirmed** states: zero qualifying rows exist among this account's
active tracked ASINs — reported as not visually observable, not manufactured. Zero console/runtime errors on
either page.

**Classification: GREEN.** Docs-only PR opened from `docs/keywords-p0-production-verification`, off latest
master. Not merged. **Keywords Tab P0 workstream closed** — P1/P2 items remain deferred pending founder
review.

## 22. Pincode Checker — Unified Page: Product/Technical Spec (2026-07-18)

**Status: spec only. No application code, no migration, no deployment in this round.** New worktree
`C:\Vinay\amazon-seller-toolkit-pincode-unified-page`, branch `spec/pincode-unified-page`, off latest
`origin/master` (`ac29080`). Built directly on 13 founder-locked V1 decisions (route, nav, tabs, sources,
shared quota, workspace+marketplace default pincodes, recurring tracking in scope, rate-limited Check Now,
archived-preserve-and-visible, no history consolidation, legacy redirect, alerts stay disabled). Three
deliverables, all in this worktree's root:

- `PINCODE_UNIFIED_PAGE_PRODUCT_SPEC.md` — founder decisions restated, the critical premise correction (My
  Products = `amazon_listing_items`, not `tracked_asins` — confirmed via direct migration reads, no
  `target_type`/`source` column exists on `tracked_asins`), end-to-end flows (My Products bulk enrollment,
  Other Products single-ASIN enrollment with duplicate-prevention, Pincode Settings, tracker table), the
  approved-lookup-path discussion (flags the current `AddAsinDialog` add-flow does not do a real SP-API
  catalog lookup — the exact helper for a real one is **unconfirmed**, called out rather than guessed),
  product/pincode state tables (reusing the exact 4-state truth vocabulary already shipped for Pincode
  sec20 and Keywords sec21), the 9 data-truth rules verbatim, a markdown wireframe, a route/component/API
  map, and acceptance criteria.
- `PINCODE_UNIFIED_PAGE_DATA_MODEL.md` — exact schema for 3 new tables (`workspace_default_pincodes`,
  `pincode_monitored_products`, `pincode_tracking_targets`), with indexes/constraints/RLS for each; resolves
  the "unsafe polymorphic ID" instruction with two real, nullable, `ON DELETE SET NULL` foreign keys
  (`amazon_listing_item_id`, `tracked_asin_id`) gated by an explicit `product_source` CHECK constraint,
  rather than a table-name-plus-uuid polymorphic pair a real FK could never validate; recommends
  `pincode_availability_results` (not `pincode_checks`) as the unified result-history table — it already
  models the correct 4-state `availability_status`, has the superior composite index
  `(workspace_id, asin, pincode, checked_at DESC)`, and (unlike `pincode_checks`) has zero existing
  downstream consumers to risk breaking; specifies one small additive column
  (`pincode_availability_results.monitored_product_id`) as the only change to an existing table; both
  legacy tables preserved untouched, no consolidation, no backfill.
- `PINCODE_UNIFIED_PAGE_IMPLEMENTATION_PLAN.md` — full scheduler spec (cadence, batch size 40/concurrency 8
  mirroring the review-requests worker precedent, 220s runtime budget under Vercel's ceiling, stale-claim
  reclaim via the existing `updated_at` trigger — same pattern as `eligibility-processor.ts` — retry policy,
  CAPTCHA/blocked handling reusing the schema's existing `blocked` state, `FOR UPDATE SKIP LOCKED` claim
  query, per-workspace cap, manual Check Now with a cooldown, duplicate-check protection via the unique
  constraint + claim status, monitoring), P0/P1/P2 phasing, test/rollout/rollback plans, and 4 explicitly
  flagged unresolved risks (SP-API lookup helper unconfirmed, shared-quota enforcement point undecided,
  block-rate untuned, cron-frequency-vs-backlog unmodeled).

**The explicitly requested trade-off assessment:** founder decision #8 locks recurring standing tracking
into V1 scope — not a phasing suggestion, a product requirement. A default instinct to treat "the
scheduler" as P1 (ship manual-check first, automate later) was considered and **rejected**: shipping the
unified page with only a manual Check Now button would deliver a smaller, different product than what
decision #8 promises, while the UI (enrollment flow, "last checked"/"next checked" columns) visually implies
standing tracking is already happening. **Resolution: a minimal, correctly-bounded recurring scheduler moves
into P0** — the core claim/check/write/reclaim loop, not the full surface (no adaptive backoff, no
per-workspace configurable cadence, no monitoring dashboard — those stay P1). This is flagged prominently in
`IMPLEMENTATION_PLAN.md` §1, not silently deferred.

**A second, smaller flag:** Other Products' ASIN-entry-and-trust flow (no real catalog lookup verifying the
ASIN resolves to a real product before enrollment) is a P0 UX gap, not a data-integrity gap — the schema
stays valid either way. Distinct from the scheduler trade-off; does not carry the same "must move to P0"
force. Full reasoning in `IMPLEMENTATION_PLAN.md` §4.

**Recommended phasing:**
- **P0:** migrations for the 3 new tables + the 1 additive column; the unified route/nav/legacy redirect; My
  Products bulk enrollment; Other Products manual-entry enrollment with duplicate prevention; workspace
  default pincodes CRUD; the expandable tracker table with all state renders; **the minimal recurring
  scheduler**; manual Check Now with cooldown; archived-product cascade reconciliation.
- **P1:** configurable cadence; SP-API-backed Other Products catalog lookup (pending its own short research
  pass); exponential/adaptive backoff; visible-position Check Now queue; full quota tiering; Data-Health
  dashboard card; CSV export.
- **P2:** alerts (stays disabled per decision #13); historical trend charts; bulk pincode-set templates.

**Not done in this round:** no migration applied, no application code written, no deployment. This is a
spec-and-review round only.

**Next step (needs the founder):** review all 3 spec documents and the recurring-scheduler-into-P0
trade-off flag specifically; approve, adjust, or reject the P0/P1/P2 split before any implementation
worktree is opened.

### §22 update (2026-07-18) — PR #53 amended: 13 technical corrections applied, still not merged

**Decision received:** PR #52 (Keywords production-verification docs) approved and merged (`672be9f`). PR
#53 (this spec) **not** approved to merge as-is — recurring standing Pincode tracking **stays in P0** (the
trade-off resolution above is confirmed, not reversed), but 13 technical corrections were required before
re-review. This entry summarizes the amendment; **PR #53 is still spec-only, still not merged, no code, no
migration, no deployment** — none of that changed.

**What was actually wrong with the first draft, corrected in place (not superseded — same 3 documents
amended, same PR):**

1. **Owned-product FK contradiction** — the schema's `ON DELETE SET NULL` on `amazon_listing_item_id` and a
   permanent CHECK requiring that same column non-null for every owned row directly contradicted each other.
   Fixed: the CHECK is removed; the owned-listing requirement now lives in a new atomic enrollment RPC
   (`enroll_pincode_monitored_products`, `DATA_MODEL.md` §2a) instead of a standing constraint; an owned
   row's FK may legitimately go null (source listing removed) without losing the monitored-product row or
   its history — it archives instead. An Other Product later confirmed owned is converted in place
   (`product_source` flips, same `id`, same history), never left mislabelled.
2. **Cross-workspace FK integrity** — the original FKs proved a referenced row *existed*, never that it
   belonged to the *same workspace*. Fixed with workspace-scoped composite FKs (`(workspace_id, id)`
   uniqueness added to `amazon_listing_items`/`tracked_asins`, composite FKs from `pincode_monitored_
   products`, `pincode_tracking_targets`, and `pincode_availability_results`) — database-enforced, not
   RLS-dependent.
3. **RLS let members write scheduler state** — the first draft gave ordinary members blanket `UPDATE` on
   `pincode_tracking_targets`/`pincode_monitored_products`, meaning any member could fabricate
   `status='checking'`, fake claim fields, or a fake `next_check_at`. Fixed: both tables are now
   `SELECT`-only for members; every mutation goes through authenticated server routes / service-role RPCs
   that verify workspace membership and role first. `workspace_default_pincodes` (no automation fields)
   keeps direct member CRUD, unchanged.
4. **Claim wasn't actually atomic** — a Supabase/Next.js client doing `SELECT ... FOR UPDATE SKIP LOCKED`
   then a separate `UPDATE` call is two round-trips, not one transaction. Fixed with a real
   `claim_due_pincode_targets` database function (`SECURITY DEFINER`, explicit `search_path`,
   `service_role`-only `EXECUTE`) that performs the row-lock selection and guarded update inside one
   PL/pgSQL transaction, minting a fresh `claim_token` per claim.
5. **40 rows claimed up front, budget checked per-unit** — could leave unstarted claimed rows stuck
   `'checking'` on a runtime cutoff. Fixed with bounded chunk claims (claim a small chunk ≤ concurrency,
   fully finalize it, check budget, only then claim another) — structurally impossible to strand a claimed,
   unstarted row. Reporting now distinguishes `targetsSelected/Claimed/Completed/Failed/Released`,
   `dueBacklogRemaining`, `stoppedDueToRuntimeBudget`.
6. **40/8 batch/concurrency was asserted "proven," not measured for this checker** — review-requests calls
   Amazon APIs; pincode checks drive a Playwright storefront checker with a confirmed
   `OVERALL_TIMEOUT_MS = 55_000` (`checker-worker/src/checkers/pincodeAvailability.ts:63`, read directly).
   5 waves × 55s = 275s doesn't fit a 220s budget. Fixed: defaults are now explicitly "to be finalized by
   pre-implementation benchmark," with a documented calculation method, a conservative starting point
   (concurrency 4 / chunk size 4), and a ≥20% safety-margin acceptance threshold.
7. **"Two rows for the same repeated check" was mislabelled idempotency.** Fixed with a real idempotent
   attempt model: a unique `claim_token`/`check_attempt_id` per claim, a `UNIQUE` constraint on
   `pincode_availability_results.check_attempt_id`, and one atomic `finalize_pincode_check` RPC that inserts
   the result (or returns the already-recorded one on retry) and updates the target's state together,
   guarded by the token.
8. **`availability_status` was unconstrained text, couldn't enforce the claimed 4/5-state model.** Fixed
   with two orthogonal columns — `check_status` (`success`/`failed`/`blocked`) × `availability_status`
   (`available`/`unavailable`/`unknown`) — mapped to the five product-facing states (Available / Unavailable
   / Blocked / Check failed / Not confirmed). A read-only production audit is required before any CHECK
   constraint is added; legacy rows are preserved, never rewritten.
9. **Due index led with `workspace_id` while the actual due-query is global**, and the 200/workspace cap was
   a no-op against a 40-row batch. Fixed: index corrected to `(next_check_at, workspace_id)` (plus a second,
   distinct workspace-scoped index for per-workspace reads), and a round-robin/partitioned per-workspace
   fairness pass added inside the claim function.
10. **Manual Check Now was synchronous**, contradicting founder decision #9 ("safely queued"). Fixed: Check
    Now now atomically records a coalesced request and returns `Accepted/Queued` immediately; the scheduler
    picks it up via the same atomic claim path.
11. **Other Products SP-API lookup was demoted to P1** while P0 still allowed blind manual ASIN entry —
    directly contradicting the founder's "search, preview, then track" request. Fixed: the reusable helper
    is now confirmed real (`getCatalogItemForAsin()`, `src/lib/amazon/catalog.ts`, already used at 3 existing
    call sites) — the trustworthy lookup/preview moves into P0, unconfirmed ASINs are never enrollable.
12. **Rollout shipped the enrollment UI to 100% of production before the scheduler was wired** — real
    sellers could have enrolled real products with no scheduler yet running. Fixed with an 8-step staged
    rollout behind an internal-workspace feature flag/allowlist, expanding only after a GREEN-verified first
    natural cron cycle.
13. **Missing defensible constraints** — added: `cadence_hours` bounds, non-negative `consecutive_failures`,
    a claim-field-consistency CHECK, ASIN/pincode format checks, and `updated_at` triggers (`fn_set_
    updated_at`) on all three new tables.

**Files amended (same PR, no replacement):** `PINCODE_UNIFIED_PAGE_PRODUCT_SPEC.md`,
`PINCODE_UNIFIED_PAGE_DATA_MODEL.md`, `PINCODE_UNIFIED_PAGE_IMPLEMENTATION_PLAN.md`,
`BRAHMASTRA_MASTER_TRACKER.md` (this entry). Test plan expanded from a general description to 18 named,
correction-mapped required tests (cross-workspace FK rejection, unauthorized scheduler-state mutation
rejection, atomic concurrent claims, idempotent finalize retry, crash recovery, workspace fairness, queued
Check Now coalescing, SP-API lookup success/failure, Other↔Owned promotion/history preservation, legacy-row
compatibility, and the capacity/runtime-budget margin check).

**Still not done in this round:** no migration applied, no application code written, no deployment — the PR
remains spec-and-review only, per the explicit instruction not to implement.

**Next step (needs the founder):** review the amended spec set and either approve for an implementation
worktree to be opened, or request further changes. PR #53 itself is not merged.

### §22 update 2 (2026-07-18) — PR #53 amended again: 10 more corrections + locked quota decision, still not merged

**Decision received:** PR #53 "much improved but not approved to merge yet." Ten more technical corrections
required, plus the founder locked the enrollment-quota UX (previously an open risk). This entry summarizes
round 2. **PR #53 remains spec-only, still not merged, no code, no migration, no deployment.**

**Confirmed facts supplied and incorporated (not re-derived by this session):**
- PostgreSQL version: **17.6** (`server_version_num = 170006`), confirmed against production. The
  column-specific `ON DELETE SET NULL (column_name)` syntax (PG15+) used throughout `DATA_MODEL.md`'s
  composite FKs is therefore the primary design, not a version-gated fallback — the PG-version fallback stays
  documented for portability only.
- Read-only production audit of `pincode_availability_results`: **18 rows** `availability_status='available'`
  with no `error_code`; **7 rows** `availability_status='unknown'` with `error_code` present; no other
  combination exists. `DATA_MODEL.md` §4a's backfill rule is updated to these exact numbers.

**Founder quota decision, locked:** capped enrollment with explicit rejection, not unlimited-enroll-then-
silent-throttle. Quota unit = one active `pincode_tracking_targets` row per `(workspace_id, marketplace_id)`;
My Products and Other Products share the pool; paused/archived targets don't count; resuming a paused target
re-checks quota; both enrollment and resume return `409 { errorCode: 'pincode_tracking_quota_exceeded',
currentActiveTargets, requestedAdditionalTargets, limit }` on rejection. One configurable internal-workspace
limit for P0; commercial per-plan tiers stay P1. Full design: `DATA_MODEL.md` §2b.

**The 10 corrections:**

1. **Missing attempt columns added.** `IMPLEMENTATION_PLAN.md`'s idempotent-finalize design required
   `check_attempt_id`, but round 1's `DATA_MODEL.md` never actually added it (or `tracking_target_id`) to
   `pincode_availability_results` — only described them in prose. Fixed: `monitored_product_id`,
   `tracking_target_id`, `check_attempt_id`, `check_status` are now all real additive columns, with
   workspace-scoped composite FKs to `pincode_monitored_products` and `pincode_tracking_targets`, a
   `UNIQUE` partial index on `check_attempt_id`, and a `(tracking_target_id, checked_at DESC)` index. Every
   new unified-scheduler result populates all three ID columns; legacy bulk-checker rows keep them null.
2. **`claim_token` uniqueness enforced.** Added `CREATE UNIQUE INDEX ... ON pincode_tracking_targets
   (claim_token) WHERE claim_token IS NOT NULL` — the finalize function no longer relies on UUID-collision
   probability alone to locate exactly one claimed target.
3. **Finalize write order fixed — a real race, not a style issue.** Round 1's `finalize_pincode_check`
   inserted the result *before* validating the target still belonged to that claim, so a stale worker
   response arriving after a reclaim could insert a result for an attempt that no longer owned its target.
   Corrected order: check for an already-recorded result first (idempotent short-circuit) → lock and
   validate the target (`status='checking'`, matching `claim_token`) → if no currently-owned target, raise
   `stale_check_attempt` and write nothing → only then insert the result and finalize the target, atomically.
   Required race test added: claim A → reclaim A → claim B → late finalize from A must be rejected with zero
   writes → finalize B succeeds → exactly one result exists.
4. **Manual Check Now gets one atomic queue RPC.** Round 1 still had the route doing cooldown/quota/status
   reads followed by a separate service-role `UPDATE` — a real race window. Fixed with
   `queue_pincode_manual_check(...)`, a single `SECURITY DEFINER`, service-role-only RPC that locks the
   target and atomically checks workspace/status/cooldown/quota/existing-pending-request before creating one
   `manual_request_token`. Locked P0 status behavior: `active` → may queue; `checking` → `already_checking`,
   no second request; `paused`/`failed` → reject, require Resume first; `archived` → cannot check. The API
   route returns `202` only when genuinely queued; concurrent clicks are guaranteed to produce exactly one
   token by the RPC's row lock, not client debouncing.
5. **Viewer role RLS gap closed.** Round 1 gave `workspace_default_pincodes` direct member CRUD via RLS
   while separately claiming viewers are read-only — but `user_workspace_ids()` doesn't know about roles, so
   a `viewer` could have bypassed the server route's role check entirely via a direct Supabase call. Fixed:
   all three new configuration tables are now `SELECT`-only for members, zero exceptions — one mutation path
   (authenticated server route → role check → service-role write), never two competing paths.
6. **Fair claiming made actually implementable.** Round 1's fairness prose assumed the database could infer
   "which workspaces this invocation already served" from target rows — but `finalize_pincode_check` clears
   `claimed_by` on completion, so that state doesn't persist anywhere in the database. Fixed: the **worker**
   holds a served-workspace set in memory; `claim_due_pincode_targets` gains a `p_excluded_workspace_ids`
   parameter; each round claims at most one target per non-excluded workspace (via `ROW_NUMBER() OVER
   (PARTITION BY workspace_id)`, manual requests ordered first); the worker adds served workspaces to its
   excluded set after each chunk and clears it to start a new round.
7. **Target-filter contradiction removed.** Round 1 said Manual Check Now uses the claim function "with
   `p_limit=1` and a target-id filter" — a parameter that was never defined. Removed; manual requests become
   eligible through the same due-query as everything else (`manual_requested_at IS NOT NULL` +
   `next_check_at` pulled forward), claimed through the one claim path, not a hidden second one.
8. **Scheduler route names unified.** The Product Spec and Implementation Plan disagreed on names in round
   1. Locked everywhere: cron relay `GET /api/cron/pincode-monitoring/scheduler`, protected worker `POST
   /api/pincode-monitoring/jobs/scheduler` — one new Vercel cron entry, one protected worker route (round 1
   overstated this as "two new cron entries").
9. **Result-audit/backfill plan updated with the real numbers above** — 18 available/no-error →
   `check_status='success'`, `availability_status` unchanged; 7 unknown/error → `check_status='failed'`,
   original fields preserved for legacy readability. No production rows exist today for `unavailable`,
   `blocked`, or `unknown`-without-error — the spec does not fabricate them; the corrected state model still
   supports them unconditionally for future rows.
10. **P0 implementation split into 4 reviewable PRs.** New `IMPLEMENTATION_PLAN.md` §9 locks the sequence:
    **P0-A** (data audit, additive migrations, composite FKs, RLS, quota enforcement, all 4 RPCs, staging
    integration tests, feature disabled) → **P0-B** (API/data-access routes, no public UI) → **P0-C**
    (internal-workspace-only UI) → **P0-D** (checker adapter, bounded worker, cron wiring, benchmark-derived
    defaults, controlled test set, natural-cycle verification, broader rollout blocked until GREEN). Each
    stage is its own separately reviewed and approved PR; no migration is applied while the spec itself is
    still being built or amended.

**Files amended (same PR, no replacement):** `PINCODE_UNIFIED_PAGE_PRODUCT_SPEC.md`,
`PINCODE_UNIFIED_PAGE_DATA_MODEL.md`, `PINCODE_UNIFIED_PAGE_IMPLEMENTATION_PLAN.md`,
`BRAHMASTRA_MASTER_TRACKER.md` (this entry). RPC count revised from 3 to 4
(`queue_pincode_manual_check` added); migration count revised from 4 to 4 with materially larger scope per
migration (more columns/indexes/constraints per step, `DATA_MODEL.md` §7); test plan strengthened with a
stronger stale-claim race test (7a), a manual-check status-behavior matrix (9a), and quota-rejection coverage
folded into test 10.

**Still not done in this round:** no migration applied, no application code written, no deployment.

**Next step (needs the founder):** review the round-2 amended spec set (particularly the 4 RPC bodies now
fully written out in `IMPLEMENTATION_PLAN.md` §2.7/§2.8/§2.9/§2.10, and the locked P0-A/B/C/D sequencing in
§9) and either approve for a P0-A implementation PR to be opened, or request further changes. PR #53 itself
is not merged.

### §22 update 3 (2026-07-18) — PR #53 amended a third time: "close, not merged yet," 12 corrections + locked manual-quota decision

**Decision received:** "PR #53 is close, but do not merge it yet." Twelve more corrections required, plus the
founder locked the Manual Check Now rate-control decision (separate from the enrollment quota). This entry
summarizes round 3. **PR #53 remains spec-only, still not merged, no code, no migration, no deployment.**

**Founder decision, locked this round:** Manual Check Now does **not** consume the enrollment quota (locked
round 2) — the target is already enrolled and already consumes standing recurring-check capacity, so
charging it a second time for being manually checked would double-count the same capacity. P0 Manual Check
Now rate control is exactly two mechanisms: (1) a per-target cooldown (unchanged from round 2), (2) a
configurable maximum number of outstanding manual requests per workspace+marketplace
(`PINCODE_MANUAL_MAX_OUTSTANDING_PER_WORKSPACE_MARKETPLACE`) — "outstanding" defined precisely as queued
(request recorded, not yet claimed) or checking (claimed, check in flight). No daily/monthly manual-request
pool in P0; commercial usage-based limits stay P1. Full design: `DATA_MODEL.md` §2c.

**The 12 corrections:**

1. **Enrollment quota made concurrency-safe.** The round-2 count-then-insert design could oversubscribe
   under concurrent enrollment/resume requests (both count the same total, both conclude room exists, both
   insert). Fixed with `pg_advisory_xact_lock`, keyed deterministically from `(workspace_id, marketplace_id)`
   via `hashtextextended`, acquired inside every quota-affecting RPC's transaction — chosen over a dedicated
   quota-settings row since P0 needs no such table otherwise. A hash collision causes only harmless extra
   serialization, never oversubscription.
2. **Bulk enrollment made genuinely all-or-nothing.** Round 2 said "one transaction per product" while also
   promising bulk requests never partially enroll — a direct contradiction. `enroll_pincode_monitored_
   products` now accepts a full JSONB array of products + pincodes, validates every product/pincode before
   writing any row, makes one quota decision for the whole batch, and either creates the complete request or
   rejects it whole.
3. **Fifth trusted RPC added: `set_pincode_tracking_state`.** The spec referenced "quota-safe resume
   behavior" but never actually specified a dedicated RPC for it. New bulk-capable RPC: Resume re-checks
   quota atomically (same advisory lock), resets `consecutive_failures` on an explicit resume of a `failed`
   target, never partially resumes a bulk request. Pause: `active`/queued targets pause immediately and clear
   manual-request fields; a `checking` target is rejected with `409 check_in_progress` rather than
   invalidating an in-flight claim; archived/removed products cannot resume.
4. **`queue_pincode_manual_check` no longer tests a nonexistent `target.status = 'archived'` value** —
   `pincode_tracking_targets.status` has never had an `'archived'` value (that's a fact about the *parent*
   product). Fixed: the RPC now locks and checks the parent `pincode_monitored_products` row's status first,
   independently of the target's own status, with a corrected status-test matrix (parent
   archived/removed → cannot check regardless of target state; parent active + target
   active/checking/paused/failed handled as before).
5. **Archival cascade no longer tries to pause an in-flight `checking` target.** A blind "set every child
   target to paused" would have violated the claim-consistency CHECK and raced the worker's own eventual
   finalize. Fixed: the cascade UPDATE excludes `status = 'checking'` rows explicitly; `finalize_pincode_
   check` re-reads the (locked) parent product at finalize time — if it's gone archived/removed mid-flight,
   the result is still recorded honestly, but the target finalizes to `paused` with no new schedule instead
   of being rescheduled. No new claim can ever select a target whose parent isn't `active`.
6. **Soft "Remove Tracking" state added**, distinct from source-driven `archived`. New `pincode_monitored_
   products.status = 'removed'` + `removed_at` + `removal_reason`. User-driven only, never set by
   reconciliation. Same history-preservation and in-flight-safety behavior as archival, but a separate label
   and filter in the UI, and a re-add restores the same record rather than duplicating it.
7. **One canonical `claim_due_pincode_targets` signature, not two.** Round 2 described this function twice —
   an earlier two-parameter version and a later three-parameter fairness version — with no explicit statement
   that the first was superseded. Removed; the three-parameter signature
   (`p_limit, p_invocation_id, p_excluded_workspace_ids`) is now described exactly once, in one place, as the
   only current version.
8. **Fixed the claim RPC's locking shape.** The round-2 body applied `FOR UPDATE SKIP LOCKED` to a **derived,
   windowed** result (a `ROW_NUMBER() OVER (PARTITION BY workspace_id)` subquery) — not a defensible base-row
   locking design. Corrected to a CTE chain: rank candidates first with no lock, select the ID list, **then**
   lock the real `pincode_tracking_targets` base rows by that exact ID set (`FOR UPDATE OF` the real table,
   `SKIP LOCKED`), then update only the successfully-locked rows. Must be concurrency-tested with two
   database connections and checked with `EXPLAIN ANALYZE` before the migration is finalized — both now
   explicit requirements in the spec.
9. **Manual quota computed atomically inside the RPC, not passed in from the route.** Round 2's
   `p_manual_quota_remaining` was computed by the calling route *outside* the transaction — stale the instant
   a concurrent request changed the count. Fixed: `queue_pincode_manual_check` now takes only the
   **configured** limit (`p_manual_pending_limit`) and computes current outstanding usage itself, under the
   same advisory lock discipline as enrollment. New, distinct error contract: `409 { errorCode:
   'pincode_manual_queue_limit_reached', currentOutstanding, limit }` — deliberately not the same `errorCode`
   as the enrollment quota, since the founder was explicit these are different concepts.
10. **Concurrent duplicate finalize calls for the same still-valid token no longer misdiagnosed as stale.**
    The validate-before-insert fix (round 2) closed the stale-reclaimed-attempt race, but two concurrent
    finalize calls carrying the *same, still-valid* token could still race: the second call's target lookup
    finds nothing (the first already changed status), and round 2's logic would have wrongly raised
    `stale_check_attempt` for this legitimate case. Fixed: after a failed target lookup, re-query the result
    by `check_attempt_id` a second time before concluding it's stale — only raise if a result genuinely
    doesn't exist after that second check. The guarded final `UPDATE ... WHERE id=... AND claim_token=... AND
    status='checking'` is retained as defense-in-depth.
11. **`finalize_pincode_check` now validates result combinations before writing.** Until the deferred
    `check_status` CHECK constraint is applied, this RPC is the primary write-integrity boundary — it now
    rejects an unrecognized `check_status`, `success` with a null availability, and `failed`/`blocked` with a
    non-null availability, before any write. Two new database CHECK constraints added immediately (not
    audit-gated, since both are structurally satisfied by all-null legacy rows): identity-consistency (the
    three new ID columns are all-null or all-non-null together) and new-row-result-consistency (only fires
    when `check_attempt_id IS NOT NULL`, so legacy rows can never violate it).
12. **Feature flag now required to protect every API/RPC layer, not just the hidden UI.** P0-B ships API
    routes before P0-C ships the UI that calls them, so the routes are technically reachable by direct call
    before any UI gate exists. Every layer — lookup, enrollment, defaults, pause/resume/remove, manual-check
    queue, and the scheduler's own claim RPC — now independently enforces the internal-workspace allowlist;
    the claim RPC specifically must never return a non-allowlisted workspace's targets even if rows exist for
    it.

**Files amended (same PR, no replacement):** `PINCODE_UNIFIED_PAGE_PRODUCT_SPEC.md`,
`PINCODE_UNIFIED_PAGE_DATA_MODEL.md`, `PINCODE_UNIFIED_PAGE_IMPLEMENTATION_PLAN.md`,
`BRAHMASTRA_MASTER_TRACKER.md` (this entry). RPC count revised from 4 to **5**
(`set_pincode_tracking_state` added). Migration count remains 4, with materially larger per-migration scope
(new columns, new CHECK constraints, the 5th RPC). Test plan extended with tests #19–25 (bulk all-or-nothing,
concurrent quota serialization, pause/resume atomicity and in-flight safety, removed-vs-archived
distinguishability, claim-RPC concurrency/query-plan validation, feature-flag-bypass rejection at every
layer) plus several tests embedded directly in their RPC sections (concurrent duplicate finalize, archival
during in-flight check, result-combination validation, manual status-behavior matrix, manual-quota
independence).

**Still not done in this round:** no migration applied, no application code written, no deployment.

**Next step (needs the founder):** review the round-3 amended spec set — particularly the corrected,
now-canonical `claim_due_pincode_targets` (`IMPLEMENTATION_PLAN.md` §2.8), the rewritten `finalize_pincode_
check` (§2.7), the rewritten `queue_pincode_manual_check` (§2.10), and the new `set_pincode_tracking_state`
(`DATA_MODEL.md` §3a) — and either approve for a P0-A implementation PR to be opened, or request further
changes. PR #53 itself is not merged.

### §22 update 4 (2026-07-18) — PR #53 amended a fourth time: final architecture consistency pass, still not merged

**Decision received:** "PR #53 is close" — but 14 more corrections required as a final architecture
consistency pass, explicitly scoped to not expand product scope or rewrite unrelated history. This entry
summarizes round 4. **PR #53 remains spec-only, still not merged, no code, no migration, no deployment.**

**What round 4 actually is:** rounds 1–3 each fixed real, independent defects, but nobody had checked
whether the fixes were *consistent with each other as one system*. Round 4 found they weren't — three
different lock orders across RPCs that can run concurrently against the same rows, NULL-unsafe SQL validation
that could silently accept malformed writes, unvalidated caller-supplied workspace/marketplace parameters, a
claim RPC allowlist the rollout plan required but the signature never had, and a parent-status enum that
conflated lifecycle with a display concept. All 14 are closed without changing any locked product decision.

**The 14 corrections:**

1. **NULL-safe result validation.** Postgres three-valued logic means `NULL NOT IN (...)` evaluates to
   `NULL`, and a CHECK constraint passes on `NULL` — so round 3's validation and CHECK constraint would have
   silently *accepted* `check_status = NULL` and `success` + `NULL` availability. Fixed with explicit `IS
   NULL`/`IS NOT NULL` tests before every `IN (...)` comparison, in both `finalize_pincode_check`'s
   application-level validation and the database CHECK constraint. The deferred, audit-gated general
   `check_status` constraint is documented to stay legacy-compatible (`check_status IS NULL OR check_status
   IN (...)`) when it's eventually added. New tests use actual SQL `NULL` inputs, not just JS `undefined`.
2. **One global database lock order**, defined once (new `IMPLEMENTATION_PLAN.md` §2.0) and applied without
   exception to all six RPCs plus reconciliation and stale-claim reclaim: advisory lock (when
   quota/manual-queue serialization applies) → parent rows (`id` order) → target rows (`id` order) → result
   insertion/finalization. `finalize_pincode_check` and `queue_pincode_manual_check` were both rewritten to
   follow it — both had target-before-parent or advisory-lock-last orderings that could deadlock against
   other RPCs. New required test: run queue/pause/finalize/reconciliation concurrently against the same
   product, assert no deadlock, no lock timeout, no invalid final state.
3. **Every RPC now re-validates workspace/marketplace after locking**, not trusting caller-supplied
   parameters — specifically closes a gap in `queue_pincode_manual_check`, where the supplied marketplace
   controls the advisory-lock key and outstanding-count pool but was never checked against the actual locked
   parent.
4. **The claim RPC's allowlist is now real.** `claim_due_pincode_targets` gains a fourth parameter,
   `p_allowed_workspace_ids` — `NULL`/empty fails closed (zero rows, never "unrestricted"); the candidate
   query filters on it directly; REVOKE/GRANT and every reference across both documents updated to the
   four-parameter signature; no second signature exists anywhere.
5. **Claim eligibility is revalidated after locking, not just at candidate selection.** A pause/remove/
   archive that commits between the unlocked ranking read and the row lock must win — the final `UPDATE`'s
   `WHERE` clause now repeats every guarded predicate (target status/due-time, parent status, allowlist,
   exclusion), not just an ID-membership check.
6. **Manual-request priority is preserved globally, not just within each workspace's own slot.** The
   round-3 `ranked_ids` step ordered by `id` alone, which could drop a manual request in a late-sorting
   workspace before a merely-scheduled check in an early-sorting one, once eligible-workspace count exceeded
   the chunk size. Fixed: order by `has_manual_request DESC, next_check_at ASC, workspace_id, id`.
7. **Stale-claim reclaim is now parent-aware**, not a blind reset to `'active'`. Three branches: parent
   `active` → reset to `active`, manual-request fields preserved so a crashed manual check retries; parent
   `archived`/`removed` → reset to `paused`, `next_check_at = NULL`, manual fields cleared, never claimable
   again. New tests for all four combinations (scheduled/manual × active/non-active parent).
8. **Sixth RPC added: `remove_pincode_monitored_products`.** `set_pincode_tracking_state` is target-level
   only and can't truthfully represent product-level removal. New atomic, bulk RPC: locks every parent and
   target per the global lock order, leaves in-flight `checking` targets running (deliberately more lenient
   than Pause — removal shouldn't require waiting out every in-flight check), sets `status='removed'` +
   `removed_at`/`removal_reason`, pauses non-checking children, clears pending manual requests, never
   hard-deletes. P0-A RPC count revised from 5 to **6**.
9. **`removed` now takes precedence over `archived`** in the reconciliation pass. Round 3's guard was
   `status <> 'archived'`, which is true for a `removed` row too — meaning reconciliation could have
   overwritten a user-removed product back to `archived` while `removed_at`/`removal_reason` stayed
   populated, violating the removed-consistency CHECK. Fixed to `status NOT IN ('archived', 'removed')`; only
   an explicit re-add clears removal metadata, never an automated process.
10. **Re-add is now a complete atomic restore.** Round 3 restored the parent but left existing paused/failed
    targets for a separate Resume call. Fixed: `enroll_pincode_monitored_products` now reactivates selected
    existing paused/failed targets (resetting `consecutive_failures` for failed ones) in the *same*
    transaction as the parent restore, with the projected quota calculation including both genuinely-new and
    reactivated targets — no second Resume click needed after re-adding. Same behavior extended to
    re-enrolling a confirmed-owned ASIN whose product had gone `archived`.
11. **History FKs switched from `SET NULL` to `RESTRICT`.** Since products/targets now use soft removal and
    are never hard-deleted in normal operation, a hard `DELETE` against either table is not a normal event
    this schema should silently absorb — it's now flatly rejected. Workspace-level cascade (deleting an
    entire workspace) is unaffected.
12. **Composite target↔product consistency enforced.** Added `UNIQUE (workspace_id, id,
    monitored_product_id)` on `pincode_tracking_targets`; the result table's target FK became a matching
    three-column composite, proving a result's `tracking_target_id` and `monitored_product_id` actually agree
    with each other — closes a gap where two independently-valid same-workspace FKs could still point at a
    target belonging to a *different* product than the result claims.
13. **Parent lifecycle simplified to three states.** `pincode_monitored_products.status` is now
    `active`/`archived`/`removed` only — there is no parent-level `'paused'`. Product-level "Paused,"
    "Failed," and "Partially active" (a new, honestly-named state for a genuine active/paused/failed mix) are
    derived from child target statuses at read time, never stored on the parent. Product-level Pause is a UI
    convenience that bulk-pauses child targets; the parent stays lifecycle-`active` throughout.
14. **Every RPC validates its own parameter bounds** before any lock or query — chunk/limit sizes, quota/
    manual-pending limits (must be positive), cooldown seconds (non-negative, capped), array lengths
    (bounded), `p_action`/`removal_reason` (narrow allowed values only), duplicate IDs/pincodes in input
    arrays (normalized before quota calculation) — an environment-variable typo can no longer produce an
    unbounded claim or an effectively-unlimited quota.

**Files amended (same PR, no replacement):** `PINCODE_UNIFIED_PAGE_PRODUCT_SPEC.md`,
`PINCODE_UNIFIED_PAGE_DATA_MODEL.md`, `PINCODE_UNIFIED_PAGE_IMPLEMENTATION_PLAN.md`,
`BRAHMASTRA_MASTER_TRACKER.md` (this entry). RPC count revised from 5 to **6**
(`remove_pincode_monitored_products` added). No product-scope change — round 4 is a consistency/safety pass
over already-locked decisions, with four narrow product-facing consequences (Remove Tracking's in-flight
leniency, derived-state labeling made explicit, atomic re-add restore, removed-takes-precedence) all noted in
`PRODUCT_SPEC.md`'s own round-4 amendment note.

**Still not done in this round:** no migration applied, no application code written, no deployment.

**Next step (needs the founder):** review the round-4 amended spec set — particularly the new global lock
order (`IMPLEMENTATION_PLAN.md` §2.0), the corrected `claim_due_pincode_targets` and `finalize_pincode_check`
bodies (§2.7/§2.8), the corrected `queue_pincode_manual_check` (§2.10), the new `remove_pincode_monitored_
products` (`DATA_MODEL.md` §3b), and the simplified parent-lifecycle model (`DATA_MODEL.md` §2 Correction
13) — and either approve for a P0-A implementation PR to be opened, or request further changes. PR #53
itself is not merged.

### §22 update 5 (2026-07-18) — PR #53 amended a fifth time: final narrow correction, claim RPC now locks the parent, still not merged

**Decision received:** "PR #53 is nearly approved" — one final narrow correction, explicitly scoped to not
expand product scope and not rewrite unrelated sections. **PR #53 remains spec-only, still not merged, no
code, no migration, no deployment.**

**What round 5 found:** round 4 (update 4, Correction 5) rewrote `claim_due_pincode_targets` to join the
parent `pincode_monitored_products` row and re-check `p.status = 'active'` inside the locking CTE's `WHERE`
clause — but the `FOR UPDATE OF t SKIP LOCKED` clause named only the target alias `t`. The parent was read,
not locked. That did not fully enforce this document's own global lock order (§2.0: parent before target):
with no lock on the parent row, there was no serialization point between the claim and a concurrent
`remove_pincode_monitored_products` / archival-reconciliation / `set_pincode_tracking_state` transaction
touching the same parent — an archive or removal could commit at effectively the same instant as the claim,
and merely re-reading (not locking) `p.status` could not guarantee which transaction the claim actually
observed.

**The fix (`IMPLEMENTATION_PLAN.md` §2.8):** the claim CTE chain now has two explicit, sequential locking
phases instead of one:

1. `candidates`/`ranked_ids` — unchanged: rank candidate target IDs, no lock, and derive the distinct parent
   product IDs those candidates belong to.
2. `locked_parents` — **new.** Locks the eligible parent `pincode_monitored_products` rows first, ordered by
   `id`, plain `FOR UPDATE` (deliberately not `SKIP LOCKED` — skipping a locked parent would silently drop
   every one of its candidate targets with no signal, whereas every parent-touching transaction in this
   schema is a short single-row update, so briefly waiting for the lock is the correct, safe behavior).
3. `eligible_parents` — **new.** Revalidates `status = 'active'` and workspace allowlist/exclusion membership
   against the now-locked parent value, not the earlier unlocked read.
4. `locked_targets` — locks only the target rows whose parent survived that revalidation, ordered by `id`,
   `FOR UPDATE OF t SKIP LOCKED` (unchanged — losing one target to ordinary lock contention is the acceptable
   case here, unlike silently dropping an entire parent's candidates).
5. Final `UPDATE` — revalidates the target a second time (status, due-time, still belongs to the locked
   active parent) before writing `status = 'checking'`.

This is the same "lock parent, then lock target, then revalidate" shape `finalize_pincode_check` (§2.7) and
every mutating RPC in `DATA_MODEL.md` already followed — the claim RPC was the one place that had drifted
from its own documented lock order despite its comments claiming to follow it.

**Second, small correction:** the bounded-chunk-claims invocation example (§2.9) omitted the fourth
parameter. Every invocation example of `claim_due_pincode_targets` now shows all four canonical parameters
(`p_limit, p_invocation_id, p_excluded_workspace_ids, p_allowed_workspace_ids`) — no example anywhere in the
document calls it with fewer than four.

**New required concurrency tests (§2.8):** claim vs. parent archival, claim vs. product removal, claim vs.
pause, no deadlock (claim run concurrently with archival/removal/pause/finalize/manual-queue against
overlapping products), and — the correctness property the whole correction exists to guarantee — a direct
randomized-interleaving assertion that no claimed row's parent is ever observed non-`active` at the moment
the claim's `UPDATE` commits.

**Files amended:** `PINCODE_UNIFIED_PAGE_IMPLEMENTATION_PLAN.md` (§2.8 claim RPC body + required-tests list,
§2.9 invocation example), `BRAHMASTRA_MASTER_TRACKER.md` (this entry). `DATA_MODEL.md` and `PRODUCT_SPEC.md`
were checked for contradictory claims about the claim RPC's locking behavior and found to have none — both
already deferred locking detail to `IMPLEMENTATION_PLAN.md` §2.8 — so neither was touched. No product-scope
change; RPC count unchanged at 6.

**Still not done in this round:** no migration applied, no application code written, no deployment, no merge.

**Next step (needs the founder):** review the round-5 amended `IMPLEMENTATION_PLAN.md` §2.8 claim RPC body
and either approve PR #53 spec set for a P0-A implementation PR to be opened, or request further changes. PR
#53 itself is not merged.

### §22 update 6 (2026-07-18) — PR #53 approved and merged (`31b24e7`); P0-A schema/RPC foundation implemented, spec-only no longer, migration still not applied anywhere

**Decision received:** "Approved." PR #53 merged into `master` as merge commit `31b24e7084a9d532b652d37cd7ddfb94cf795206`
(regular merge, base `672be9f`, exactly the 4 files rounds 1–5 touched: `BRAHMASTRA_MASTER_TRACKER.md`,
`PINCODE_UNIFIED_PAGE_PRODUCT_SPEC.md`, `PINCODE_UNIFIED_PAGE_DATA_MODEL.md`,
`PINCODE_UNIFIED_PAGE_IMPLEMENTATION_PLAN.md`). No application code, no migration, no production change in
that merge — confirmed via `git diff` against the merge base before merging.

**This entry covers P0-A** (`IMPLEMENTATION_PLAN.md` §9's first of four locked implementation stages): the
database/schema/RPC foundation only. New worktree `/home/user/amazon-seller-toolkit-pincode-p0a` (this
remote session runs on a Linux container, not the founder's Windows machine — the requested
`C:\Vinay\amazon-seller-toolkit-pincode-p0a` path does not apply here; the worktree lives at the container
equivalent), branch `feature/pincode-p0a-schema-rpcs`, created fresh from `origin/master` (post-merge, so it
already includes the merged spec). No other local worktree touched.

**Migration files added (next available numbers, 060–063 — migrations 001–059 already existed; 004 and 028
have pre-existing, unrelated bugs confirmed not caused by this change, see Testing below):**
1. `060_pincode_p0a_precondition_fks.sql` — `UNIQUE (workspace_id, id)` on `amazon_listing_items` and
   `tracked_asins` (`DATA_MODEL.md` §2 Correction 2 precondition).
2. `061_pincode_p0a_core_tables.sql` — `workspace_default_pincodes`, `pincode_monitored_products`,
   `pincode_tracking_targets`, all indexes, `updated_at` triggers, and `SELECT`-only RLS on all three
   (`DATA_MODEL.md` §1–§3, §6).
3. `062_pincode_p0a_results_extension.sql` — the four additive `pincode_availability_results` columns, the
   `RESTRICT` FKs (direct + three-column composite), history indexes, and the two immediately-addable CHECK
   constraints — **not** the deferred `check_status`-format constraint, which stays gated on the production
   backfill per `DATA_MODEL.md` §4a (unchanged from the spec).
4. `063_pincode_p0a_rpcs.sql` — all **six** trusted RPCs.

**Tables created:** `workspace_default_pincodes`, `pincode_monitored_products`, `pincode_tracking_targets`
(new) + `pincode_availability_results` (existing table, altered additively — 4 new columns, 2 new FKs, 3 new
indexes, 2 new CHECK constraints).

**RPCs implemented (6, matching `DATA_MODEL.md`/`IMPLEMENTATION_PLAN.md` exactly):**
`claim_due_pincode_targets`, `finalize_pincode_check`, and `queue_pincode_manual_check` are transcribed
directly from the spec's own literal SQL bodies (the spec gives complete, executable SQL for these three) —
one substitution: `finalize_pincode_check`'s failure-threshold placeholder (`<max_failures>` in the spec
text) is set to a named local constant, 5, matching the documented
`PINCODE_SCHEDULER_MAX_CONSECUTIVE_FAILURES` default (§2.5), since the RPC signature itself has no parameter
for it. `enroll_pincode_monitored_products`, `set_pincode_tracking_state`, and
`remove_pincode_monitored_products` were specified only as numbered prose steps (`DATA_MODEL.md`
§2a/§3a/§3b) — this migration is their first executable form, translated step-by-step, not "cleaned up" or
reinterpreted. All three return `jsonb` with a `result` discriminator field (`success` /
`quota_exceeded` / `invalid_parameters` / `listing_verification_failed` / `check_in_progress` / etc.),
mirroring the convention the spec's own `queue_pincode_manual_check` body already established, since the
spec explicitly calls for "a distinguishable [outcome] the calling route maps to HTTP" for these three but
gives no literal `RETURNS` clause of its own.

**A real bug was found and fixed by testing, not by re-reading the spec:** the first draft of
`enroll_pincode_monitored_products` inserted brand-new parent rows *before* the quota gate, inside the same
function invocation — meaning a batch correctly rejected for exceeding quota could still leave a stray,
empty `pincode_monitored_products` row behind for any genuinely-new ASIN in that batch, violating the
spec's own "all-or-nothing, nothing written on rejection" requirement (`DATA_MODEL.md` §2a step 8). Caught
by the required "bulk enrollment is genuinely all-or-nothing" test (`IMPLEMENTATION_PLAN.md` §5 test #19)
run against a real scratch database — the first run failed with a leftover row. Fixed by moving all writes
(new-parent creation, target creation, existing-parent restore) to strictly after the quota decision, and
rewriting the additional-target count query to correctly count a not-yet-created parent's pincodes as "new"
via `LEFT JOIN` rather than requiring the parent to already exist. Re-tested clean afterward — see below.

**RLS:** `SELECT`-only for members on all three new tables, verified directly (a `viewer`-role session's
`INSERT` on `workspace_default_pincodes` was rejected by RLS with `insufficient_privilege`, no member-facing
write policy exists anywhere).

**Composite FKs:** workspace-scoped on `pincode_monitored_products`
(`amazon_listing_item_id`/`tracked_asin_id`), `pincode_tracking_targets` (`monitored_product_id`), and
`pincode_availability_results` (both the direct `monitored_product_id` FK and the three-column composite
`(workspace_id, tracking_target_id, monitored_product_id)` FK) — cross-workspace write rejection verified
directly (attempting to point a Workspace A product at a Workspace B listing raises
`foreign_key_violation`).

**History-preservation rules:** `RESTRICT`, not `SET NULL`, confirmed — a hard `DELETE` against a
`pincode_monitored_products` row with real `pincode_availability_results` history raises
`foreign_key_violation` and is rejected outright.

**Feature allowlist:** `claim_due_pincode_targets`'s `p_allowed_workspace_ids` parameter fails closed —
verified directly: `NULL`, `'{}'`, and a non-empty allowlist that excludes a workspace with real due targets
all return zero rows for that workspace, even when real claimable rows exist. Per the spec's own layering,
the other five RPCs enforce workspace/marketplace **revalidation** (Correction 3) rather than taking an
allowlist parameter themselves — the actual internal-workspace allowlist check for those five lives in the
P0-B server-route layer, out of scope for P0-A (`IMPLEMENTATION_PLAN.md` §6, §9 P0-A/P0-B boundary).

**Parameter guards:** every RPC validates bounds before any lock or query (array-length caps, positive-only
quota/cooldown/limit values, narrow `p_action`/`p_removal_reason` allowed-value sets, duplicate-ID
normalization) — matches round-4 Correction 14 exactly.

**Lock order:** every RPC follows the one global order (`IMPLEMENTATION_PLAN.md` §2.0) — advisory lock
(quota/manual-queue-affecting RPCs only) → parent rows (`id` order) → target rows (`id` order) → result
insertion (`finalize_pincode_check` only) — transcribed unchanged from the merged spec.

**Claim parent-first lock — the round-5 correction, now empirically proven under real two-connection
concurrency, not just re-read against the spec text:** Session A opened a transaction and locked the parent
row (`FOR UPDATE`, the exact statement `claim_due_pincode_targets` itself uses) and held it for 3 seconds.
Session B, started 1 second later, called `claim_due_pincode_targets` against a target under that same
locked parent. Measured: B's claim query **blocked for the full remaining ~2 seconds** (B's `claim_start` at
sub-second granularity, B's `claim_end` landing within 3ms of A's `COMMIT`) — proving the parent lock is a
real serialization point, not a re-read. Two outcomes measured: when A's transaction changed the parent to
`archived` before committing, B claimed **zero** rows (never claims a target whose parent just went
non-active); when A's transaction left the parent `active`, B claimed the target normally immediately after
A released the lock. This is a direct empirical demonstration of exactly the property PR #53's round-5
"final narrow correction" exists to guarantee.

**Concurrency tests run (real two-and-three-connection concurrency via background `psql` processes, not
simulated sequentially):**
- Claim vs. concurrently-held parent lock (archived outcome: 0 claimed; active outcome: 1 claimed after
  release) — both variants run and passed, described above.
- Concurrent `finalize_pincode_check` with the *same* still-valid `claim_token` fired from two real
  connections ~simultaneously: both calls returned the identical result row id, exactly one
  `pincode_availability_results` row exists for that `check_attempt_id` — no error, no duplicate.
- Concurrent `enroll_pincode_monitored_products` from two connections requesting 3 targets each against a
  shared `limit = 4` (jointly 6, over limit): correctly serialized on the advisory lock — exactly one
  request succeeded (`currentActiveTargets: 0` at read time), the other correctly observed the updated count
  and was rejected (`currentActiveTargets: 3`); final active-target count for the workspace was exactly 3,
  never both succeeding (which would have been 6, over quota).
- 5 rounds of `claim_due_pincode_targets` + `set_pincode_tracking_state` (pause) + `queue_pincode_manual_check`
  fired concurrently against the same product's targets: zero deadlock or lock-wait-timeout errors across
  all 5 rounds (grepped every session's output).

**SQL/integration tests run (against a scratch local PostgreSQL 16 database bootstrapped with the real
migration history 001–063, not a hand-built stand-in schema — see Testing methodology below), all passing:**
cross-workspace FK rejection; RLS role-based read/write behavior; enrollment happy path (parent + targets
created atomically); cross-workspace listing rejection (whole request, not partial); enrollment quota
rejection with the exact locked error shape and zero partial writes; multi-product bulk all-or-nothing;
duplicate-pincode normalization before quota counting; NULL-safe `finalize_pincode_check` validation with
actual SQL `NULL` inputs (3 cases); full claim → finalize cycle; idempotent finalize retry (same token
twice, one result); stale finalize after reclaim rejected without corrupting a new claim (the full A/reclaim/B
race, sequential form); allowlist fail-closed (`NULL`/empty/non-membership, 3 cases); history hard-delete
rejection; remove-then-re-add atomic restore (idempotent re-removal, same-row restore, target reactivation in
the same call, no second Resume needed); pause/resume with quota gating and in-flight (`checking`)
all-or-nothing rejection; manual-check coalescing, cooldown, and parent-status-first rejection matrix.
**16 of 16 sequential scenarios passed on the final run** (2 real bugs found and fixed during this process —
the enrollment quota-gate-ordering bug above, and a test-isolation bug of my own where an unrelated due
target in the same workspace was winning that round's one-per-workspace fairness slot ahead of the target a
given test meant to exercise — the latter was a test-harness bug, not an RPC bug, fixed by isolating
claim/finalize tests into their own dedicated workspace).

**`EXPLAIN ANALYZE` against representative volume:** seeded 500 workspaces × 1 product × 10 targets each
(5,000 due targets) diluted against a 50,000-row total table (10% due, matching a realistic 24h-cadence/
hourly-cron workload) — the claim RPC's candidate-ranking query used `Bitmap Index Scan` on
`pincode_tracking_targets_due_idx` as planned (not a sequential scan), `Planning Time: 1.7ms`, `Execution
Time: 5.8ms` for the ranking step across all 5,000 due rows spanning 500 workspaces.

**Testing methodology note (a real, disclosed limitation):** this remote container has PostgreSQL 16.13
locally, not the production-confirmed 17.6 (`DATA_MODEL.md` Amendment 2) — no Supabase CLI/Docker-based
local stack was available, so the scratch database was bootstrapped by running the actual repository
migration history (`esolz-app/supabase/migrations/001` through `059`) against local Postgres 16 with two
small shims (`auth.users`/`auth.uid()`/`auth.jwt()` stand-ins for Supabase Auth, and the three Postgres
roles `anon`/`authenticated`/`service_role`) — not a hand-authored schema. Two **pre-existing, unrelated**
migration bugs were found and *not* modified (out of scope): `004_lock_legacy_tables.sql` references
pre-migration-history legacy tables that don't exist in a from-scratch database (a known gap, unrelated to
this feature); `028_internal_fba_fulfillment_reports.sql` contains a table-level `UNIQUE (col, COALESCE(...))`
constraint, which is not valid PostgreSQL syntax for a table constraint (expression uniqueness requires a
`CREATE UNIQUE INDEX`, not `UNIQUE(...)`) — this table's creation was skipped, everything else in that file
and every later migration applied cleanly. Column-specific `ON DELETE SET NULL (<col>)` syntax (used by
`pincode_monitored_products`'s two composite FKs) is PG15+ and confirmed working under local PG16; production
is PG17.6, strictly newer, so no compatibility gap is expected, but this was not verified against 17.6
directly in this session.

**Migration rollback/re-run strategy:** matches `IMPLEMENTATION_PLAN.md` §7 exactly — all four migrations
are additive-only (new tables, new columns, new indexes, new constraints on already-unique columns, new
functions); no existing table is altered destructively; no rollback migration is anticipated to be
necessary. If ever needed, `063` (RPCs) can be dropped independently (functions only), `062`'s additive
columns/constraints can be dropped without touching existing `pincode_availability_results` rows, `061`'s
three new tables can be dropped independently of any other table, and `060`'s two precondition `UNIQUE`
constraints are trivially droppable (they add no data, only a constraint on already-unique columns). Not
re-run tested against an already-migrated database (Supabase migrations are applied once and tracked, not
designed to be idempotently re-run) — re-running was exercised only incidentally while iterating during
testing and behaved as expected (each `CREATE TABLE`/`CREATE POLICY` step is `IF NOT EXISTS`/`DROP ... IF
EXISTS`-guarded where the existing codebase convention does so, matching migration `059`'s own style).

**Repository checks:** `npx tsc --noEmit` clean (zero output). `npm run build` clean (all routes, including
the pre-existing `/dashboard/pincode-checker` stub route, built successfully). `eslint` on changed files: **no
TypeScript/JavaScript files were changed** by this PR (pure SQL migrations only), so there is nothing new to
lint; a full-repo `eslint .` run was performed anyway as a baseline sanity check and shows 50 pre-existing
errors / 39 warnings, entirely in files this PR does not touch (`theme-toggle.tsx`, several `mock-*.ts`
files, `asins.ts`, `ads-deep-report-parser.ts`, `easyhome-manual-review-cases.ts`, `generate-report-data.ts`)
— not introduced by, and out of scope for, this change.

**Unresolved benchmark/config values (explicitly deferred by the spec itself, not overlooked here):**
`PINCODE_SCHEDULER_CONCURRENCY`/chunk size final numbers (`IMPLEMENTATION_PLAN.md` §2.2 — starting point
concurrency 4/chunk 4 is a floor to benchmark from, not a locked value; this session's `EXPLAIN ANALYZE`
above validates the query plan, not the concurrency/chunk-size benchmark itself, which requires real
`checker-worker` p50/p95 timing data this session does not have); the enrollment quota numeric limit and the
manual-check outstanding-limit (`DATA_MODEL.md` §2b/§2c — config values, explicitly "not invented in this
spec," to be set alongside/after this PR); the checker-worker's own concurrent-job ceiling (§2.2, an
implementation-time lookup the spec explicitly flags as not yet performed). None of these block P0-A itself
— they gate P0-D (the scheduler worker), not the schema/RPC foundation.

**P0-B (API/data-access layer) remains blocked** — per `IMPLEMENTATION_PLAN.md` §9's locked sequencing, "no
stage starts until the prior stage is approved." This PR is P0-A only: no API route, no UI page, no cron
entry, no application code of any kind — pure database schema + RPC surface, feature-disabled by
construction (nothing user-reachable references these tables/functions yet). P0-B/C/D each require their own
separate review and approval.

**No migration applied to production. No production row modified. No Vercel/Supabase environment variable
changed. No deployment.**

**Files changed this round:** `esolz-app/supabase/migrations/060_pincode_p0a_precondition_fks.sql`,
`061_pincode_p0a_core_tables.sql`, `062_pincode_p0a_results_extension.sql`, `063_pincode_p0a_rpcs.sql` (all
new), `BRAHMASTRA_MASTER_TRACKER.md` (this entry), `WORK_DONE_SUMMARY.md` (new Pincode P0-A entry).

**Next step (needs the founder):** review the P0-A implementation PR (migrations + RPC bodies), and either
approve it for merge (still not applying the migration to production — that is a separate, explicit step
after merge) or request changes. P0-B cannot start until this PR is approved.

### §22 update 7 (2026-07-18) — PR #54 implementation-review round: committed test suite + 6 correctness/safety corrections, still not merged, migration still not applied anywhere

**Decision received:** "PR #54 is implementation-complete but is not approved to merge yet" — one focused
implementation-review amendment, 8 corrections, explicitly scoped to not redesign Pincode, not start P0-B,
not apply any migration to production, not deploy. Stayed on branch `feature/pincode-p0a-schema-rpcs`, PR
#54. All 8 corrections closed; full detail in the PR #54 description.

**Correction 1 — the reported testing was real but uncommitted; it is now a real, committed, repeatable
suite.** New directory `esolz-app/supabase/tests/pincode-p0a/`: `README.md` (prerequisites, exact commands,
safety guarantees, what's shimmed and why), `sequential.sql` (~20 numbered test groups with lettered
sub-cases, `RAISE EXCEPTION`-on-failure `DO` blocks), `concurrency.sh` (4 real multi-connection tests,
programmatic pass/fail, chosen over `concurrency.ts`/`.py` specifically because true multi-connection
PostgreSQL session control is what's being tested and `psql` backgrounded via bash gives that directly with
zero new dependencies — documented explicitly in the README as a deliberate deviation from the suggested
structure, not an oversight), `explain-analyze.sql` (seeds representative volume, asserts the query plan
structurally via `EXPLAIN ... FORMAT JSON` + `jsonb_path_exists`, not eyeballed text), and `run-tests.sh` (the
single entry point — refuses any `PGHOST` other than `localhost`/`127.0.0.1`/`::1`/unset, refuses if any of
six connection-shaped environment variables looks like a hosted Supabase endpoint even though unused,
refuses unless the target database name contains `scratch`/`test`, no flag overrides any refusal, bootstraps
from the real `001`–`063` migration history, runs all three phases, drops the scratch database on exit unless
`PINCODE_TEST_KEEP_DB=1`, exits non-zero on any failure). Verified end-to-end in this session: `exit code 0`,
all 3 phases pass, scratch database confirmed dropped after the run.

**Correction 2 — `set_pincode_tracking_state` and `remove_pincode_monitored_products` now perform
complete-batch ID validation before any mutation.** Both RPCs previously only asserted "every row that
resolved is in scope" — never "every requested ID actually resolved." A missing, foreign-workspace, or
scope-mismatched ID could previously be silently dropped, with the RPC operating on and reporting a count
for whichever subset happened to exist. Both RPCs now: validate `p_workspace_id`/`p_marketplace_id`
non-null/length-bounded, reject any `NULL` element inside the ID array outright, normalize duplicates, lock
parent-then-target as before, then require the count of existing-and-in-scope locked rows to exactly equal
the count of distinct requested IDs — any shortfall rejects the **entire** request with a single
distinguishable `not_found_or_scope_mismatch` result and performs **no** mutation. `targetCount`/
`productCount` in a success response now reflects the validated count, never the raw requested-array length.
Tests added (`sequential.sql` groups 17/18): one valid + one nonexistent ID, one local + one foreign-workspace
ID, duplicate IDs (normalized, not a rejection by itself), `NULL` ID inside the array, and an explicit
assertion that the valid ID's row was **not** mutated when the batch was rejected (proving no partial
mutation) — all passing for both RPCs.

**Correction 3 — `enroll_pincode_monitored_products` now verifies product *identity*, not just existence.**
The owned-listing check previously confirmed a listing with the supplied ID existed in the caller's
workspace/marketplace, but never that the listing's **own `asin` column** matched the requested ASIN — a
caller could supply any of the workspace's own listing IDs alongside an unrelated ASIN and have it silently
accepted. Fixed: the check now also requires `upper(li.asin) = upper(requested asin)`. A new,
symmetric check was added for `tracked_asin_id` (previously not validated at all): workspace, the
**`tracked_asins` table's own `marketplace` column** (confirmed by direct schema inspection — this table has
no `marketplace_id` column, only `marketplace`, exactly the kind of assumption-checking the correction asked
for), and normalized ASIN. Every UUID-shaped input (`amazon_listing_item_id`, `tracked_asin_id`) is now
regex-validated **before** any `::uuid` cast, so a malformed UUID returns a normal `invalid_parameters`
result instead of an uncontrolled `22P02` exception. `product_source = 'other'` can no longer carry a
listing reference (explicit rejection, not silent reinterpretation to `'owned'`). Duplicate ASIN objects
within one request with **conflicting** `product_source`/listing/tracked-ASIN metadata are now rejected
outright, closing the gap where a later `DISTINCT ON` would otherwise silently pick an arbitrary winner
(duplicate **pincode lists** for the same ASIN remain fine and are still merged). 6 new tests
(`sequential.sql` 4a–4e) all passing, including one that specifically enrolls with a real, same-workspace
listing whose own ASIN does *not* match the request and confirms rejection — the exact scenario the
correction exists to close.

**Correction 4 — hard, code-level safety ceilings added across every RPC that takes a caller-configured
limit or a marketplace string, distinct from the commercial/configured value itself.** `p_quota_limit`
(enroll, pause/resume) and `p_manual_pending_limit` (manual-check queue) remain the caller-supplied
commercial/configured values (`DATA_MODEL.md` §2b/§2c — "not invented in this spec"); each is now also
required to be `<=` a named, code-level constant (`MAX_QUOTA_LIMIT = 100000`, `MAX_MANUAL_PENDING_LIMIT =
10000`) that is never itself configurable, so a malformed environment value can never become an effectively
unlimited quota. Every RPC taking `p_marketplace_id` now bounds its length (`MAX_MARKETPLACE_LEN = 40`).
`enroll_pincode_monitored_products` additionally bounds the **total flattened** `(asin, pincode)` combination
count (`MAX_TOTAL_COMBINATIONS = 2000`) — closing the gap where each array's own per-field bound (200
products x 100 pincodes) still permitted a 20,000-row expansion. New tests (`sequential.sql` group 20) assert
each ceiling rejects independently of, and before, any business-logic quota check.

**Correction 5 — `pincode_tracking_targets_monitored_product_fk` changed from `ON DELETE CASCADE` to `ON
DELETE RESTRICT`.** Normal feature behavior is soft removal (`remove_pincode_monitored_products`); a direct
hard `DELETE` of a `pincode_monitored_products` row is not a normal event and should never silently erase its
targets — previously it would have, even for a product with zero result history (the pre-existing RESTRICT on
`pincode_availability_results` only protected products *with* history). Migration 061 edited in place (not
applied anywhere yet, safe to edit directly). **Empirically verified, not just asserted, that the
workspace-level full-cleanup cascade still works correctly** despite this change: deleting an entire
`workspaces` row fires two independent `ON DELETE CASCADE` actions (one each on `pincode_monitored_products`
and `pincode_tracking_targets`, both referencing `workspaces` directly) — confirmed via a direct test that
both child rows are gone with zero FK-violation error, proving Postgres's cascade graph resolves the two
independent CASCADE paths correctly even with the parent-to-child RESTRICT in between. New tests
(`sequential.sql` 13a–13c): direct target deletion with history rejected; direct product deletion with
targets rejected **even with zero result history** (the specific new case this correction closes); and the
workspace-cascade-still-works proof above.

**Correction 6 — `pincode_monitored_products_removed_consistency_chk` strengthened.** Previously only
required `removed_at IS NOT NULL` when `status = 'removed'`; `removal_reason` could be `NULL` on a
`'removed'` row without violating the constraint. Now also requires `removal_reason IS NOT NULL AND
removal_reason IN ('user_requested')` — the same narrow allowed-value set the remove RPC already enforced at
the application layer, now backstopped at the database layer too. Migration 061 edited in place. New tests
(`sequential.sql` 19a/19b): `NULL` removal_reason on a removed row rejected; an arbitrary/non-allow-listed
removal_reason rejected.

**Correction 7 — migration 060's "locks no rows" comment corrected; real operational guidance added.**
Creating a `UNIQUE` constraint via `ADD CONSTRAINT` builds a new B-tree index and holds an `ACCESS EXCLUSIVE`
table lock for the build's duration, even though the underlying data is already logically unique (the
original comment conflated "will never reject an existing row" with "takes no lock," which are different
claims). Corrected comment now documents: confirmed current production table sizes (482
`amazon_listing_items` rows, 19 `tracked_asins` rows — read via the Correction 8 audit below, at this size the
lock window is sub-second and not a real operational risk), the actual lock type/impact, a recommended
low-traffic window, a preflight duplicate-check query (expected to return zero rows, verifying rather than
assuming the "already unique via PK" reasoning), a `lock_timeout` strategy (`SET LOCAL lock_timeout = '5s'`,
now actually added to the migration, not just described), and an explicit restatement that this PR does not
apply anything to production.

**Correction 8 — read-only production audit re-run.** Executed directly against the production project
(`okxfwcfxxrtmijmvztdq`) via read-only `SELECT` queries only, no `apply_migration`, no write of any kind:
- `pincode_availability_results` distinct `(availability_status, error_code presence)` combinations: `available`
  / no-error: **18 rows**; `unknown` / error: **7 rows** — identical to the original audit recorded in
  `DATA_MODEL.md` §4a, confirming no drift in this table since that audit.
- `pincode_availability_results` total row count: **25**, date range 2026-06-17 to 2026-07-02.
- Confirmed the four new columns (`monitored_product_id`, `tracking_target_id`, `check_attempt_id`,
  `check_status`) **do not yet exist** in production (`information_schema.columns` query returned zero rows)
  — consistent with "migration not applied," verified directly rather than assumed.
- `amazon_listing_items`: **482** rows. `tracked_asins`: **19** rows (both used above, in Correction 7, to
  ground the lock-impact documentation in real current numbers, not estimates).
- **Zero production rows modified** — every query above was a plain `SELECT`.

**Files changed this round:** `esolz-app/supabase/migrations/060_pincode_p0a_precondition_fks.sql` (Correction
7, comment + `lock_timeout`), `061_pincode_p0a_core_tables.sql` (Corrections 5/6, FK + CHECK), `063_pincode_
p0a_rpcs.sql` (Corrections 2/3/4, all three prose-derived RPCs + `queue_pincode_manual_check`'s ceilings) —
all edited in place, not layered as new migrations, since none has been applied anywhere yet; `esolz-app/
supabase/tests/pincode-p0a/` (new: `README.md`, `sequential.sql`, `concurrency.sh`, `explain-analyze.sql`,
`run-tests.sh`); `BRAHMASTRA_MASTER_TRACKER.md` (this entry); `WORK_DONE_SUMMARY.md` (updated Pincode P0-A
entry). No `062` change this round (its additive columns/FKs/indexes were not touched by any of the 8
corrections). Still zero application code, zero API routes, zero UI, zero cron — feature remains fully
disabled.

**Re-verification after all 8 corrections:** scratch database rebuilt from scratch (`001`–`063`, same two
pre-existing unrelated skips as before), full committed suite (`run-tests.sh`) re-run end-to-end: sequential
suite passed (all ~20 groups), concurrency suite passed (4/4, including the same real-lock-contention proof
from the original P0-A round, now committed rather than ad hoc), EXPLAIN ANALYZE check passed (due-index
confirmed used, no sequential scan, at 50,000-row/10%-due representative volume). `npx tsc --noEmit` clean.
`npm run build` clean. `git status` confirms only migration files 060/061/063 and the new `tests/` directory
changed — zero application/API/UI/cron files touched.

**No migration applied to production. No production row modified (the Correction 8 audit was read-only). No
Vercel/Supabase environment variable changed. No deployment. P0-B remains blocked.**

**Next step (needs the founder):** review the amended PR #54 (migrations 060/061/063 diffs, the new committed
test suite, the production audit results above), and either approve it for merge (migration still not
applied to production automatically on merge — that remains its own separate, explicit step) or request
further changes. P0-B cannot start until this PR is approved.

### §22 update 8 (2026-07-19) — PR #54 test-runner safety and reporting correction round: 4 corrections to the committed test suite itself, no schema/RPC change, still not merged, migration still not applied anywhere

**Decision received:** a final test-runner safety and reporting correction round, explicitly scoped: do not
change the product schema or RPC architecture unless a failing test proves it necessary (none did — zero
migration files touched this round), do not start P0-B, do not apply any migration to production, do not
deploy. Stayed on branch `feature/pincode-p0a-schema-rpcs`, PR #54. All 4 corrections closed.

**Correction 1 — the hosted-endpoint refusal in `run-tests.sh` no longer prints secret values.**
`redact_and_check_hosted_endpoint_vars()` previously interpolated the matched environment variable's own
**value** into its refusal message. It now names only the variable, e.g. `REFUSED: environment variable
DATABASE_URL is set and appears to reference a hosted database.` — the value itself is read (to pattern-match
against `supabase.co`/`supabase.com`/`pooler.*`) but never echoed anywhere. Added a `--self-test` mode
(`run_self_tests()`) that injects a fake secret (`sk_live_TOTALLY_FAKE_SECRET_VALUE_12345`) into a
subshell-scoped `DATABASE_URL`, captures the real refusal function's output, and asserts programmatically that
the fake value is absent while the variable name is present — proving the redaction property against the
actual production code path, not a description of it.

**Correction 2 — `run-tests.sh`'s local-only safety gate now also closes `PGHOSTADDR`, `PGSERVICE`, and
`PGSERVICEFILE`.** Previously only `PGHOST` was validated; `PGHOSTADDR` overrides `PGHOST` in libpq when both
are set, and `PGSERVICE`/`PGSERVICEFILE` resolve an entirely separate named connection profile
(host/port/dbname/user/sslmode) independent of `PGHOST`/`PGHOSTADDR` — either could have silently redirected
the runner to a real database even with the pre-existing `PGHOST` check passing. Added `validate_pghostaddr()`
(rejects anything but a loopback literal or unset), `validate_no_service_override()` (rejects any non-empty
`PGSERVICE` or `PGSERVICEFILE` outright — there is no safe way to validate a service definition's eventual
target from the shell without reimplementing libpq's service-file parser). After all gates pass, the script
now explicitly re-exports a pinned `PGHOST` (the validated loopback value if one was set, otherwise left
unset for the local Unix socket) and unconditionally unsets `PGSERVICE`/`PGSERVICEFILE`, so nothing later in
the process's environment can reintroduce an override. `README.md`'s "Safety guarantees" section now documents,
gate by gate, why the connection cannot resolve remotely once all gates pass. 7 new self-tests cover both
variables' reject/accept cases.

**Correction 3 — `PINCODE_TEST_DB_NAME` is now strictly validated and safely quoted.** `validate_db_name()`
requires the name to match `^[a-zA-Z_][a-zA-Z0-9_]{0,62}$` (a plain, unquoted Postgres identifier, ≤63 bytes)
**and** still contain `scratch` or `test`, checked before the name is used anywhere. The `CREATE DATABASE`/
`DROP DATABASE` calls no longer interpolate `$DB_NAME` as raw SQL text; they use psql's `-v db_name=... ` +
`:"db_name"` safe-identifier substitution instead. **Implementation note surfaced by actually running this
change, not assumed:** psql's `:"var"` interpolation only applies when SQL is read as a script (stdin/`-f`) —
empirically confirmed against the installed psql 16.13 that the identical text passed via `-c` raises a syntax
error at `:` even with the variable set — so both call sites were written as a heredoc fed via stdin, not
`-c`. Six required self-tests added: two valid scratch-name variants accepted; a name without `scratch`/`test`
rejected; a name containing a semicolon rejected; a name containing a quote rejected; a name containing
whitespace rejected; an overlength name rejected — all six run `validate_db_name()` directly inside the
`--self-test` subshell, so no rejected name ever reaches a `psql` invocation (touches no database at all).

**Correction 4 — concurrency claims corrected to exactly match the committed suite, and the one described-but-
missing test was added rather than the claim removed.** §22 update 7 above and `README.md` both said
`concurrency.sh` has "4 real multi-connection tests"; the actually-committed file has always asserted 5
outcomes (`claim vs. archived parent`, `claim vs. unchanged active parent`, `duplicate finalize`, `concurrent
enrollment quota`, `claim/pause/manual-queue deadlock stress` — confirmed by re-running the suite and reading
its own `$PASSES`-based summary line, not by re-reading the description). Separately, `IMPLEMENTATION_PLAN.md`
§2.8 (merged in PR #53) lists a distinct **"claim vs. product removal"** concurrency test as required, which
the committed suite did not have — the only place a removal+concurrency test existed was the ordinary
sequential remove-then-re-add test in `sequential.sql`, which is not a concurrency test and was not
represented as one anywhere audited this round. Per instruction, added the missing test rather than removing
the claim: `concurrency.sh`'s existing parameterized `run_lock_contention_test()` (already proven for the
`archive`/`active` variants) gained a third `remove` variant — connection A holds the parent row lock, sleeps,
then calls the **real** `remove_pincode_monitored_products` RPC (not a raw status `UPDATE`) before committing;
connection B concurrently calls `claim_due_pincode_targets` and is asserted to claim 0 rows, with the parent's
final status independently re-queried and asserted to be `'removed'` — proving both the blocking behavior and
that the actual production RPC ran, not just a status flip. (Fixed one latent bug surfaced while wiring this
in: the pre-existing C2 test's own state-reset step set the parent back to `status='active'` without also
clearing `removed_at`/`removal_reason`, which — only after a `remove` variant had ever run first — would violate
`pincode_monitored_products_removed_consistency_chk` and made C2 fail with "setup claim did not return a
token"; both reset sites now clear all three columns together.) `README.md` and this tracker now both say "6
assertions" and describe the `remove` variant explicitly; `README.md`'s concurrency description also states
this is specifically the `IMPLEMENTATION_PLAN.md` §2.8-required claim-vs-product-removal test.

**Files changed this round:** `esolz-app/supabase/tests/pincode-p0a/run-tests.sh` (Corrections 1–3),
`esolz-app/supabase/tests/pincode-p0a/concurrency.sh` (Correction 4 — new `remove` variant + C2 reset fix),
`esolz-app/supabase/tests/pincode-p0a/README.md` (Corrections 2–4 — safety-guarantee documentation,
self-test-mode documentation, corrected concurrency counts/description), `BRAHMASTRA_MASTER_TRACKER.md` (this
entry), `WORK_DONE_SUMMARY.md` (updated Pincode P0-A entry). **Zero migration files touched** — no failing
test required a schema or RPC change this round. Zero application/API/UI/cron files touched.

**Re-verification after all 4 corrections:** `./run-tests.sh --self-test` — 14/14 self-tests passed (secret
redaction, `PGHOSTADDR` x3, `PGSERVICE`/`PGSERVICEFILE` x3, database-name x6 — none touched a database). Full
scratch-database run (`run-tests.sh`, real flow) re-run end-to-end after each fix, final clean run: sequential
suite passed (all ~20 groups), concurrency suite passed (**6/6**, including the new `remove` variant), EXPLAIN
ANALYZE check passed (due-index confirmed used, no sequential scan), scratch database dropped on exit, exit
code 0. `npx tsc --noEmit` clean. `npm run build` clean. `git status` confirms only
`esolz-app/supabase/tests/pincode-p0a/{run-tests.sh,concurrency.sh,README.md}` changed this round.

**No migration applied to production. No production row modified. No Vercel/Supabase environment variable
changed. No deployment. P0-B remains blocked.**

**Next step (needs the founder):** review the amended PR #54 (test-runner safety hardening + the added
claim-vs-product-removal concurrency test), and either approve it for merge (migration still not applied to
production automatically on merge — that remains its own separate, explicit step) or request further changes.
P0-B cannot start until this PR is approved.

### §22 update 9 (2026-07-19) — PR #54 merged (`1e5a044`); PR #55 opened for P0-B API/data-access layer, feature still fully disabled, migration still not applied anywhere

**Decision received:** "Approved," with two explicit steps — (1) merge PR #54 at exactly commit `c4481ed`,
(2) start P0-B only, on a fresh worktree/branch, per `IMPLEMENTATION_PLAN.md` §9's locked "no stage starts
until the prior stage is approved" sequencing. Explicitly scoped: no page UI yet, no recurring cron/scheduler
yet, do not broaden the feature flag, do not apply any migration to production without separate explicit
review.

**Step 1 — PR #54 merge.** Pre-merge verification: PR open, `mergeable_state: clean`, head exactly
`c4481ed74df2d619c6f7cb652a058581527e65f1` (matches the approved commit), base was current `master` tip
(zero commits behind), exactly 11 files changed (4 migrations + 5 test-suite files + `README.md` +
`BRAHMASTRA_MASTER_TRACKER.md`/`WORK_DONE_SUMMARY.md`) — confirmed via `pull_request_read get_files`, zero
application/API/UI/cron files. Merged via a standard merge commit (not squash, matching PR #53's own merge
style): merge commit `1e5a04453dd1a010a717e799adfb5df57a6039ba`. **No migration applied to production as
part of this merge** — merging a migration file into `master` is not the same act as running it against any
Supabase project, and no `apply_migration`/`execute_sql` call was made against production this round.

**Step 2 — P0-B: API and data-access layer.** New worktree at a separate path from the P0-A worktree (never
reused), branch `feature/pincode-p0b-api-data-access`, created from `origin/master` post-merge (so it
includes `060`–`063` and the full committed P0-A test suite). Implements exactly `IMPLEMENTATION_PLAN.md`
§9's P0-B bullet list — the authenticated server/API and data-access layer only. **No page UI, no cron/
scheduler route, no feature-flag broadening.** `claim_due_pincode_targets` and `finalize_pincode_check` (the
scheduler's own two RPCs) are deliberately not wrapped or called anywhere in this PR — P0-D scope, untouched.

**Routes added** (`esolz-app/src/app/api/pincode-monitoring/`), matching `IMPLEMENTATION_PLAN.md` §9's P0-B
route list exactly:
- `POST lookup-asin` — Other Products ASIN resolve/preview, reusing `getCatalogItemForAsin` verbatim
  (`PRODUCT_SPEC.md` §6's required reuse — no new SP-API integration code). Honest three-way failure split
  (`catalog_connection_unavailable` 503 / `catalog_not_found` 404 / `catalog_unavailable`+`catalog_timeout`
  502) — never enrolls an unconfirmed ASIN, nothing written to `tracked_asins` as a side effect.
- `POST products` — bulk-or-single enrollment via `enroll_pincode_monitored_products`, one RPC call for the
  whole batch (never split per-product, preserving the RPC's own atomicity).
- `PATCH products/[id]/pause`, `PATCH products/[id]/resume` — via `set_pincode_tracking_state`. **Design
  decision, not literally pinned down by any spec document** (the RPC operates on target IDs, not a single
  product ID, despite the spec's product-scoped URL): the URL's `[id]` is the default target set (every
  current target of that product); the body may optionally supply `targetIds` to scope to specific pincodes
  or to a genuine cross-product bulk action in one RPC call. Documented in the route/handler's own comments
  and in the PR description.
- `PATCH products/[id]/remove` — via `remove_pincode_monitored_products`, soft removal only, same
  URL-default-plus-optional-body-array design as pause/resume (`productIds` override). No DELETE route
  exists anywhere in this PR.
- `POST check-now` — via `queue_pincode_manual_check`; `202` only when genuinely queued, `200` for the
  already-queued/already-checking coalesced cases (never a synchronous checker call in the request), `429`
  with a `Retry-After` header for cooldown (a deliberate, more precise status than this codebase's existing
  403-for-quota convention — called out explicitly since it deviates from precedent).
- `GET`/`PUT default-pincodes` — direct service-role CRUD against `workspace_default_pincodes` (not one of
  the six RPCs — DATA_MODEL.md §6 confirms this table's only mutation path is server-route-then-service-role-
  write, same as every other server-role write in this codebase). PUT replaces the full active list in one
  call: upserts every supplied pincode, soft-deactivates (`is_active=false`, never a hard delete) any
  currently-active pincode not in the new list.
- `GET tracker` — paginated, product-row + nested-pincode-row shape, three lifecycle views
  (active/archived/removed, `PRODUCT_SPEC.md` §7 — never conflating Archived and Removed). Five-state
  availability vocabulary (`PRODUCT_SPEC.md` §8) and the derived product-tracker-state table (`PRODUCT_SPEC.md`
  §7 — Active/Paused/Partially-active/Failed computed from child target statuses, never a stored parent
  value) both implemented as pure, independently-tested functions.
- **My Products listing is deliberately NOT a new route** — `PRODUCT_SPEC.md` §11 explicitly says this reuses
  `GET /api/asins/listings` "existing, unchanged." Confirmed by reading that route directly: it is already
  workspace-scoped, paginated (`.range()` + `count: 'exact'`), and search-capable. Zero lines of that file
  touched by this PR.

**Data-access modules added** (`esolz-app/src/lib/pincode-monitoring/`) — a new `lib/<feature>/` module,
which the pre-implementation research pass confirmed is **not** this codebase's existing convention (every
other feature inlines its Supabase queries directly in `route.ts`, no shared `lib/` layer) — a deliberate,
documented deviation: eight routes share the same four RPCs and the same access gate, and duplicating that
logic eight times (the exact anti-pattern the P0-A review rounds kept finding and fixing) was judged a real
correctness risk outweighing convention-consistency.
- `config.ts` — env-var-driven configuration, read fresh on every call (never cached). Introduces two names
  with no prior lock anywhere in the spec (`IMPLEMENTATION_PLAN.md` §6 only gestures at "same shape as
  `PINCODE_ALERTS_PAUSED` and the existing internal-test-account pattern," and direct inspection of both
  confirmed neither is actually workspace-ID-based — `PINCODE_ALERTS_PAUSED` is a hardcoded boolean constant,
  the internal-test-account pattern is an email allowlist): `PINCODE_MONITORING_ENABLED` (boolean, defaults
  to **disabled** — fails closed) and `PINCODE_MONITORING_ALLOWED_WORKSPACE_IDS` (comma-separated UUID
  allowlist, defaults to **empty** — also fails closed). The three P0-A-locked config names
  (`PINCODE_TRACKING_QUOTA_PER_WORKSPACE_MARKETPLACE`, `PINCODE_MANUAL_CHECK_COOLDOWN_SECONDS`,
  `PINCODE_MANUAL_MAX_OUTSTANDING_PER_WORKSPACE_MARKETPLACE`) are read here with conservative internal-
  testing-only defaults (50 / 300s / 10) and each is independently bounded by the same hard ceiling its RPC
  already enforces, so a malformed env value can never become an effectively unlimited quota — same
  discipline PR #54's own Correction 4 established at the RPC layer, now mirrored at the config layer.
- `access.ts` — the one access-control gate every route calls: authenticated session → workspace-membership
  lookup (scoped to the SPECIFIC requested `workspace_id`, never inferred) → feature-flag/allowlist check →
  role check (viewer rejected on any mutating route). The decision logic (`decidePincodeAccess`) is a pure
  function, deliberately separated from the Supabase I/O around it, so it can be unit-tested directly.
- `rpc.ts` — narrow, hardcoded wrappers around exactly the four P0-B-reachable RPCs
  (`enroll_pincode_monitored_products`, `set_pincode_tracking_state`, `remove_pincode_monitored_products`,
  `queue_pincode_manual_check`). No generic `.rpc(name, params)` passthrough exists anywhere in this module —
  a route can never invoke an RPC this feature doesn't own.
- `responses.ts` — maps each RPC's `result` discriminator to an HTTP status. The two quota-shaped errors
  reproduce `DATA_MODEL.md` §2b/§2c's **locked** response shapes exactly
  (`pincode_tracking_quota_exceeded`/`pincode_manual_queue_limit_reached`, deliberately different
  `errorCode`s, verified never to collide by a dedicated test). Every other status code (404 for not-found/
  scope-mismatch, 409 for check-in-progress/invalid-status conflicts, 422 for listing-verification-failed,
  429 for cooldown, 202 for genuinely-queued) is this PR's own implementation decision where no spec document
  pinned one down — called out here, not silently assumed.
- `tracker.ts`, `defaults.ts`, `catalog-lookup.ts` — the three read/write data-access modules described above.
- `validation.ts` — hand-rolled request validation (this codebase has no Zod dependency anywhere, confirmed
  by the research pass — the existing convention is small type-narrowing functions on `unknown`, followed
  here rather than introducing a new dependency). Every regex matches the exact CHECK constraint already
  enforced inside migrations 060–063, so a malformed request is rejected with a clean `400` before ever
  reaching a service-role RPC call.
- `pause-resume-handler.ts` — the shared handler both pause and resume routes delegate to.

**Feature flag / workspace allowlist.** Every one of the eight routes calls `resolvePincodeAccess`
independently before doing anything else (verified by a source-scanning test, not just asserted) — there is
no route that relies on a hidden UI as its only gate, matching `IMPLEMENTATION_PLAN.md` §6 round-3
Correction 12's explicit requirement that every layer enforce the allowlist on its own. `PINCODE_MONITORING_
ENABLED` defaults to disabled and `PINCODE_MONITORING_ALLOWED_WORKSPACE_IDS` defaults to empty — **the
feature ships fully off** until both are explicitly set for a specific internal workspace, a separate
operational step this PR does not itself take.

**Role enforcement.** `owner`/`admin`/`member` may mutate; `viewer` may read but is rejected with `403
viewer_forbidden` on every mutating route — enforced in `decidePincodeAccess`, checked AFTER the allowlist
gate (a non-allowlisted workspace rejects a viewer's read too, not just a write).

**Truth-state preservation.** `deriveAvailabilityState` (five-state: available/unavailable/blocked/
check_failed/not_confirmed) and `deriveProductTrackerState` (active/paused/partially_active/failed/archived/
removed) are both pure functions implementing `PRODUCT_SPEC.md` §7/§8's locked derivation rules exactly —
unit-tested against every data-truth rule §9 requires (unknown is not unavailable, failed is not unavailable,
blocked renders distinctly from check_failed, a missing row is not_confirmed never a negative result).

**Tests added** (`esolz-app/src/lib/pincode-monitoring/__tests__/`, 87 tests across 8 files) — **this
codebase had zero test tooling of any kind before this PR** (confirmed by the research pass: no jest/vitest/
testing-library in `package.json`, no `*.test.ts` anywhere in `esolz-app/src`). Rather than add a new
dependency, this PR uses Node's built-in test runner (`node:test`/`node:assert`) invoked via `tsx` (already a
devDependency) — zero new packages installed, a new `"test"` script added to `package.json`
(`node --import tsx --test 'src/**/*.test.ts'`). **Honest scope statement, not overclaimed:** these are unit
tests against pure functions and a fake `RpcClient` double, covering the required scenario list
(unauthenticated/non-member/viewer-read-allowed/viewer-mutation-rejected/non-allowlisted-workspace/feature-
disabled, quota result mapping, check-in-progress 409, soft-removal semantics via the RPC contract, Manual
Check Now queued/already-queued/cooldown/limit, unknown/failed/blocked preservation, RPC parameter-name
correctness, service-role-never-in-a-client-component via source scan) — **not** a live-database or live-
Next.js-server integration test. No PostgREST/GoTrue stack is available in this environment (the P0-A
scratch-DB runner is deliberately raw Postgres only, `README.md`'s own "no Docker, no Supabase CLI" design
choice, which means it cannot serve `supabase-js`'s `.rpc()`/`.from()` calls) — building a full integration
harness was judged out of scope for this round and is flagged as a real gap, not hidden. The six RPCs'
actual correctness against a real database remains what the unchanged P0-A SQL suite verifies.

**Verification this round:** P0-A committed SQL suite re-run end-to-end, unmodified, from the new P0-B
worktree — sequential suite passed (~20 groups), concurrency suite passed (**6/6**), EXPLAIN ANALYZE passed,
exit code 0. New P0-B suite: **87/87 tests passed**, exit code 0. `npx tsc --noEmit` clean (after `npm
install` — this worktree had no `node_modules`). `npx eslint src/app/api/pincode-monitoring src/lib/
pincode-monitoring` clean, zero errors/warnings. `npm run build` clean, all 8 new routes registered as
dynamic (`ƒ`) functions in the build output. `git status` confirms only `esolz-app/package.json` (one new
`"test"` script line, no dependency change — `package-lock.json`'s `npm install`-driven metadata churn was
reverted, not committed) plus the new `esolz-app/src/app/api/pincode-monitoring/` and `esolz-app/src/lib/
pincode-monitoring/` directories changed — **zero migration files, zero UI files, zero cron files touched.**

**No migration applied to production. No production row modified. No Vercel/Supabase environment variable
changed. No deployment. Feature remains fully disabled** (`PINCODE_MONITORING_ENABLED` unset anywhere real).
**P0-C (UI) and P0-D (scheduler) remain blocked** until this PR is separately reviewed and approved, per the
locked "no stage starts until the prior stage is approved" sequencing.

**Next step (needs the founder):** review PR #55 (the new `lib/pincode-monitoring/` data-access layer, the
eight new routes, the design decisions called out above — particularly the pause/resume/remove URL-vs-RPC-
shape decision and the new `lib/<feature>/` module convention), and either approve it for merge or request
further changes. P0-C cannot start until this PR is approved. This PR does not merge itself, does not apply
any migration, and does not deploy.

### §22 update 10 (2026-07-20) — PR #55 correctness amendment: 8 corrections closing real P0 contract gaps found in review, still not merged, migration still not applied anywhere

**Decision received:** "PR #55 is not approved to merge yet ... the review found several actual P0 contract
gaps. Make one focused P0-B correctness amendment." Stayed on branch `feature/pincode-p0b-api-data-access`,
PR #55. Explicitly scoped: do not start P0-C, do not create the scheduler, do not apply migrations to
production, do not change production environment variables, do not deploy. All 8 corrections closed.

**Correction 1 — Other Product enrollment could bypass the required SP-API-confirmed lookup.**
`POST /api/pincode-monitoring/products` previously passed any syntactically-valid ASIN with
`productSource: 'other'` straight to `enroll_pincode_monitored_products`, which has no SP-API access and
cannot verify anything — a caller hitting the route directly (skipping a prior `lookup-asin` call) could
enroll a blind, unconfirmed ASIN. New `esolz-app/src/lib/pincode-monitoring/other-product-confirmation.ts`:
resolves every DISTINCT `'other'`-source ASIN through the same Catalog Items helper as the lookup route,
loading/refreshing the Amazon connection token exactly once per request (not once per ASIN), under bounded
concurrency (3 at a time, a small dependency-free worker-pool loop). Rejects the ENTIRE bulk request — never
partially enrolls the rest — if any ASIN is not found, unavailable, or times out, naming every failed ASIN
and why. Only Amazon-confirmed `title`/`brand`/`image` overwrite whatever the client supplied for an
`'other'`-source product; a client-supplied snapshot is never trusted for one. A separate `amazon_connections`
query error (database/infrastructure failure) is now distinguished from "no active connection" — the former
returns `500 catalog_connection_query_failed`, never falsely presented as "connect your Amazon account."
Nothing is written to `tracked_asins` anywhere in this module.

**Correction 2 — the locked "Edit Pincodes" route was missing entirely; a new target-configuration lifecycle
closes the gap it needs.** `PATCH /api/pincode-monitoring/products/[id]/pincodes` (in the route map since
P0-B's scope was first written) had no implementation. New migration `064_pincode_p0b_config_lifecycle_
and_rpcs.sql` adds `pincode_tracking_targets.is_configured`/`.unconfigured_at` (orthogonal to the existing
operational `status` enum, with a NULL-safe consistency CHECK — never conflating "temporarily paused" with
"removed from the pincode list," the same discipline round-4 Correction 13 already established for the
parent table) and a new RPC, `replace_pincode_product_targets` — atomic whole-list replacement for one
product's configured pincodes: adds genuinely new targets, reconfigures previously-unconfigured ones (in-place
on the SAME target ID, history intact), marks omitted configured targets unconfigured without deleting them
(non-checking ones pause/unschedule immediately; an in-flight `checking` target is never interrupted —
`finalize_pincode_check` parks it afterward), and re-checks quota on every reconfiguration under the same
advisory lock discipline as enrollment/resume. **Locked P0 decision, recorded explicitly:** an empty pincode
list is rejected outright (`empty_pincodes_use_remove_tracking`) — removing an entire product is Remove
Tracking's job, not this RPC's. `claim_due_pincode_targets`, `queue_pincode_manual_check`, and
`set_pincode_tracking_state`'s resume path are all amended in place to reject/exclude `is_configured=false`
targets; `finalize_pincode_check` gains a new branch parking an unconfigured target paused/unscheduled after
an in-flight check completes, same treatment as an archived/removed parent. The stale-claim-reclaim SQL prose
(`IMPLEMENTATION_PLAN.md` §2.4, still P0-D scope, not yet a database object) is updated to be
configuration-aware too, for when this ships.

**Correction 3 — default-pincode replacement was two non-atomic PostgREST requests.** New RPC
`replace_workspace_default_pincodes` performs the full validate → lock → upsert → deactivate sequence as one
transaction; `defaults.ts` now calls only this RPC, never its own `.upsert()`/`.update()` pair. Rejects the
whole call (zero partial mutation, verified by a dedicated rollback test) on any invalid/duplicate pincode or
out-of-range `displayOrder`. An empty list IS allowed for defaults (unlike Edit Pincodes) — it soft-deactivates
every default atomically, never a hard delete.

**Correction 4 — the tracker read was unbounded and its `isLastConfirmedResult` field was wrong.** The prior
implementation fetched every historical `pincode_availability_results` row for a page's targets and
deduplicated in TypeScript — unbounded, and silently incorrect beyond the query layer's default row cap. New
bounded, indexed, database-side RPC `get_pincode_target_results` returns exactly two facts per target —
`latestAttempt` (whatever the most recent result was, any outcome) and `lastConfirmedAvailability` (the most
recent result that actually confirmed `available`/`unavailable`) — as two **explicitly separate** objects,
never conflated: a failed/blocked latest attempt no longer hides an older confirmed result. The prior
`isLastConfirmedResult: latest !== null` field (which conflated "a result row exists" with "that result
confirmed availability") is removed entirely, not deprecated. A new, documented freshness model
(`never_checked`/`checking`/`current`/`overdue`/`unscheduled`) replaces the implicit assumption that a `NULL
next_check_at` could ever be rendered as "fresh." Verified at volume: a dedicated SQL test seeds >1,000
history rows for one target and confirms the RPC still returns the true latest/confirmed facts, not a
truncated subset.

**Correction 5 — the access gate was missing UUID validation, marketplace entitlement, and a real role
allowlist.** `resolvePincodeAccess` now: rejects a malformed `workspaceId` before any database query;
trims/bounds `marketplaceId`; checks the requested marketplace against the canonical entitlement source found
by direct inspection (`amazon_connections`, one row per workspace — `UNIQUE` index on `workspace_id`, 006
migration — with its own `marketplace_id` column populated after OAuth), failing closed if no connection row
exists or the marketplace doesn't match; checks role against an explicit runtime allowlist
(`WRITE_ROLES`/`KNOWN_ROLES`) instead of "anything that isn't literally `'viewer'`" — an unrecognized role
value is now rejected outright (`unknown_role`) for both reads and writes, never silently treated as either.
Membership-query and marketplace-query infrastructure errors now return a distinct `500`, never disguised as
"you're not a member." Separately, `config.ts`'s integer parsing was fixed: `Number.parseInt('10abc', 10)`
previously returned `10` (a leading-numeric-prefix parse, not a full-string one) — an env-var typo could
silently become a valid, wrong number instead of falling back to the documented default. Now requires the
entire trimmed string to match `^[1-9][0-9]*$` before parsing.

**Correction 6 — product-scoped URLs could mutate other products' targets.** Pause/resume accepted an
optional `targetIds` body array, and Remove accepted a `productIds` array, that could reference targets/
products OTHER than the URL's own `[id]` — a product-scoped URL (`/products/A/pause`) silently acting as a
hidden cross-product bulk endpoint. Fixed: the remove route now always acts on exactly the URL product,
nothing else (the `productIds` override is removed entirely). The pause/resume handler always resolves the
URL product's own target set first; an optional `targetIds` body array may only NARROW that set — every
supplied ID must already belong to the URL product (verified against the resolved set), never widen it to
another product. No dedicated cross-product bulk endpoint exists in this PR — per the correction's explicit
instruction, bulk support is not claimed without its own contract and tests.

**Correction 7 — request/response contract hardening.** Hard bounds added at the route layer (mirroring each
RPC's own ceilings, so malformed requests get a clean `400` before an RPC round-trip): products-per-request,
total product×pincode combinations, target-ID/product-ID array sizes, snapshot string lengths, tracker
`offset` (both a floor and a new ceiling — an unbounded `OFFSET` is an unbounded scan), `displayOrder` range.
Normalization: workspace UUIDs lowercased, marketplace strings trimmed, ASINs uppercased, pincodes trimmed —
all already true from prior rounds, reconfirmed. New shared `internalError()` helper: every P0-B route that
calls a non-RPC data-access function (tracker/defaults reads) now wraps the call and converts any thrown
Postgres/PostgREST error into a clean, generic `500` — the raw error is logged server-side via
`console.error` for diagnosis, never returned in the HTTP response body.

**Tests — SQL suite extended (8 new numbered test groups, TEST 21-28) + TS suite extended (127 total tests,
up from 87, across 4 new test files and additions to 6 existing ones).** New SQL tests cover: `replace_
pincode_product_targets` add/reconfigure/unconfigure/ID-preservation/empty-list-rejection/quota-atomicity/
dedup; an `is_configured=false` target is never claimed (even when directly forced into an otherwise-claimable
shape, proving the filter is load-bearing, not coincidental); rejected from manual-check and from resume
(whole-batch, no partial resume); in-flight unconfiguration followed by finalize parks paused/unscheduled
without interrupting the check, with target ID and history preserved; `replace_workspace_default_pincodes`
atomicity and rollback-on-invalid-list; `get_pincode_target_results` correctness including a failed-latest-
over-confirmed-older scenario and >1,000-row volume. New TS tests: `other-product-confirmation.test.ts`
(whole-batch rejection, bounded concurrency via a fake lookup function — an injectable pure core,
`confirmAsinsWithLookup`, was extracted specifically to make this testable without a real network call);
`pause-resume-handler.test.ts` (the exact "product-scoped URL cannot mutate another product" security
property, via an extracted pure `resolveScopedTargetIds` function); extensions to `access.test.ts`
(marketplace-not-authorized, unknown-role), `config.test.ts` (the `'10abc'` strict-parsing bug and five
related malformed-numeric cases), `rpc.test.ts`/`responses.test.ts` (the three new RPC wrappers and their
result mappings), `tracker.test.ts` (`deriveFreshnessState`), `static-checks.test.ts` (the Edit Pincodes route
exists; defaults uses exactly one RPC; tracker uses the bounded RPC and the old buggy field name is gone;
pause/resume/remove no longer accept a cross-product override).

**Verification this round:** P0-A/P0-B SQL suite re-run end-to-end from this worktree (unmodified except the
8 new test groups) — sequential suite passed (28 groups total), concurrency suite passed (**6/6**, unchanged),
EXPLAIN ANALYZE passed, exit code 0. TS suite: **127/127 passed**, exit code 0. `npx tsc --noEmit` clean.
`npx eslint src/app/api/pincode-monitoring src/lib/pincode-monitoring` clean, zero errors/warnings.
`npm run build` clean, all 9 routes (8 original + the new Edit Pincodes route) registered as dynamic
functions. `git status` confirms only the new migration file, the `sequential.sql` test additions, and
`esolz-app/src/{app/api,lib}/pincode-monitoring/**` changed — zero application/UI/cron files touched, zero
production environment variable changed.

**No migration applied to production. No production row modified. No Vercel/Supabase environment variable
changed. No deployment. Feature remains fully disabled. P0-C and P0-D remain blocked.**

**Next step (needs the founder):** review the amended PR #55 (the target-configuration lifecycle and its
three new RPCs, the Other Product server-side confirmation, the atomic defaults/bounded-tracker rewrites, the
access-gate hardening, and the product-scoped-URL fix), and either approve it for merge or request further
changes. P0-C cannot start until this PR is approved. This PR does not merge itself, does not apply any
migration, and does not deploy.

### §22 update 11 (2026-07-22) — PR #55 final correction round: 3 closing fixes to the Round 2 amendment, still not merged, migration still not applied anywhere

**Decision received:** a follow-up review pass on the already-amended PR #55 found three remaining,
narrowly-scoped defects in the Round 2 correction code itself — not new scope, closing fixes to what Round 2
shipped. Stayed on branch `feature/pincode-p0b-api-data-access`, PR #55. Same constraints as before: do not
merge, do not start P0-C, do not create the scheduler, do not apply migrations to production, do not change
production environment variables, do not deploy. No SQL/migration touched this round — all three fixes are
TypeScript-only.

**Fix 1 — `catalog-lookup.ts`'s `amazon_connections` query ignored its own `error`.** The Other Products
lookup route's `lookupAsin` (distinct from Round 2's `confirmOtherProductAsins`, which already handled this
correctly) fetched the workspace's Amazon connection but discarded the query's `error` field entirely — a
database/infrastructure failure fell through the `!connection` branch and was reported as
`connection_unavailable` ("connect your Amazon account"), a false and unactionable instruction when the real
problem was a query failure. Fixed: `connection_query_failed` is now a distinct outcome, mapped by the route
to `500 catalog_connection_query_failed` (mirroring the exact convention Round 2 already established in
`other-product-confirmation.ts`). Separately, `decryptToken`/`refreshAccessToken` were previously called
outside any try/catch in this file — a corrupted-ciphertext or revoked-refresh-token/LWA-outage failure would
have escaped as an uncontrolled exception out of `lookupAsin`. Now wrapped; resolves to a new
`token_refresh_failed` outcome, mapped to `502 catalog_token_refresh_failed`, distinct from both connection
outcomes and from the existing `not_found`/`timeout`/`unavailable` catalog outcomes. No raw Supabase error,
decrypted token material, or Amazon token-endpoint error body is ever returned to the caller. `lookupAsin`'s
internal decision logic was split into a pure(-ish) `resolveCatalogLookup(deps, marketplaceId, asin)` core
with every dependency (`queryConnection`/`decryptToken`/`refreshAccessToken`/`getCatalogItem`) injected — the
same pure-core/IO-wrapper split already used throughout this feature (`confirmAsinsWithLookup`,
`decidePincodeAccess`, `resolveScopedTargetIds`) — specifically so the full outcome-selection state machine
(query failure vs. no connection vs. token failure vs. each catalog outcome) is directly unit-testable with
fake dependencies, no real network/database call anywhere. 8 new tests in `catalog-lookup.test.ts`.

**Fix 2 — `queue_pincode_manual_check`'s `target_unconfigured` reason fell through to the wrong HTTP status.**
The 064 migration's new unconfigured-target check (Round 2, Correction 2) returns
`{result: 'invalid_status', reason: 'target_unconfigured'}`, but `mapQueueManualCheckResult` in
`responses.ts` had no entry for that reason string in either `NOT_FOUND_REASONS` or `CONFLICT_REASONS`, so it
fell through to the generic `400 invalid_parameters` branch — false, since the request's parameters were
valid; the target was simply no longer configured, which is a state conflict (409), the same class of fact
as the other `CONFLICT_REASONS` entries. Fixed: `target_unconfigured` now maps to `409 invalid_status` with a
specific seller-facing message ("This pincode is no longer configured for monitoring. Add it back to the
product's pincode list before requesting a check."), distinct from the generic conflict message used for the
other reasons in that set. One new direct test in `responses.test.ts` asserting status 409, `errorCode:
'invalid_status'`, `reason: 'target_unconfigured'`, and explicitly asserting it is NOT 400/`invalid_parameters`.

**Fix 3 — `deriveFreshnessState`'s overdue/current comparison used raw ISO-string comparison, not a
chronological one.** `tracker.ts` compared `nextCheckAt <= nowIso` as strings. This only agrees with true
epoch order when both timestamps share the exact same textual form (same offset, same precision) — two valid,
equal instants written with different offsets (`...Z` vs `...+00:00`, or any non-zero offset like `+05:30`)
compare incorrectly as strings, and the direction of the error can go either way (a chronologically-future
instant can sort as lexically "less than" now, misclassified `overdue`, and a chronologically-past instant
can sort as lexically "greater than" now, misclassified `current`). Fixed: both timestamps are now parsed to
epoch milliseconds via `Date.parse` and compared numerically. A malformed/unparseable timestamp on either
side never produces `current` — it falls back to the conservative `unscheduled` state (the same state already
used for a genuinely absent `next_check_at`), never silently treated as fresh. 12 new tests in
`tracker.test.ts`: Z-timezone future/past, `+00:00` offset, two `+05:30`/`-05:30` counterexample pairs chosen
specifically so a naive string comparison would have produced the wrong bucket (proven inline via a sanity
assertion in each test), malformed `nextCheckAt`, malformed `nowIso`, and a loop over several garbage inputs
on both sides.

**Verification this round:** TS suite **143/143 passed** (127 -> 143, 16 new tests: 8 + 1 + 7 across the three
fixes), exit code 0. `npx tsc --noEmit` clean. `npx eslint src/app/api/pincode-monitoring
src/lib/pincode-monitoring` clean, zero errors/warnings. `npm run build` clean, all 9 pincode-monitoring
routes still registered as dynamic functions. P0-A/P0-B SQL suite re-run end-to-end (no SQL changed this
round, confirming no regression): sequential suite passed (28 groups, unchanged), concurrency suite passed
(**6/6**, unchanged), EXPLAIN ANALYZE passed, exit code 0. `git status` confirms exactly 7 files changed:
`catalog-lookup.ts`, `responses.ts`, `tracker.ts`, `lookup-asin/route.ts`, and their three corresponding test
files — zero migration files, zero application/UI/cron files, zero production environment variable changed.

**No migration applied to production. No production row modified. No Vercel/Supabase environment variable
changed. No deployment. Feature remains fully disabled. P0-C and P0-D remain blocked.**

**Next step (needs the founder):** review PR #55 as it now stands (Round 2's 8 contract-gap corrections plus
this round's 3 closing fixes), and either approve it for merge or request further changes. P0-C cannot start
until this PR is approved. This PR does not merge itself, does not apply any migration, and does not deploy.
## 23. SKU Performance — Daily Sales & Ad Spend Trends: Data Audit (P1-A, 2026-07-22)

**Founder requirement:** a new, separate workstream from Pincode Checker. The team needs one page
where they can see SKU-wise daily sales and advertising-spend trends, answering: which SKUs are
growing/declining, which are spending more, is the extra spend producing sales, which SKU has
spend but no sales, which SKU's TACOS is worsening, what changed yesterday, which products need
attention today, and is the underlying data fresh and trustworthy. Explicitly a **team operations
page, not a decorative dashboard**.

**Route / working name:** `/dashboard/sku-performance`, nav label "SKU Performance", subtitle
"Daily Sales & Ad Spend Trends."

**Branch / worktree:** `feature/sku-daily-sales-spend-audit`, in a brand-new, separate git
worktree (`/home/user/amazon-seller-toolkit-sku-audit`) — deliberately never touching the
existing Pincode P0-A/P0-B worktrees or branches (`amazon-seller-toolkit-pincode-p0a`,
`amazon-seller-toolkit-pincode-p0b`, PRs #54/#55). Built from latest `origin/master`
(`1e5a044`, PR #54 merged, PR #55 still open/unmerged — this new workstream does not depend on
or wait for PR #55).

**Customer/team problem:** no existing page joins SKU-level sales and SKU-level ad spend into one
trend view. `/dashboard/internal` (Stock Actions) and
`/dashboard/internal/easyhome-diagnostic` (Brahmastra) cover inventory/replenishment and a
broader Ads/finding-review workflow respectively, but neither is the requested "one page, SKU ×
day, sales + spend + trend + attention" operational view.

**Audit status: COMPLETE (P1-A only). Result: GO WITH RESTRICTIONS.** Full detail in
`SKU_DAILY_SALES_SPEND_DATA_AUDIT.md`. Summary of what was verified, by reading actual migrations/
importers/sync code (not assumed) and running read-only `SELECT`s against the live production
Supabase project (`okxfwcfxxrtmijmvztdq`):

- This is **not** a generic multi-tenant audit — the entire relevant `internal_*` table family is
  a single-team internal-ops toolkit (RLS-gated to one test account or the "Internal Tester"
  plan), and in practice **exactly one of the 3 workspaces** in production
  (`55a321c9-7729-4662-a494-9f1f1aa86846`, plan `Free`) has any real Ads/sales data at all — same
  single-workspace reality as the existing Brahmastra tooling.
- **SKU → Ads-spend mapping is direct** (Amazon's own `spAdvertisedProduct` report carries
  `advertisedSku`/`advertisedAsin` per row — no multi-hop campaign/ad-group ID join needed) and
  verified **100% clean on live data**: 112/112 distinct advertised SKUs, all-time, matched
  exactly to `amazon_listing_items` by SKU text, 0 unmapped, 0 ambiguous.
- **Structural caveat carried into the spec/plan**: `amazon_listing_items` has a DB constraint
  that forbids two SKUs from ever sharing one ASIN in that table, so a real FBA/FBM
  duplicate-listing case cannot currently be observed or proven safe — the RPC design must still
  implement and test the `unmapped`/`ambiguous` states even though today's data can't exercise
  them, and must never split spend arbitrarily across SKUs.
- Sales source: `internal_business_report_sku_sales_traffic` (SP-API Business Report, ASIN/SKU
  granularity, order-date based) — fresh through **2026-07-21** (yesterday). Spend source:
  `internal_ads_advertised_product_daily_rows` (Amazon Ads Reporting API v3, DAILY, **1-day click
  attribution** — not 7d/14d, must be labeled) — also fresh through 2026-07-21.
- **Data-accuracy risks found:** catalog table (`amazon_listing_items`, product title/image/
  brand) is **23 days stale**; only ~5.5–7.3 weeks of history exist today, so a 90-day range
  filter must show a real "data starts {date}" boundary, not a zero-filled chart; fulfillment-type
  data's only source is **29 days stale** and the purpose-built replacement table has **zero
  rows** — per the founder's own "only when trustworthy" instruction, the fulfillment filter must
  ship disabled in V1; Business-Report/Ads timezone (`Asia/Kolkata`) and date-boundary alignment
  between the two pipelines is a reasonable assumption but was **not independently proven**
  against a third source.
- **Organic sales (`Total − Ad-attributed`) is explicitly excluded from V1** per the founder's own
  instruction — both stated preconditions (attribution-window methodology, date-boundary
  alignment) are unresolved.

**Implementation stages (locked sequence, per `SKU_DAILY_SALES_SPEND_IMPLEMENTATION_PLAN.md`):**
P1-A (this entry, audit + locked definitions — complete) → P1-B (canonical daily SKU aggregation
RPCs + read-only API routes, no UI, migration written but not applied to production) → P1-C
(the `/dashboard/sku-performance` page UI) → P1-D (explainable flags, CSV export, Command Center
integration). **P1-B is explicitly not started in this task**, per instruction, pending founder
review of this audit.

**Recommended aggregation model:** a bounded `SECURITY DEFINER` RPC doing live server-side
aggregation (not a materialized table, not client-side aggregation) — current volume (24,608 Ads
rows + 4,500 Business Report rows for the one real workspace, both already indexed on
`(workspace_id, report_date DESC)`) does not yet justify a materialized-table refresh pipeline. A
concrete promotion trigger (~2–5M rows per workspace, or p95 RPC latency > ~800ms) is documented
for later, not built now.

**Dependencies:** reuses the existing `getInternalAccessContext()` auth gate (same as
`/dashboard/internal` and `brahmastra-data-health`) rather than building a second parallel gate.
Proposes reusing the existing `internal_brahmastra_thresholds` table (migration 054) for the
TACOS warning/critical bands and minimum-ad-spend-for-action floor in the P1-D explainable flags,
instead of inventing a second, competing threshold system.

**Blockers:** none structural. Two data-quality items worth resolving before or alongside P1-C
(not P1-B blockers): refreshing the `amazon_listing_items` catalog sync (23 days stale), and
independently verifying the two pipelines' date-boundary alignment before trusting the
"Yesterday" column to day-level precision.

**Verification this round:** read-only only — no `npm test`/`tsc`/`eslint`/`build` run, because no
application code was written (P1-A is documentation-only, as instructed). Every data claim above
is backed by either a repository file citation or a live read-only SQL query result, recorded in
full in `SKU_DAILY_SALES_SPEND_DATA_AUDIT.md`.

**No migration applied to production. No production row changed by this audit (all queries were
read-only `SELECT`s). No application code, API route, or UI changed. No deployment.**

**Next step (needs the founder):** review the three new documents
(`SKU_DAILY_SALES_SPEND_DATA_AUDIT.md`, `SKU_DAILY_SALES_SPEND_PRODUCT_SPEC.md`,
`SKU_DAILY_SALES_SPEND_IMPLEMENTATION_PLAN.md`) and the "GO WITH RESTRICTIONS" verdict, and either
approve starting P1-B or request changes to the locked metric definitions/flag formulas first.
P1-B does not start until that approval is given.

### §23 update 2 (2026-07-22) — PR #56 review correction round: 8 corrections closing definitional/evidence gaps, verdict unchanged (GO WITH RESTRICTIONS), still not merged

**Decision received:** "PR #56 is directionally approved as GO WITH RESTRICTIONS, but the audit
and locked metric definitions need one focused correction round before merge." Stayed on branch
`feature/sku-daily-sales-spend-audit`, PR #56. Still P1-A only: no migration, no RPC, no route, no
UI, no production writes. All corrections closed.

**Correction 1 — spend-weighted mapping coverage vs. SKU-count coverage.** The original audit's
"112/112 mapped" was a count of distinct SKUs, not a measure of spend, and risked being read as
"100% of spend is mapped." Data Audit §3a now explicitly names it SKU-count coverage; §3b adds
the spend-weighted question with a logical derivation (airtight, since row-level mapping state is
a pure function of which of the 112 already-proven-mapped SKUs a row belongs to) but is explicit
that the exact ₹ totals per window (all-history/30-day/7-day/yesterday) could not be independently
re-queried this round — see the DB-access disclosure below. §3c (value-weighted sales catalog
coverage) is reported as **UNKNOWN**, not estimated, for the same reason — SKU-count coverage
(98.7%) cannot safely be assumed to equal sales-value coverage.

**Correction 2 — auto (`ads_api_auto`) vs. manual-CSV-upload overlap.** Inspected the actual
`dedupe_key` construction (not assumed): both the automated JSON-report sync and the manual-CSV
import routes call the *exact same* parser functions (`sync-ads-reports.ts` converts JSON rows to
CSV via `jsonRowsToCsv()` before parsing), and both write paths' upsert logic
(`upsertByDedupeKey()` / the deep-reports import route) select existing rows by `dedupe_key`
**without filtering by `source`**, then update-by-`id` on a match or insert if not — **proving,
by code, that the same logical row can never exist twice regardless of source; the later sync
always overwrites the earlier one.** One real, honestly-stated gap: manual CSV exports' Campaign
Id column presence was not independently confirmed (no sample file exists in-repo), so if a
manual export ever omits it while the automated JSON path supplies a real one, the two paths'
keys could diverge for the same logical row — documented as an explicit risk with a conservative
P1-B aggregation rule (sum the single deduplicated table once, never re-sum by `source`).

**Correction 3 — source freshness is not SKU activity.** The Product Spec's old per-SKU "Data
delayed" rule (a SKU with no row for a date = stale) is retired — a SKU can have zero activity on
a given day for ordinary reasons. New, separated field sets: source-level
(`salesSourceLatestCompleteDate`/`adsSourceLatestCompleteDate`/`catalogLastSyncedAt` + their
`*State` companions, reusing `brahmastra-data-health.ts`'s existing status vocabulary) vs. SKU-level
(`lastSalesActivityDate`/`lastAdSpendActivityDate`/`lastAttributedSaleActivityDate`). The page
summary no longer collapses to one freshness bit — Sales/Ads/Catalog freshness are shown as three
separate facts, so a stale catalog sync can never imply yesterday's sales figure is stale.

**Correction 4 — missing row vs. confirmed zero.** Inspected `internal_data_refresh_runs`
directly: it proves sync completeness at **date-range granularity only** (`date_from`/`date_to`
per run), not per-day. A five-state coverage model is now locked in the Implementation Plan:
`BEFORE_HISTORY` / `SOURCE_NOT_COMPLETE` / `CONFIRMED_ZERO` / `REPORTED_VALUE` / `UNKNOWN` — an
unavailable date is never zero-filled, and a date inside a successfully-completed range with no
row is rendered as a real, positive `CONFIRMED_ZERO`, not left ambiguously blank. Day-level
precision beyond range-level is recorded as a possible future coverage-ledger enhancement, not
built.

**Correction 5 — flag definitions and zero-denominator truth tables.** "Spend without sales"
renamed to "Ad spend with no attributed sales" (it never claimed total ordered sales were zero;
the old name implied that). A documented, optional-only "Ad spend with no ordered sales" future
flag is named but explicitly not added without separate approval. Base sales/spend trend states
(`growing`/`declining`/`flat`/`new_activity`or`new_spend`/`no_activity`or`no_spend`) are now the
sole, documented definition of the "SKUs growing/declining" summary cards — the two efficiency
sub-flags (sales-growing-with-stable-spend / sales-growing-while-spend-falls) are demoted to
narrower Attention-status detail, not an alternate definition. Full ACOS/TACOS zero-denominator
truth tables locked (never display infinity; relative TACOS-deterioration only computed when both
periods have a defined TACOS).

**Correction 6 — flags moved into P1-B, sequence contradiction resolved.** The original sequence
deferred explainable flags to P1-D while the Product Spec's Attention-status column, Growing/
Declining filters, and default sort all depended on them from day one — a contradiction. Revised:
P1-B now owns aggregation **and** flag computation, filtering, and server-side sorting/pagination
(nothing computed client-side). P1-C is UI-rendering only. P1-D is narrowed to CSV export +
Command Center integration only.

**Correction 7 — SKU normalization and identity-conflict audit.** Read the actual normalization
code across all four+ pipelines — found **at least three different formulas** in live use
(`toLocaleUpperCase` no-trim for Business Report/Cost Master; `.trim().toUpperCase()` ASCII for
the Ads dedupe-key; `.trim().toUpperCase().replace(/\s+/g,' ')` for a transient Ads-to-cost-master
lookup), plus the catalog table itself (`amazon_listing_items.sku`, the join target every other
source is matched against) applies **no normalization at all**. "Ambiguous" is retired from the
mapping-state vocabulary (it depended on a schema-forbidden condition) and replaced with
`identity_conflict` — a concrete, reachable state (SKU matches, ASIN doesn't) that a real relist
could trigger. The listing-sync's real duplicate-ASIN behavior is now an exact, cited code fact
(`amazon/sync/listings/process/route.ts:203-211`: the upsert's `onConflict` target is the
SKU-based unique constraint; a second SKU for an existing ASIN collides with the *separate*
ASIN-based partial unique index instead, raises a genuine Postgres `23505`, which a bare
`try/catch` silently discards — `console.error` only, row never written, no caller ever sees it)
— replacing the prior round's unverified "silently rejected" characterization with its exact
mechanism.

**Correction 8 — timezone and currency contract.** Timezone/date-boundary alignment remains
explicitly unverified and is now a **named pre-production checkpoint**: the Yesterday column,
day-over-day deltas, and day-specific flags must stay internal/disabled until a real cross-check
against the Amazon Ads/Seller Central UI is performed and recorded; P1-B may still be built
against an explicit `p_as_of` parameter without waiting on it. Currency is no longer treated as a
hardcoded `'INR'` assumption — the API must return currency from the authorized Ads profile
context, and must reject (never sum, never silently convert) any aggregation that would span more
than one currency.

**DB-access disclosure (full honesty, not buried):** the Supabase MCP read-only SQL tool
(`execute_sql`, `list_tables`) was gated behind a tool-permission approval that remained blocked
for the entire session, including after an explicit approval was requested and granted mid-session
— confirmed to be a tool-specific gate (a different tool on the same server, `list_projects`,
succeeded) rather than a connectivity failure. Consequence: every fresh number this round needed
that required a genuinely new query (spend-weighted mapping ₹ totals, value-weighted sales
coverage, the auto/manual overlap date range and row counts, normalization-collision counts) could
not be obtained. Every one of these is explicitly marked **DERIVED** (with the logical argument
shown, §Data Audit §3b) or **UNKNOWN — blocked** (§3c, quantitative parts of §3d/§3e), with the
exact ready-to-run SQL included in the Data Audit doc, rather than estimated or fabricated. This
does not change the GO WITH RESTRICTIONS verdict (the qualitative/structural findings — 100%
SKU-count mapping, structurally-proven duplicate prevention, the exact duplicate-ASIN mechanism —
are all still directly evidenced), but it is recorded as an open P1-A closeout item: re-run the
four queries the moment DB access is available.

**Verification this round:** read-only/code-reading only — no `npm test`/`tsc`/`eslint`/`build`,
because no application code was written. `git status` will confirm only the three
`SKU_DAILY_SALES_SPEND_*.md` docs plus this tracker and `WORK_DONE_SUMMARY.md` changed — zero
migration/RPC/route/UI files touched.

**No migration applied to production. No production row changed (every query attempted was a
read-only `SELECT`; several could not run at all due to the tool-permission gate above, which by
definition also changed nothing). No application code, API route, or UI changed. No deployment.**

**Next step (needs the founder):** review the corrected three documents and confirm the "GO WITH
RESTRICTIONS" verdict stands, or flag anything in the DERIVED/UNKNOWN-marked sections (§Data Audit
§3b/§3c/§3d/§3e/§8) that should block P1-B until independently re-verified with live DB access.
P1-B does not start until that approval is given. Merge order note: PR #55 (Pincode P0-B) and PR
#56 both touch `BRAHMASTRA_MASTER_TRACKER.md`/`WORK_DONE_SUMMARY.md` — PR #56 should not merge
before PR #55 resolves; once #55 merges, this branch will be rebased onto the new `master`
preserving both PRs' doc entries before #56 can merge cleanly.

### §23 update 3 (2026-07-22) — PR #56 evidence closeout: the blocked queries are now directly SQL-verified, verdict unchanged (GO WITH RESTRICTIONS), still not merged

**Decision received:** "PR #56's review amendment is directionally approved. The previously
blocked read-only production queries have now been run successfully through an independent
reviewer. Make one final docs-only evidence-closeout commit." Stayed on branch
`feature/sku-daily-sales-spend-audit`, PR #56. Still P1-A only: no migration, no RPC, no route, no
UI, no production writes. This session's own Supabase MCP tool remained blocked (see §23 update 2)
— the numbers below were obtained by an independent reviewer running the exact queries this
audit's Update 2 round had already prepared and published as ready-to-run SQL, and are recorded
here in place of the prior DERIVED/UNKNOWN markers.

**Spend-weighted mapping coverage — resolved, 100% mapped spend in every window.** Workspace
`55a321c9-7729-4662-a494-9f1f1aa86846`, marketplace `A21TJRUUN4KGV`:

| Window | Rows | Total spend | Mapped spend % |
|---|---|---|---|
| All history (2026-06-01→2026-07-21) | 24,608 | ₹727,626.91 | 100% |
| Last 30 complete days | 14,303 | ₹432,127.53 | 100% |
| Last 7 complete days | 3,288 | ₹103,341.35 | 100% |
| Latest complete day (2026-07-21) | 467 | ₹15,028.24 | 100% |

Unmapped and identity-conflict spend: ₹0 in every window. This directly confirms — rather than
merely logically implies, as Update 2's derivation argued — the SKU-count mapping result (§23
update 2, 112/112).

**Value-weighted sales-catalog coverage — resolved.** Of 232 sales-active SKUs, 229 are
catalog-mapped by count (98.7%, unchanged); by **value**, mapped ordered sales are ₹61,440,420.18
of ₹61,464,612.18 total (**99.9606%**), and mapped units are 51,151 of 51,170 (**99.9629%**) — the
3 missing-catalog SKUs turn out to be lower-volume ones in this account, so value coverage is
actually slightly *higher* than SKU-count coverage, not lower as could have plausibly been the
case. SKU-count and value-weighted coverage are reported as two separate, non-interchangeable
statistics, per the explicit instruction, not blended into one number.

**Auto (`ads_api_auto`) vs. manual-CSV overlap — resolved, zero overlap, zero duplication.**
`manual_csv_upload` covers 2026-06-01→2026-06-14 (7,143 rows, ₹219,846.32 spend, ₹1,096,705.57
attributed sales); `ads_api_auto` covers 2026-06-15→2026-07-21 (17,465 rows, ₹507,780.59 spend,
₹2,314,253.82 attributed sales) — the two ranges are cleanly adjacent with **zero overlapping
dates, zero duplicate `dedupe_key` values, zero duplicate rows, ₹0 duplicate spend, ₹0 duplicate
attributed sales**. Row counts and spend both sum exactly to the all-history totals above,
cross-confirming both results independently. **Current production data has no source-date
overlap and no duplicate dedupe keys — therefore there is no current double-counting evidence.**
This is a fact about today's data specifically; the structural proof from §23 update 2 (shared
parser, source-unfiltered select-then-upsert-by-id) is what makes duplication impossible even if a
future overlap ever occurs. **The conservative P1-B rule stands regardless of this result: sum the
canonical table once, never separately sum source partitions together.**

**Still open at the time of this update:** the Data Audit §3e SKU-normalization-collision
**count** query was not part of this evidence-closeout round — resolved in §23 update 4 below,
during the PR #55/#56 merge-order rebase. Timezone/date-boundary alignment, catalog-metadata
staleness (23 days), fulfillment-data staleness (29 days), and the organic-sales exclusion remain
exactly as documented in §23 update 2 — genuine verification/freshness facts a read-only query
does not resolve.

**Verdict unchanged: GO WITH RESTRICTIONS.** Every number resolved this round confirmed what the
Update 2 methodology already expected — no double counting, no material accuracy problem surfaced.

**Verification this round:** docs-only — no `npm test`/`tsc`/`eslint`/`build`, no application code
written. `git status` confirms only the three `SKU_DAILY_SALES_SPEND_*.md` docs plus this tracker
and `WORK_DONE_SUMMARY.md` changed.

**No migration applied to production. No production row changed. No application code, API route,
or UI changed. No deployment.**

### §23 update 4 (2026-07-22) — merge-order closeout: PR #55 merged, PR #56 rebased, normalization evidence resolved

**Decision received:** "Proceed with the merge-order closeout." PR #55 (Pincode P0-B) was
re-verified immediately before merge — still open, `mergeable_state: clean`, not draft, head
exactly `f5edbf0400638a7c63f57eb449bb61caecf424da` (matching the approved commit, no newer commit
since), combined status `success` (Vercel deployment completed), one check run (`Vercel Preview
Comments`) `success` — then merged via a standard merge commit, producing
`b3d31f14b6952b9d5d25a7be0d594407a3aca8d5` (36 files changed). Migration 064's file now exists on
`master` as a result, but **was not applied to the production database** — the Pincode feature
remains fully disabled by flag, and this task never ran `apply_migration` or any equivalent
against the live Supabase project at any point across all of P0-A/P0-B. No production row changed.

**PR #56 rebase.** Performed only in the `feature/sku-daily-sales-spend-audit` worktree
(`/home/user/amazon-seller-toolkit-sku-audit`) — the Pincode worktrees were not touched. Fetched
`origin/master` (now `b3d31f1`), rebased the branch's 3 commits onto it. `BRAHMASTRA_MASTER_TRACKER
.md` and `WORK_DONE_SUMMARY.md` conflicted on the first commit, as expected (both PRs append at the
end of each file) — both conflicts were clean, non-overlapping appends (Pincode §22 content ending
right where this SKU Performance §23 content begins), resolved by keeping both sides concatenated
in their original order, dropping only the three conflict-marker lines. The remaining two commits
(the review correction round, the evidence closeout) applied without any further conflicts. New
head: `ff0439c1aa01a214becf244c010a7463fa055e16`, based on `b3d31f1`. Verified: every Pincode §22
update (1 through 11) and this SKU Performance §23 (updates 1 through 3) present in the rebased
tracker; every Pincode and SKU Performance entry present in the rebased `WORK_DONE_SUMMARY.md`;
`git diff --stat origin/master...HEAD` shows exactly 5 files changed
(`BRAHMASTRA_MASTER_TRACKER.md`, `SKU_DAILY_SALES_SPEND_DATA_AUDIT.md`,
`SKU_DAILY_SALES_SPEND_IMPLEMENTATION_PLAN.md`, `SKU_DAILY_SALES_SPEND_PRODUCT_SPEC.md`,
`WORK_DONE_SUMMARY.md`) — no application code, no migration, no RPC, no route, no UI. Pushed with
`--force-with-lease`.

**Normalization evidence closed out.** The one item §23 update 3 left open — the Data Audit §3e
SKU-normalization-collision count — was run successfully, read-only, against production by an
independent reviewer during this same closeout, using the canonical candidate
`trim(SKU).toUpperCase()`: **zero normalization collisions**, per-source (Ads 112, Sales 232,
Catalog 462, Cost master 400 — each source's canonical-distinct-SKU count exactly equals its
raw-distinct-SKU count) and combined across all four sources. Canonicalization recovers **zero**
additional matches over the exact-string joins already established (Ads→catalog 112/112,
Sales→catalog 229/229, Cost master→catalog 302/302, all identical whether canonical or exact).
Locked conclusions: current production data has zero collisions; canonicalization doesn't change
today's mapping; raw SKU stays the display value; P1-B may use `trim().toUpperCase()` as a
defensive canonical join key; P1-B must still detect/reject any future canonical collision rather
than silently merging two distinct raw SKU identities. Full detail in Data Audit §3e/§8.

**Every query this audit ever marked blocked or open is now resolved.** The only genuinely open
items across the whole P1-A audit are verification/freshness facts, never blocked queries:
timezone/date-boundary alignment (a named pre-production checkpoint), catalog-metadata staleness
(23 days), fulfillment-data staleness (29 days), and the organic-sales exclusion.

**Verdict unchanged: GO WITH RESTRICTIONS.**

**No migration applied to production. No production row changed by this task. No application
code, API route, or UI changed. No deployment. P1-B not started.**

**Next step (needs the founder):** PR #56 is now rebased onto the latest `master` (with PR #55
merged), evidence-complete, and open for final merge review. **PR #56 has not been merged** — that
remains a separate, explicit step pending founder review. P1-B does not start until that approval
is given.

### §23 update 5 (2026-07-22) — final API/coverage contract consistency pass, still not merged

**Decision received:** "PR #56 is very close, but it is not approved to merge yet. Make one final
docs-only contract correction." Stayed on branch `feature/sku-daily-sales-spend-audit`, PR #56.
Still P1-A only: no migration, no RPC, no route, no UI, no production writes, no merge. Four
corrections closing internal-consistency gaps found on review, none requiring new production
queries.

**Correction 1 — coverage-state model's internal contradiction.** The five-state model locked in
§23 update 2 had `SOURCE_NOT_COMPLETE` and `UNKNOWN` **both** independently claiming "no covering
refresh-run row exists" as a qualifying condition — logically impossible for the two to be
mutually exclusive under one priority order. Fixed with an explicit deterministic decision order
in `SKU_DAILY_SALES_SPEND_IMPLEMENTATION_PLAN.md` §3: (1) `REPORTED_VALUE` — a real row wins
regardless of refresh-run history; (2) `BEFORE_HISTORY` — before the source's earliest date, never
used for an in-history gap; (3) `CONFIRMED_ZERO` — requires an **existing, accepted successful**
refresh run (`status='success'`, `rows_rejected=0`, exact source/dimension match) covering the
date, no row found; (4) `SOURCE_NOT_COMPLETE` — covering attempts **do exist** but none succeeded;
(5) `UNKNOWN` — no row **and** no refresh-run evidence at all covers the date. "No covering run"
now belongs to `UNKNOWN` alone. New supporting code evidence: direct grep confirms the manual-CSV
Ads import route (`ads-deep-reports/import/route.ts`) writes **zero** `internal_data_refresh_runs`
rows — only the automated sync script does (10 write sites) — so no manual-CSV-imported date can
ever reach `CONFIRMED_ZERO`/`SOURCE_NOT_COMPLETE`; an absent row there is `UNKNOWN` unless a future
upload-coverage ledger proves the complete date/SKU universe. Recorded in Data Audit §3d as well,
since it is new code-inspection evidence, not just a plan-doc rewording.

**Correction 2 — selected date-range contract for the summary RPC.** The Product Spec said summary
cards operate over a selected date range, but the Implementation Plan's proposed
`get_sku_performance_summary` RPC only took `p_as_of`. Fixed: the RPC signature now also takes
`p_date_from`/`p_date_to` (the selected, complete-day range driving the cards/table), kept
independent of the separate `p_as_of` anchor (which drives only the fixed Yesterday/trailing-7/
prior-7/trailing-30/day-over-day comparison windows, never derived from `CURRENT_DATE`). Response
now explicitly returns `requestedDateFrom`/`requestedDateTo`/`effectiveDateFrom`/
`effectiveDateTo`/`asOf`/`salesHistoryStartsAt`/`adsHistoryStartsAt`/`wasRangeClamped`/
`clampReason` — a requested range predating available history is reported as clamped, never
silently zero-filled.

**Correction 3 — canonical SKU universe.** The Product Spec's Seller SKU column previously read
"`amazon_listing_items.sku` (fallback: raw SKU if no catalog match)" — implying the catalog table
drives which SKUs appear at all. Locked instead: the summary RPC's driving SKU universe is a
`UNION` of canonical identities across `internal_business_report_sku_sales_traffic`,
`internal_ads_advertised_product_daily_rows`, `amazon_listing_items`, and
`internal_sku_cost_master` — sales-only and Ads-only SKUs stay visible, a missing catalog row never
hides real sales/spend, and a SKU with no catalog match renders as "Unknown product." Displayed raw
SKU (when the same canonical identity appears across sources) follows a fixed precedence: catalog
→ Business Report → Ads → cost master. Canonical key used only for matching, never for merging
distinct raw SKUs — a future collision surfaces as `identity_conflict`, never a silent merge.

**Correction 4 — pagination vs. summary counts.** Locked that the companion summary object's
totals (sales/spend/growing/declining counts, mapping-coverage breakdown) are full-filtered-scope
aggregates, computed before `p_limit`/`p_offset` is applied — never derived from only the current
page. Added explicit pagination/count fields to the RPC response: `totalSkuCountBeforeFilters`,
`totalMatchingSkuCountAfterFilters`, `returnedSkuCount`, `limit`, `offset`, `hasMore`. Filtering and
sorting happen server-side, entirely before pagination.

**Documents amended:** `SKU_DAILY_SALES_SPEND_IMPLEMENTATION_PLAN.md` (§2 RPC shape, §3 coverage-
state model, §4 performance requirements, §6 P1-A status, §7 blockers), `SKU_DAILY_SALES_SPEND_
PRODUCT_SPEC.md` (§3 summary cards, §5 main table Seller SKU column, §7 date-range filter),
`SKU_DAILY_SALES_SPEND_DATA_AUDIT.md` (§3d — new refresh-run code-inspection finding), this tracker
entry, and `WORK_DONE_SUMMARY.md`.

**Verdict unchanged: GO WITH RESTRICTIONS.** These are internal-consistency corrections to the
locked contract, not new data findings — nothing here changes the underlying audit numbers.

**Verification this round:** docs-only — no `npm test`/`tsc`/`eslint`/`build`, no application code
written. `git diff --stat origin/master...HEAD` confirms exactly the five
`SKU_DAILY_SALES_SPEND_*.md`/tracker/`WORK_DONE_SUMMARY.md` docs changed — no migration, RPC,
route, or UI file touched.

**No migration applied to production. No production row changed. No application code, API route,
or UI changed. No deployment. P1-B not started. PR #56 not merged.**

**Next step (needs the founder):** PR #56 remains open for final merge review with this contract
correction applied. **PR #56 has not been merged** — that remains a separate, explicit step pending
founder review. P1-B does not start until that approval is given.

### §23 update 6 (2026-07-23) — PR #56 merged; P1-B built: migration, 2 RPCs, TypeScript data
### layer, 2 read-only API routes, SQL + TypeScript test suites — no UI, migration not applied

**PR #56 merged.** Re-verified immediately before merge per the founder's explicit checklist: open,
not draft, `mergeable_state: clean`, head exactly `d93dd71acfbaf2473aa98119dd3e463487a66b40`
(matching the approved commit), base = current `master`, branch zero commits behind master, exactly
the five documented files differed, Vercel check `success`, no newer commit since approval, no
application/API/UI/migration file present. Merged via a standard merge commit:
`e90fc2b96211c17163d97a4a0414af02b06eb491` (5 files changed, 1,880 insertions, 0 deletions — the
five `.md` docs only). No production schema or row changed by the merge itself.

**P1-B started, per explicit founder instruction, in a brand-new worktree**
(`/home/user/amazon-seller-toolkit-sku-p1b`, branch `feature/sku-performance-p1b-data-api`, based on
`origin/master` post-merge) — the P1-A audit worktree and both Pincode worktrees were never touched.
**P1-C (UI) was not started** — confirmed by the production build output listing exactly the two new
API routes and no `/dashboard/sku-performance` page.

**Migration `065_sku_performance_p1b_rpcs.sql`** (next number after `064`, inspected directly, not
guessed): two `SECURITY DEFINER` RPCs (`get_sku_performance_summary`, `get_sku_performance_daily`)
plus two supporting partial indexes on `internal_data_refresh_runs` for the coverage-state range-
overlap lookups. `REVOKE EXECUTE FROM PUBLIC` + `GRANT EXECUTE TO service_role` on both, fixed
`search_path`, every parameter validated before any query, no generic RPC passthrough. **No existing
source table's rows are read/written except via plain `SELECT`. No materialized table (Implementation
Plan sec1 — not P1-B scope). Migration file exists on this branch only — never applied to any
database, local scratch excepted for testing.**

**Implementation decisions the proposed contract left open, recorded exactly as made (not silently
assumed):**
1. `internal_ads_advertised_product_daily_rows` has **no `marketplace_id` column of its own**
   (confirmed directly against migrations 039/049) — every Ads-side query joins through
   `amazon_ads_profiles` (`profile_id` → `marketplace_id`) instead.
2. Ads-side `internal_data_refresh_runs` coverage matching filters by `workspace_id` + `profile_id`
   (resolved via `amazon_ads_profiles` for the requested workspace/marketplace) and only *additionally*
   requires `marketplace_id` equality when that column is non-null on the run row — defensive, since
   the automated sync populating it was not independently confirmed to always set it.
3. Product Spec sec3's "Mapping coverage" card (a SKU-count ratio among SKUs with spend) and
   Implementation Plan sec2's "spend-weighted mapping coverage breakdown" (a spend-$ ratio) are two
   different, both-locked metrics — the RPC returns **both** (`mappingCoverage.bySkuCount` and
   `.bySpend`), never picking one and dropping the other document's requirement.
4. "Mapping incomplete" (Product Spec sec6.4#8) is implemented literally as `mapping_state <>
   'mapped'`, which does include `not_applicable` rows — exactly as the locked truth table states.
5. The driving SKU universe is the **all-time** canonical union in workspace+marketplace scope, never
   limited to the requested date range — a SKU with zero activity in the selected range still appears
   as `no_activity`/`no_spend`, it does not disappear from the table.
6. Source-health classification (`salesSourceState`/`adsSourceState`/`catalogSourceState`) is
   deliberately **not** computed in SQL. `brahmastra-data-health.ts`'s real classifier
   (`evaluateSyncedSource`) is a private, non-exported helper coupled to connection/OAuth-error
   inspection this RPC has no access to; duplicating it in SQL would be exactly the reinvention the
   Product Spec warns against. Instead the RPC returns raw facts (latest complete date, most recent
   refresh-run status/timestamp) and a new, narrower TypeScript classifier
   (`lib/sku-performance/source-health.ts`) derives the *State fields, reusing the same
   `SourceHealthStatus` vocabulary type. **Recorded scope limitation:** this classifier never returns
   `auth_required`/`rate_limited` — only `not_configured`/`failed`/`stale`/`healthy`.
7. `workspaceId` is **never** accepted as a route query parameter on either endpoint — it comes only
   from `getInternalAccessContext()`, so a caller cannot request another workspace's data by supplying
   an arbitrary id (stricter than pincode-monitoring's pattern, which does accept a `workspaceId` param
   because that feature's access resolution is shaped differently).
8. The source-level "Data delayed" flag (Product Spec sec6.4#7) is computed once per response and
   merged into every row's `flags.dataDelayed` by the TypeScript data-access layer
   (`lib/sku-performance/summary.ts`), not computed per-row by the RPC — it is identical for every row
   in a given response by definition (a source-level fact, never a per-SKU one).

**RPC signatures** (exact, from the migration): `get_sku_performance_summary(p_workspace_id uuid,
p_marketplace_id text, p_date_from date, p_date_to date, p_as_of date, p_limit integer, p_offset
integer, p_sku_filter text, p_asin_filter text, p_category_filter text, p_brand_filter text,
p_growing_only boolean, p_declining_only boolean, p_spend_spike_only boolean,
p_no_attributed_sales_only boolean, p_high_tacos_only boolean, p_unmapped_only boolean,
p_identity_conflict_only boolean, p_sort text) RETURNS jsonb` and `get_sku_performance_daily(
p_workspace_id uuid, p_marketplace_id text, p_sku text, p_date_from date, p_date_to date) RETURNS
jsonb`.

**TypeScript data layer** (`esolz-app/src/lib/sku-performance/`, 8 files): `types.ts` (response-shape
mirror), `rpc.ts` (the two hardcoded RPC wrappers, `RpcClient` injectable interface, never a generic
`.rpc(name, params)` passthrough), `validation.ts` (bounds/format checks, no Zod dependency — matches
the existing hand-rolled convention), `responses.ts` (`jsonOk`/`jsonError`/`internalError`/
`mapInvalidParameters`), `source-health.ts` (the classifier above), `summary.ts`/`daily.ts` (thin
real-I/O wrappers calling `createAdminClient()`, merging source-health facts).

**Routes** (`esolz-app/src/app/api/sku-performance/`): `GET /summary` and `GET /[sku]/daily`, both
gated by `getInternalAccessContext()` (same gate as `/api/internal/brahmastra-data-health`), bounded
parameters mirroring `pincode-monitoring`'s route convention (explicit `MAX_*` constants, strict
parsing, no silent coercion). **No write route of any kind exists** — confirmed by a static-source
test that greps for POST/PUT/PATCH/DELETE exports.

**Test suites:**
- SQL (`esolz-app/supabase/tests/sku-performance-p1b/`, adapted directly from `pincode-p0a`'s scratch-
  DB runner — same safety gates, no concurrency phase since both RPCs are pure reads with no claim/
  finalize-style locking): 19 sequential correctness tests (canonical union visibility, campaign-
  aggregation-before-join, mapping states incl. identity_conflict, base trend states and every
  Attention flag, ACOS/TACOS zero-denominator truth table, pagination-vs-summary independence,
  filters-before-pagination, deterministic sort, currency_mismatch, cross-workspace/marketplace
  isolation, the full five-state coverage model including the "later failed retry never erases an
  earlier CONFIRMED_ZERO" case and the manual-CSV-shaped gap, and every hard parameter ceiling on both
  RPCs) **all passed**, run against a real local Postgres 16 instance bootstrapped from the complete
  001–065 migration history. EXPLAIN ANALYZE at a representative 500-SKU/90-day volume (with a
  comparable-volume second workspace diluting selectivity) confirmed both underlying scans hit the
  existing workspace-prefixed indexes, never a sequential scan — **also passed**. The end-to-end RPC
  call itself measured ~4.95s on this specific unoptimized, cold-cache local scratch VM at that
  volume — recorded honestly as a data point, not claimed as production-representative (the
  Implementation Plan's ~800ms figure is an explicit *production*-tuned promotion-trigger threshold,
  not a P1-B build gate).
- TypeScript (`esolz-app/src/lib/sku-performance/__tests__/`, `node:test` + `tsx`, matching
  `pincode-monitoring`'s convention exactly): 57 new tests (parameter bounds/validation, response
  shaping, the source-health classifier's every branch, the RPC wrapper's exact parameter mapping and
  transport-error handling, and a static-source suite asserting no client component, no write route,
  every route calls the access gate, `workspaceId` is never read from the query string, and the only
  two Postgres RPC names called anywhere in this feature are the two locked ones) **all passed**.

**Full verification, this round:** `npm test` (whole repo, not just this feature) — **200/200
passed, zero regressions**. `npx tsc --noEmit` — **0 errors**. `npx eslint` on every new file — **0
errors**. `npm run build` — **succeeded**, route listing shows exactly `/api/sku-performance/summary`
and `/api/sku-performance/[sku]/daily` as the only two new routes, no new UI page.

**Diff scope:** exactly 4 new paths, nothing else touched: `esolz-app/supabase/migrations/
065_sku_performance_p1b_rpcs.sql`, `esolz-app/supabase/tests/sku-performance-p1b/`,
`esolz-app/src/lib/sku-performance/`, `esolz-app/src/app/api/sku-performance/`.

**No migration applied to production. No production row changed. No existing dashboard or route
modified. P1-C (UI) not started. No deployment triggered intentionally** — pushing this branch will
trigger the same automatic Vercel PR-preview build every prior round in this project has triggered,
not a production deploy.

**Next step (needs the founder):** review the new PR for P1-B. **Not merged** — pending explicit
founder approval, same as every prior round. The migration must be applied to a real (non-scratch)
Supabase project only after that approval, as a separate, explicit step. P1-C (the
`/dashboard/sku-performance` page UI) remains not started.

### §23 update 7 (2026-07-23) — PR #57 correction round: six correctness fixes, still not merged, migration edited in place

Independent code review of PR #57 found six correctness blockers before it was ready for merge. This
was one ordinary correction round (MVP Fast Delivery Mode) on the same branch/PR — **migration
`065_sku_performance_p1b_rpcs.sql` was edited in place**, not superseded, because it has never been
applied anywhere except a disposable local scratch database. No new PR, no product-spec rewrite, no
migration applied to production.

**Fix 1 — mixed-period TACOS.** `commonEffectiveDateFrom = GREATEST(requestedDateFrom,
salesHistoryStartsAt, adsHistoryStartsAt)` replaces the old `LEAST()`-based combined start. Combined
TACOS now sums spend/sales only over that common range; a missing source is never coalesced to the
requested start and treated as if it existed. `dateRange` now separately returns
`commonEffectiveDateFrom/To`, `salesEffectiveDateFrom`, `adsEffectiveDateFrom`, and `clampReasons` as
an array (was a single lossy string).

**Fix 2 — sort order.** The final `jsonb_agg` was silently re-sorting by `canonical_sku` regardless of
the requested `p_sort`, discarding the `paged` CTE's correct ordering. Fixed with a `ROW_NUMBER()`
assigned after the real sort, paginated and re-aggregated by that stable row number.

**Fix 3 — summary coverage truth.** The summary RPC used to `COALESCE` a missing source row to zero
without proving coverage. New per-(window, source) coverage model — `complete` / `partial` /
`before_history` / `source_not_complete` / `unknown` — computed once per window×source pair (not
per-SKU) via two new helpers, `_sku_perf_window_coverage()` and `_sku_perf_rollup_state()`. Trends
resolve to `no_comparable_baseline` (never a false `no_activity`/`no_spend`) when their required
windows aren't complete, and no flag is derived from an incomplete/unknown trend. Every ratio now
returns `{value, state}` with `normal`/`not_applicable`/`undefined`/`undefined_high_risk`/`unknown`.

**Fix 4 — cross-source identity collisions.** Canonical-collision detection now combines raw-SKU
evidence from all four sources (Catalog, Business Report, Ads, Cost Master); a collision anywhere in
that combined set — same-source or cross-source — makes the row `identity_conflict`. An
identity_conflict row suppresses every window/trend/flag except `mappingIncomplete` and carries a new
`identityConflictEvidence` object instead. The daily RPC now short-circuits to
`{result: 'identity_conflict', evidence}` before any day-by-day work, never a combined series.

**Fix 5 — strict validation.** SQL: a hard 400-day range ceiling now applies to the summary RPC too
(previously daily-only), and future-date rejection uses the requesting marketplace's own Ads-profile
timezone when configured, with no `CURRENT_DATE + 1` grace day when it isn't. TypeScript: `limit`/
`offset`/boolean query params are now parsed by strict whole-string validators
(`validateLimit`/`validateOffset`/`validateBooleanFlag` in `validation.ts`) that reject malformed
input (`"10abc"`, decimals, out-of-range) with a 400 instead of silently clamping or defaulting. The
daily route's redundant `decodeURIComponent()` call — Next.js already decodes dynamic route segments,
so this was double-decoding and could throw on a literal percent-containing SKU — was removed.

**Fix 6 — truthful source health.** `MAX(report_date)` is no longer called "latest complete."
`salesLatestDataDate`/`adsLatestDataDate` (honest "latest row seen") are now returned separately from
`salesLatestAcceptedCompleteDate`/`adsLatestAcceptedCompleteDate` (latest `date_to` among ONLY
`status='success' AND rows_rejected=0` runs), plus `salesLastRunRowsRejected`/`adsLastRunRowsRejected`.
The TypeScript classifier (`source-health.ts`) now judges freshness against the accepted-complete date
and maps every run status conservatively into the existing `SourceHealthStatus` vocabulary:
`failed`→failed, `partial_success`/`running`/`skipped-with-stale-evidence`/`success-with-rejected-rows`
→stale, only a clean accepted-and-current success→healthy. `dataDelayed` is derived from this, never
from row presence alone.

**Narrow contract cleanup:** (1) Cost Master (no `marketplace_id` column) was removed from the
`universe` union — it now only enriches an SKU already present via Catalog/Sales/Ads, never
independently introduces a Cost-Master-only SKU into every marketplace. (2) `mappingIncomplete` is now
`true` only for `unmapped`/`identity_conflict`, never `not_applicable` (no advertising activity is not
a mapping problem). (3) `stale_metadata` remains a documented, deliberate MVP deferral (confirmed never
implemented anywhere, including the TS `MappingState` type). (4) Summary-level ACOS/TACOS are now
`{value, state}` objects, gated by a new workspace-scope coverage check, not a bare nullable number.

**Performance.** The representative 500-SKU/90-day benchmark measured ~12.4s before this round's
`auto_explain`-driven investigation found the actual dominant cost: **Postgres JIT compilation**, not
query execution — ~11s of the ~12.4s was JIT Optimization+Emission compiling ~200 expression functions
for a plan whose cost estimate crosses the JIT thresholds, while real plan execution finished in
~1.1s. Both RPCs now set `jit = off` in their function definition (migration decision #11) — a
targeted, per-function setting, not a server-wide change, an index, or a materialized table. Three
warm runs after the fix: **1028ms, 909ms, 893ms (median 909ms)** — comfortably under the 2s target and
the original "roughly five seconds is not acceptable" complaint.

**Tests:** SQL sequential suite rewritten with new/expanded fixtures and assertions for every fix above
(same-source and cross-source collision fixtures, a dedicated marketplace M3 for the coverage-gap
daily-model tests so they never collide with M1's now-extended "healthy account" coverage, a dedicated
marketplace M4 fixed safely in the past for the partial_success/unknown-window trend-suppression test
so it can never collide with the marketplace-local future-date check) — **all pass**. TypeScript
(`validation.test.ts`, `source-health.test.ts`, `static-checks.test.ts` updated/extended) — **225/225
pass**. `npx tsc --noEmit` — 0 errors. `npx eslint` on every changed file — 0 errors. `npm run build` —
succeeded, same two routes as before, no new UI.

**No migration applied to production. No production row changed. Not merged** — pending founder review
of the corrected PR #57.

### §23 update 8 (2026-07-23) — PR #57 follow-up: ASIN-mismatch identity conflicts unified with raw-SKU collisions, exact 400-inclusive-day ceiling, still not merged

One small follow-up commit on top of update 7, same branch/PR, migration edited in place again (still
never applied outside a local scratch DB).

**ASIN-mismatch identity conflict.** `identityConflictEvidence` (both RPCs) now carries `reasons`
(`raw_sku_collision` and/or `advertised_asin_catalog_asin_mismatch`), `catalogAsin`, and
`advertisedAsins`, not just the four raw-SKU arrays — an ASIN-mismatch conflict (Catalog and Ads agree
on the raw SKU string but disagree on ASIN) previously produced evidence that never named the ASINs
actually in conflict. `get_sku_performance_daily`'s upfront short-circuit previously only fired for a
raw-SKU collision; a SKU with only an ASIN mismatch (e.g. `SKU-CONFLICT-ASIN`) silently got a normal
per-day `success` series from the daily endpoint despite the summary endpoint correctly flagging it
`identity_conflict`. The daily RPC now uses the exact same two-reason decision as the summary RPC's
`mapping_state` (same precedence — an ads-absent SKU is never `identity_conflict` in either RPC), so
the two RPCs can never disagree about a given canonical SKU's conflict status. Also fixed a latent
false-positive: the ASIN-mismatch boolean is now guarded on an actual catalog ASIN being present
(`cg.asin IS NOT NULL` / `v_catalog_asin IS NOT NULL`) — without that guard, a catalog-absent SKU with
any advertised ASIN would have spuriously read as a "mismatch" (`x IS DISTINCT FROM NULL` is true for
any non-null x).

**Exact 400 inclusive days.** Both RPCs' range ceiling checked `(dateTo - dateFrom) > 400`, a day
DIFFERENCE, not an inclusive calendar-date count — it silently accepted 401 inclusive dates. Both RPCs
and both TypeScript routes now check the inclusive count (`+ 1`); exactly 400 inclusive dates is
accepted, 401 is rejected. The inclusive-day math is now a shared, directly-tested helper
(`isRangeWithinInclusiveDays` in `validation.ts`) rather than inlined per route.

**Tests:** SQL — new/extended assertions (TEST 4b/4c/4d/4e/4f, TEST 16j, TEST 19c) covering both
conflict reasons independently, summary/daily conflict-status consistency across a raw-SKU-collision
SKU, an ASIN-mismatch SKU, and a normal mapped SKU, and the exact 400-vs-401 inclusive boundary on both
RPCs — **all pass**. TypeScript — 231/231 pass (6 new tests for `inclusiveDayCount`/
`isRangeWithinInclusiveDays`). `npx tsc --noEmit` 0 errors. `npx eslint` 0 errors on every changed
file. `npm run build` succeeded, same two routes, no new UI. The P1-C1 JSON fixture
(`p1c1-sample-responses.json`) was regenerated to reflect the new evidence shape.

**No migration applied to production. No production row changed. Not merged** — pending founder review
of the corrected PR #57.

### §23 update 9 (2026-07-23) — founder priority change: PR #57 merged, P1-C1 paused, SKU Daily Trends V0 built and opened as PR #59

**Priority change, verbatim intent:** the founder deprioritized the full P1-C1 scope (a separate,
still-open PR #58 on branch `feature/sku-performance-p1c1-ui`, left untouched and not worked further)
in favor of a narrower, faster "SKU Daily Trends V0" — the same route
(`/dashboard/sku-performance`) but a deliberately smaller feature set, to get an internally-usable
daily SKU/ASIN sales-and-spend view shipped same-day. Pincode, Command Center, Actions Inbox, Finance,
and competitor work were explicitly out of scope for this task.

**Step 1 (merge PR #57):** already complete before this instruction arrived — re-verified: PR #57 was
merged at exactly the founder-approved head `4909991`, merge commit `92594ff`, ordinary merge (not
squashed). No re-merge action was taken or possible (GitHub reports it merged).

**Step 2 (apply migration 065 to production) — blocked, not completed.** Verified via `list_migrations`
against the production Supabase project (`okxfwcfxxrtmijmvztdq`) that production has migrations only
through `059_review_solicitation_orders` — migrations 060-064 (confirmed Pincode P0-A/P0-B) and 065 are
both **not applied**, exactly as expected. Read the full 065 migration and grepped for any
`INSERT/UPDATE/DELETE/TRUNCATE/DROP/CREATE TABLE` statement — zero matches; confirmed its only
statements are 2 additive `CREATE INDEX IF NOT EXISTS`, 4 `CREATE OR REPLACE FUNCTION`, and
`REVOKE`/`GRANT` scoped to `service_role`, exactly matching the founder's safety description. However,
three separate Supabase MCP tool calls (`list_tables`, `get_project`, and a real `apply_migration`
attempt) all returned `MCP tool call requires approval` and did not proceed, while the read-only
`list_migrations` call succeeded — indicating a session-level permission gate on the higher-risk
Supabase tools that did not resolve. Per the founder's own instruction ("stop immediately and report
before proceeding if migration 065 cannot be safely applied"), this was not forced through; migration
065 remains unapplied to production pending that permission being granted.

**Step 3 (SKU Daily Trends V0) — built, tested, PR opened.** Fresh worktree/branch
`feature/sku-daily-trends-v0` off latest `origin/master`. Built exactly the narrow scope requested: a
date-range control defaulting to the latest 30 *complete* marketplace-local days (ending yesterday,
never today — today's data can never honestly be called complete), a single free-text search box
(SKU/ASIN/product title), a 12-column table reading only the summary API's selected-range metrics, a
compact freshness strip, a per-row inline-expanding daily trend chart (no drawer/sheet framework), and
every required basic state (loading/unauthorized/unavailable/error/empty/no-comparable-data).
Deliberately excluded everything the founder listed as out of scope (summary cards, advanced filters,
CSV export, thresholds, drawer framework, sort control, server pagination).

**A real correctness bug caught before shipping:** the summary RPC ANDs `p_sku_filter` and
`p_asin_filter` together (`WHERE (sku ILIKE ...) AND (asin ILIKE ...)`), not OR. The natural approach
of sending one free-text search term as both params (which the P1-C1 branch's `query.ts` also did,
mislabeled there as "OR-like widening") would have silently *narrowed* results instead, excluding a
legitimate SKU-only or ASIN-only match. Fixed by never sending search to the API as a filter param at
all for V0's single search box — it is applied entirely client-side (against the page already
returned) instead, matching on SKU, ASIN, and product title.

**Chart truth-rule enforcement:** the daily trend chart's `Line` components deliberately omit
`connectNulls` — a day whose `coverageState` isn't `REPORTED_VALUE`/`CONFIRMED_ZERO` (i.e.
`UNKNOWN`/`SOURCE_NOT_COMPLETE`/`BEFORE_HISTORY`) maps to `null` and renders as a genuine gap in the
line, never a fabricated zero. The per-day ACOS/TACOS breakdown beneath the chart shows a value only
when `state === 'normal'` (blank otherwise, not even a word) — a narrower rule than the table's fuller
state-label treatment, per the founder's explicit instruction. An identity-conflict row never fetches
or renders a chart; it shows a compact notice (reasons, catalog ASIN, advertised ASINs) reusing the
evidence already present in the summary response, avoiding a redundant daily-RPC round trip for a SKU
already known to be conflicted.

**Delivery-speed process followed:** commit 1 (table + search + date range + freshness strip + all
basic states) was committed and pushed as soon as it built and tested clean, and PR #59 was opened as a
draft immediately — not waiting for the chart. Commit 2 (the daily chart) followed once verified.

**Tests:** 39 new focused unit tests (`format.test.ts`, `query.test.ts`) covering exactly what was
asked — unknown-values-never-zero, identity-conflict suppression, ratio-state rendering, date-range
behavior (yesterday-not-today default, month-boundary correctness), plus chart-gap/no-comparable-data
derivation. `npm test` (whole repo): 270/270 pass. `npx tsc --noEmit`: 0 errors. `npx eslint` on every
changed file: 0 errors except the same pre-existing, codebase-wide `react-hooks/set-state-in-effect`
finding on the standard fetch-on-mount idiom already present unmodified in `brand-analytics/
search-terms`, `buybox`, `alerts`, and `reports` — not a regression. `npm run build` succeeded;
`/dashboard/sku-performance` builds as a static route. No new SQL test round was run (not needed — no
SQL was changed).

**Live browser / production verification was not possible in this environment** (no Supabase
credentials configured, so `next dev` cannot pass the dashboard's auth middleware) — stated explicitly
rather than claimed.

**No migration applied to production (blocked, see Step 2). No production row changed. PR #59 opened
(both commits pushed, marked ready for review), not merged, not deployed** — pending (a) the Supabase
migration-apply permission being resolved, and (b) explicit founder go-ahead to merge and deploy.

### §23 update 10 (2026-07-28) — migration 065 live, PR #59 merged and deployed, SKU Daily Trends V0 ready for team use

**Migration 065: applied.** The Supabase MCP `apply_migration` tool remained blocked across every
attempt this session (explicit rejections and repeated `MCP tool call requires approval` errors, never
an approval dialog) — declined to hunt for a bypass (raw DB credentials, browser session) around that
gate, since it's a deliberate approval control, not a bug to route around. The founder applied the
exact byte-verified (SHA-256 `30518d55...`) merged-master SQL manually via the Supabase Dashboard SQL
Editor instead. Verified live via read-only `execute_sql` (itself intermittently gated, but succeeded
on retry): `get_sku_performance_summary` and `get_sku_performance_daily` both return real production
data. Migration-history reconciliation (065 does not appear in `list_migrations`, since a manual SQL
Editor apply doesn't register there the way the CLI/MCP path would) is tracked as a separate, non-
blocking follow-up — the functions/grants themselves are confirmed live and correct, which is what
actually matters functionally.

**Production data verified real, not fabricated.** Summary RPC for the production workspace/marketplace
over the latest 30 complete days: `result: success`, 466 SKUs returned, `currencyCode: INR`, sales
accepted-complete through 2026-07-27 (yesterday), ads accepted-complete through 2026-07-25. Daily RPC
spot-checked on a real SKU (`LT_Baby_Play_Mat_S`) over 7 days: sales and spend both render with real
values on covered days; the 2 most recent days correctly show spend as `null`/`SOURCE_NOT_COMPLETE`,
never coalesced to zero.

**PR #59 merged.** Re-confirmed head `37a180f01774d064e2d735021df1ff0d5ff08462` (open, mergeable,
Vercel preview success, no new commits) immediately before merging. Merged via ordinary merge commit
`8664f24e671af064b0d51dc815763d8c19db39c4` into `master`.

**Production deployment did not auto-trigger from the merge — a real, documented blocker, not a code
issue.** `/dashboard/sku-performance` 404'd on the live domain after the merge while `/dashboard`
correctly 403'd (auth-protected), showing the app itself was up but running a build predating this
route. This matches a known pattern already recorded in this repo (§19, 2026-07-13 and 2026-07-16
entries): merges to `master` don't reliably trigger a fresh Vercel production build for this project;
only a genuine `vercel deploy --prod` (not a lightweight promote) has fixed this before. This session
had no Vercel CLI/token and had lost Vercel MCP access to the `esolz-app` project mid-session (absent
from `list_projects`), so could not trigger the rebuild directly — reported the exact cause and the two
fix paths (dashboard manual rebuild, or `vercel deploy --prod` from repo root) back to the founder
rather than attempting a workaround. **The founder triggered the deployment and visually confirmed the
live production page** at `https://esolz-app.vercel.app/dashboard/sku-performance`: route loads, SKU
Performance nav visible, 466/466 SKUs displayed, freshness strip showing Sales Healthy (through 27 Jul
2026) / Ads Failed (through 25 Jul 2026) / Catalog Stale (synced 29 Jun 2026), date range 28 Jun–27 Jul
2026, and the full table (Product, SKU, ASIN, Sales, Units, Spend, and remaining columns) rendering.

**SKU Daily Trends V0 is now ready for team use** at `/dashboard/sku-performance`, production data
confirmed live and correct.

**Remaining, separate follow-up issues (not blockers for V0's current use, not addressed this round):**
- Ads refresh has been failing (source health: Failed, last accepted-complete 2026-07-25) — a data-
  freshness/pipeline issue upstream of this feature, not a V0 bug. **Resolved and closed, see §24.**
- Catalog sync is stale (last synced 2026-06-29) — same category, upstream of this feature.
- Migration 065's migration-history record reconciliation (manual SQL Editor apply vs. tracked
  migration history) remains open.
- Full P1-C1 (PR #58) remains untouched, not resumed. Pincode work was not started. No new PR was
  opened for this closeout — docs only, as instructed.

## 24. Ads Data Refresh Failure — diagnosis, fix, recovery, and closeout (2026-07-28 to 2026-07-29)

**Trigger:** SKU Performance's freshness strip showed Ads source health as `Failed`, last accepted-
complete date 2026-07-25 (flagged as a follow-up in §23 update 10). Investigated as a dedicated,
read-only-first diagnostic task in a fresh worktree off `origin/master`.

**Diagnosis.** Queried production `internal_data_refresh_runs` for all 6 Ads sources
(`ads_campaign_daily`, `ads_sd_campaign_daily`, `ads_sb_campaign_daily`, `ads_advertised_product`,
`ads_targeting`, `ads_search_term`). Every source ran cleanly 2026-07-22 through 07-26 (real row
counts, `COMPLETED` Amazon status), then **every single source failed identically on both 2026-07-27
and 2026-07-28** with `Report {id} did not complete within 900000ms` — 11 distinct Amazon report IDs,
each genuinely created (auth/report-creation both fine) but still `PENDING` on Amazon's side when our
900,000ms (15 min) poll ceiling gave up. `ads_sd_campaign_daily` alone kept succeeding, because it
already had its own 1,500,000ms override. Ruled out (all evidence-based, not assumed): scheduler
(firing on its normal ~daily schedule), auth/token (all 9 profiles `active`, real report IDs obtained
every time), download/parse/DB-upsert (never reached — `rows_fetched=0` on every failure), and
locking/overlap. Root cause: **report polling timeout** — Amazon's report-generation latency for this
profile exceeded our ceiling for 2 consecutive days, for all report types uniformly.

**A second, real gap found during the fix, not assumed:** `scripts/poll-pending-reports.ts` (the
existing recovery tool, built to re-poll a previously-timed-out `amazon_report_id` instead of
requesting a new one) only had table mappings for the 3 campaign-daily-family sources and **silently
skipped** the 3 SP deep reports (`ads_advertised_product`/`ads_targeting`/`ads_search_term`) — exactly
the source SKU Performance's chart reads from. A timeout on any of those 3 could never have self-
healed via that path even though Amazon kept generating the report in the background.

**Fix (PR #61, merged as `4fa4914`):** raised the default poll ceiling from 900,000ms to 1,500,000ms
(25 min) for all sources, matching the pre-existing SD override (reuse-before-recreate logic via
`findReusableReport`/`report_request_key` already existed and needed no change). Extended
`poll-pending-reports.ts` to cover all 6 sources, reusing the exact parse/upsert logic
`sync-ads-reports.ts` already had proven for deep reports. Extracted the row-mapping, timeout-
resolution, reuse-decision, and upsert-split logic (previously duplicated inline in both scripts) into
`src/lib/internal/` so both scripts stay identical by construction and the logic is covered by 21 new
focused tests instead of only running against a live Supabase/Amazon connection — not a pipeline
redesign, no sequential-locking/retry/backoff/Ads-write behavior touched. Full verification: 292/292
tests pass, `tsc`/`eslint` clean, `npm run build` succeeds.

**Recovery.** Founder ran the one-off recovery command
(`npx tsx scripts/poll-pending-reports.ts --lookback-hours=72`) on the same Render service/environment
as the daily sync, on the merged fix. Result: **16 recovered, 0 still pending, 0 permanently failed, 0
skipped, 0 rejected rows.** Post-recovery verification (read-only SQL against production): all 6
sources' `latest_accepted_complete_date = 2026-07-28`, 3 successful runs each in the trailing 72h, 0
failures; `get_sku_performance_summary`'s `adsLastRunStatus = 'success'`,
`adsLatestAcceptedCompleteDate = 2026-07-28` (no longer `Failed`); 448 real rows confirmed in
`internal_ads_advertised_product_daily_rows` for `report_date = 2026-07-28`, matching sales' own
currency for the same date.

**Founder decision: no hourly `poll-pending-reports.ts` cron added.** `poll-pending-reports.ts` stays
available as a manual recovery tool only. The normal daily command
(`npx tsx scripts/sync-ads-reports.ts --days=14 --ad-products=SP,SD,SB`) has been restored as-is (only
its internal default timeout changed via the merged code). Founder will monitor the next 5 scheduled
daily Ads runs; an hourly recovery cron is to be reconsidered only if a report again exceeds the new
25-minute ceiling, accepted-complete dates fall behind again, or repeated manual recovery becomes
necessary.

**Incident status: closed.** No code, UI, Render schedule, Catalog, or Pincode changes were made
outside the merged PR #61 fix itself.


## 25. Shadow Agent Readiness and scoped implementation — 2026-11-24

See `docs/SHADOW_AGENT_READINESS_AUDIT_2026-11-24.md` for production evidence and rollout.
The selected Ads profile passes a 14-day duplicate/re-upsert audit and seven clean daily
syncs (Nov 18–24). No Ads ingestion change was justified. Audit pagination/profile/status
checks are corrected. Brand Analytics is actually empty despite historical success
summaries: fixed count-based resume, optimistic stored counts, zero-count status precedence,
and bounded timeout retries; historical disappearance remains unproven and no sync ran.

Extended the existing `ads_agent_*` foundation with accepted report-window gates, scoped
rank/pincode evidence, conservative organic-trend adjustment, invalid-input guards,
idempotent keys, and an authenticated daily shadow cron. Initialized the verified primary
profile in shadow with emergency stop still true. Only proposed actions can be written.
Deployment is pending review; production shadow runs are not yet verified.

Keyword/pincode recurring consumers are absent on master; both pincode targets are overdue.
Recent manual observations do not prove automated health. New decision inputs preserve
unknown/blocked/stale states and ambiguous product mappings. These scheduler consumers,
Brand Analytics recovery, profit/inventory/Buy Box inputs, and the two-week observation
period remain rollout gates. No live Amazon bid or budget writes enabled.
