# Mimi deployment issue log

Mimi's code was checked against a table of 100 common deployment issues (file shared by the team on 2026-11-01).
Each gap found has a row here. When fixed, the PR, date and check are recorded. New issues get a new row.

> Pre-existing Mimi (PayPal competition era). PR numbers refer to the original repository `qlinh142/Mimi-Test`.
> Security work for #BuildHybridAI is in `docs/buildhybridai/security-evidence-food.md`.

## Table 1 · Fixed

| # | Issue (number in the 100-issue table) | Before | Fix | PR, merge date | Check |
|---|---|---|---|---|---|
| 1 | Duplicate sends, unsafe retries (2, 9, 10) | The app sent `Idempotency-Key` but the backend ignored it. The offline queue could run an operation twice | Middleware keeps results by key for 24 hours at `users/{uid}/idempotency/{key}`. Same body → the old result, different body → 422, in progress → retryable 409 | PR #6, 2026-11-02 (`87e0a36`) | Middleware and `idem.Memory` tests; `go test`, `tsc` pass |
| 2 | Data left after sign-out (65) | Cache and queue cleared, but plan drafts, shopping runs, the open plan... stayed in localStorage. Switching accounts on one device showed the previous person's drafts | `wipeDeviceData()` in `frontend/src/lib/localData.ts` clears every `mimi.*` key, keeping only the UI language. Both Sign out buttons use it | PR #7, 2026-11-02 (`9464b0b`) | `tsc`, `npm run build` pass |
| 3 | Endless loading, no timeout (13, 90) | API calls had no time limit; flaky networks spun forever | Abort after 20 seconds, receipt photos 65 seconds. "The network is too slow"; timed-out GETs retry | PR #7 | `tsc`, `npm run build` pass |
| 4 | "Today" and skipped jobs (52, 58) | The summary email always went at 8:00, ignoring Settings. Failures were never resent | Sent at `settings.digest_time`. Temporary errors retry after 15 minutes, up to 3 times; stuck "sending" over 30 minutes is resent; permanent rejections wait until tomorrow | PR #7 | 3 new tests in `notify/digest_test.go` |
| 5 | Wrong currency (44) | PayPal rate fixed at 25,000 VND/USD, orders did not record source or date | Basket, order and payment record `rate_source`, `rate_as_of`. `PAYPAL_MODE=live` requires `PAYPAL_VND_PER_USD` and `PAYPAL_RATE_AS_OF` | PR #7 | `TestCheckoutRecordsRateInfo` |
| 6 | Secrets in Git, no automated regression tests (71, 95) | No CI, tests only by hand | `.github/workflows/ci.yml`: `go vet`, `go test -race`, frontend build, gitleaks over the whole history | PR #7 | CI green on all 3 jobs; gitleaks found no secrets |
| 7 | Offline queue not tied to the account (63, 65) | After an automatic sign-out on 401 and someone else signing in on the same device, old operations were sent as the new person, who also saw the previous cache and drafts | Each operation records the uid, is only sent and shown for that person; switching accounts clears the previous cache and drafts (`claimDevice`) | PR #8, 2026-11-02 (`b9274fd`) | CI green; A → B → A scenario |
| 8 | Purchase history cut off (bug V3) | Every purchase was stored, but Item details only read the latest 20 to split lots and 30 for lowest and average price | Use the full history: Item details read up to 500 purchases; the screen shows lots in stock and the latest 20; multi-item baskets keep 30 | PR #9, 2026-11-02 (`f0a6e9d`) | `TestItemReadsFullHistory`, `TestVisibleLots`; CI green |
| 9 | Rollback (99), A6 | README had no rollback steps | "Rollback" section in `backend/README.md`: Cloud Run, Hosting, rules, gradual traffic, data-change rules that keep old versions working | PR #10, 2026-11-02 (`26093a8`) | CI green |
| 10 | Sign-out lost icons and nicknames (B11, caused by PR #7) | Plan icons and household nicknames lived only on the device | Icons stored with the plan (6 shared keys), nicknames in `settings.relations` per account | PR #11, 2026-11-02 (`f1d8990`) | `TestPlanIconStoredOnServer`, `TestRelations` |
| 11 | Screens 4c, 4d only on sample data (B1) | `/receipts/history`, `/receipts/{id}` missing | Two APIs combining own receipts, shop-for-me parts and recurring bills; shows the shopper's nickname | PR #12, 2026-11-02 (`74a4f00`) | `TestHistory`, `TestDetail`; 4c, 4d tried |
| 12 | Items whose price cannot be read (A7, 49) | An empty price field was an error and could not be saved | Saved as unknown price, never 0 VND, dimmed | PR #13, 2026-11-02 (`ffa3ec5`) | test in `TestSave` |
| 13 | Shopping-run screen without an API (B2) | `complete`, `decline` missing | `complete` writes a receipt from the bought list, resends never duplicate; `decline` returns items to the requester | PR #14, 2026-11-02 (`ab4c514`) | `TestCompleteWritesReceipt`, `TestCompleteRules`, `TestDecline` |

## Table 1b · Round 2 fixed and merged (2026-11-02)

One PR per item, merged in order #15 → #22 on 2026-11-02. CI green on all 3 jobs; after merging, `go test` and the frontend build pass on main.

| # | Issue | Before | Fix | PR | Check |
|---|---|---|---|---|---|
| 14 | Migrations (37, 38), A4 | No data version, no way to migrate old data | `users/{uid}.schema_version`, re-runnable migration steps, run at sign-in, `migrate` job | PR #15 (`ace1f8f`) | `TestMigrationsOrdered`, `TestPendingMigrations` |
| 15 | A receipt deducted from only one plan (B3) | The Review screen split items by plan but saving sent one plan | Each line sends `plans: [{plan_id, qty}]`, the server deducts each plan exactly | PR #16 (`0c26fc4`) | `TestPlanBuys` |
| 16 | The whole receipt in the scanner's book (B4) | Shop-for-me items were added to the scanner's Spending book | Each person only adds their own items; discounts go to the payer; the requester's book shows "bought by family" | PR #17 (`46c8834`) | `TestSplitSpend`, `TestDelegatedRows` |
| 17 | Resending a plan created another run (B5) | Each send created another request | Each plan has a saved and a sent version; resending overwrites, the shopper sees the update time | PR #18 (`3eb17a4`) | `TestAssignKeepsTwoVersions` |
| 18 | Unbought items stayed in the old plan (B6) | Decision 3 not implemented | When a plan closes, open items move to "[old name] · remaining", keeping icon and store, no date, no shopper | PR #19 (`41eb922`) | `TestRemainName`, `TestRemainLine` |
| 19 | No price for receipt-less shopping (B7, 50) | Without a typed price it was stored empty even if bought before | Use the latest price, marked "Estimate"; never-priced items stay unpriced; each line records `price_source`, with room for online prices | PR #20 (`9f8dbc0`) | `TestCompletePriceSources` |
| 20 | Household notifications (B9) | Worker `/tasks/notify` returned 501, nobody was notified | Events written in the same transaction; a Cloud Tasks queue sends emails, retries temporary errors, never duplicates; the Notifications screen shows them and marks them read | PR #21 (`34a30e7`) | `TestDeliver`, `TestTaskBody`, `TestListEvents` |
| 21 | Loading and errors per screen (12, 13, 90), A10 | Some screens looked empty on error, spun forever, or reported the wrong thing | Shared `LoadState`: loading, typed errors, Retry; applied to 8 screens | PR #22 (`636d15a`) | Tried in sample mode |

Left for later: entering a price later for "no price yet" items (price edit in Receipt details); real email needs an email provider.

## Table 1c · Round 3 fixed and merged (2026-11-02)

One PR per item, merged in order #23 → #28 on 2026-11-02. CI green on all 3 jobs; after merging, `go test`, `gen:api` and the frontend build pass on main.

| # | Issue | Before | Fix | PR | Check |
|---|---|---|---|---|---|
| 22 | Two devices editing a plan (4), A1 | The later save silently overwrote the date, time and notes of the earlier one | Plans have a `rev`; on mismatch the server returns 409, the app reloads and tells the user. Per-item edits are still last-write-wins | PR #23 (`bcbfc77`) | `TestSetStateRevConflict` |
| 23 | Unicode NFC (28), A2 | Text pasted from a Mac or read by AI could be decomposed, looking the same but comparing differently | All incoming text normalized to NFC before saving; diacritic-insensitive search handles every form | PR #24 (`c0edceb`) | `TestNFCAndFoldDecomposed`, `TestDecodeJSONNormalizesNFC` |
| 24 | API contract (23, 82), A3 | Hand-written frontend types; `openapi.yaml` was actually broken (missing `Item:` line) and nobody knew | Types generated from OpenAPI committed, CI fails on drift; tsc compares field names of 22 types; a Go test compares routes with OpenAPI. Fixed 9 mismatches found | PR #25 (`09b99a5`) | `TestOpenAPIMatchesRoutes`, `contract.ts` |
| 25 | Per-instance rate limit (79), A5 | 60 writes per minute counted per instance | Shared counter in Firestore in a transaction; if Firestore fails the user is not blocked | PR #26 (`dae4b25`) | `TestAllowWriteSharedAcrossInstances` |
| 26 | N+1 when reading prices (89), A9 | Prices read one item after another | Up to 8 parallel reads, results keep their order | PR #27 (`7ef99ea`) | `TestEachGroupParallel` |
| 27 | Account deletion, B10 | `DELETE /me` returned 501, no place in the app to delete | Sign in again within 5 minutes to confirm; owners dissolve the household, members leave; all data deleted, then the sign-in account | PR #28 (`7e23d39`) | `TestDeleteMeNeedsRecentSignIn`, `TestDeleteOwnerDissolvesHousehold` |

Later: reorganize the frontend by feature and replace `types.ts` with generated types (needs `required` in OpenAPI); try account deletion with real Firebase.

## Table 1d · Round 4 fixed and merged (2026-11-02)

One PR per item, merged in order #29 → #34 on 2026-11-02. CI green on all 4 jobs; after merging, `go test`, `gen:api`, build and E2E tests pass on main.

| # | Issue | Before | Fix | PR | Check |
|---|---|---|---|---|---|
| 28 | Emulator tests never ran | Real Firestore tests skipped because CI had no emulator; one test had gone stale unnoticed | CI job `emulator` runs the Firestore emulator; the stale test updated for resending to the same person (B5) | PR #29 (`b8fd721`) | CI job `emulator` |
| 29 | Cleanup job, rules/indexes | No job; expired invite codes and old notifications stayed forever | `cleanup` removes expired invite codes and notifications older than 90 days (with TTL); index review for every query | PR #30 (`2a23551`) | `TestCleanupEmulator` |
| 30 | fx-sync job | No job, foreign-currency receipts could not be converted | Daily rates from open.er-api.com for 12 currencies, recording source and fetch time | PR #31 (`4a82282`) | `TestSyncFromERAPI`, `TestSaveRatesThenRateEmulator` |
| 31 | Demo data (V5) | Fixed date 16/10; no way to load history into the demo account | `seed-demo` writes 7 receipts counted back from today. Tests caught 2 more bugs: the job lacked the category list so items never reached Items; vegetables, bananas and cookies lacked sizes | PR #32 (`adb1234`) | `TestSeedLinesReachInventory`, `TestDemoSeedEmulator` |
| 32 | One source for spending categories (V2) | 27 categories hand-written in 3 places (backend "TEMP KEYS", vi.ts, en.ts) | One `categories.json`; the frontend uses a copy, a test fails on drift | PR #33 (`d07403f`) | `TestCategoriesFrontendCopy` |
| 33 | E2E test for the demo script | None; the mock build could not save receipts ("Unknown field") unnoticed | Playwright test runs scenes 1 → 3c in CI; fixed the fake backend's field list | PR #34 (`b0076e5`) | `e2e/demo.spec.ts` |

## Table 2 · Still open

| Issue | Description | Level | Notes |
|---|---|---|---|
| Per-item edits on two devices (4) | Quantity and priority of an item are still last-write-wins | Low | Plan date, time and notes are checked (A1) |
| Not reviewed in depth (15, 49, 86, 87) | Optimistic updates, 0 vs null, pagination | Unknown | Loading (12) and no price (50) fixed in round 2; N+1 (89) in round 3 |

## Log history

- 2026-11-01: first review, 6 main gaps found.
- 2026-11-02: merged PR #6 and PR #7, fixed the 6 gaps. Log opened.
- 2026-11-02: merged PR #8 (queue tied to the account) and PR #9 (full purchase history).
- 2026-11-02: round 1 done (A6, B11, B1, A7, B2), PRs #10 to #14 merged together.
- 2026-11-02: round 2 done (A4, B3 to B7, B9, A10), PRs #15 to #22 merged together.
- 2026-11-02: round 3 done (A1, A2, A3, A5, A9, B10), PRs #23 to #28 merged together.
