# Mimi 1.5 frontend map (to edit one part at a time, never rebuild everything)

Date: 2026-10-31 17:10. Updated 2026-11-01 05:30: section 2b lists the files changed for Spec 1.5.

> Pre-existing Mimi 1.5 note (PayPal competition era). For the #BuildHybridAI code see `frontend/src/hybrid/`,
> `frontend/src/food/` and `frontend/src/screens/FoodScan.tsx`.

## 1. Where the code and copies live

| What | Where | Used for |
|---|---|---|
| Source code with full history | GitHub `qlinh142/Mimi-Test` at the time (now this repository), folder `frontend/` | The official place. Each change is a commit, any old version can be restored |
| Zipped frontend | `exports/frontend/mimi-frontend-1-5.zip` (team project files) | Snapshot of main at 01/11 08:09, after merging PRs #3, #4 and #5 |
| One-file prototype | `prototype/mimi-prototype.html` (team project files) | Click-through, share with others |
| Description of the app as it runs | `mimi-1-5-overview.md` | Spec 1.5. Section 11 is the table of every piece of feedback and change by time |
| Screenshots per screen | `assets/mimi15-man-0-4/`, `mimi15-man-5/`, `mimi15-man-6/` (team project files) | Compare before and after a change |

## 2. Which file holds each screen

Paths from `frontend/src/`. When feedback is about one screen, only that screen's files and strings are changed.

| Screen | Main file | Shared parts | Section in `mimi-1-5-overview.md` |
|---|---|---|---|
| 0 · Open app, sign in | `screens/Welcome.tsx`, `lib/auth.tsx` | | 2 |
| 1 · Home | `screens/Home.tsx` | `components/MimiMark.tsx` | 3 |
| 2 · Scan, receipt review | `screens/Scan.tsx` | `components/ReceiptLines.tsx` | 4 |
| 3a · Household items | `screens/Items.tsx` | `components/ItemRow.tsx`, `Group15.tsx`, `CartButton.tsx` | 5 · 3a |
| 3b · Item details | `screens/ItemDetail.tsx` | `components/ItemExtras.tsx`, `lib/displayUnit.ts` | 5 · 3b |
| 3c · Recurring bills | `components/RecurringList.tsx`, `Recurring.tsx` | | 5 · 3c |
| 4 · Spending book (Spent, Upcoming, history summary) | `screens/Spending.tsx` | | 6 |
| 5a · Plan list, Asked to buy | `screens/PlanList.tsx` | | 7 · 5a |
| 5b · Plan details, edit items, delete | `screens/PlanDetail.tsx` | `components/PlanExtras.tsx`, `Sheet15.tsx` | 7 · 5b |
| 5b' · Choose an icon | `screens/PlanDetail.tsx` | `lib/planIcon.ts` | 7 · 5b' |
| 5c · Send to a member | `screens/PlanDetail.tsx` | `lib/relation.ts` | 7 · 5c |
| 5e · Add to which plan? | `components/PlanPicker.tsx` | | 7 · 5e |
| 6 · Settings and sub-pages | `screens/Settings.tsx` | `components/Household.tsx`, `lib/relation.ts` | 8 |
| Notifications (bell) | `screens/Notifications.tsx` | | |
| Shared frame: header, tab bar | `components/AppShell.tsx`, `app/App.tsx` | | 1 |

**Shared by every screen:**
- **Displayed text (Vietnamese / English):** `i18n/m15.ts` (1.5 screens), `i18n/m1.ts`, `vi.ts`, `en.ts`. Change text only here.
- **Colors, font sizes, layout:** `styles/m15.css` (1.5 screens), `tokens.css` (shared colors), `base.css`, `screens.css`.
- **Server data:** `api/hooks.ts`, `api/client.ts`. Types in `api/types.ts`.
- **Sample data for the prototype:** `api/mock.ts`.

## 2b. Screens and files for Spec 1.5 (done on the prototype 01/11)

Detailed rules in `spec-1-5-new-work.md`.

| Spec part | Screen | File | Notes |
|---|---|---|---|
| 1 · Choose shopper, paper-plane button, "Not finished" | 5b, 5c, 5a | `screens/PlanDetail.tsx`, `screens/PlanList.tsx`, **`lib/planDraft.ts`** (new) | The chosen shopper and draft state are kept on the device |
| 2 · Shopping for someone: list, scan, recorded, Decline | `/plan/run/:id` | **`screens/ShoppingRun.tsx`** (new), `screens/PlanList.tsx` (tappable card, red count) | The shopping list is kept on the device; the prototype scan uses a sample receipt |
| 2 · Requester sees progress, Bought label, notes | 5b | `screens/PlanDetail.tsx` (`Progress`) | |
| 3 · Each item shows "→ [plan]" | 2 Review | `screens/Scan.tsx`, `components/ReceiptLines.tsx` (`extra`), **`lib/allocate.ts`** (new) | The server still accepts one `plan_id`; per-line split is backend work (data model row 7) |
| 4 · Order history, Receipt details | `/spending/history`, `/spending/receipt/:id` | **`screens/PurchaseHistory.tsx`** (new, 4c and 4d), `screens/Spending.tsx` (`HistorySummary`) | APIs `/receipts/history`, `/receipts/{id}` only in sample data at the time |
| 5, 6, 7 · "· remaining", cancel, "No shopper yet" | Recorded, 5a, 5b | `screens/ShoppingRun.tsx`, `screens/PlanList.tsx`, `screens/PlanDetail.tsx` | |
| 8 · Outbox, fix N3, "Waiting to sync (N)", red dot | All screens, 6 | `lib/offlineQueue.ts` (`useQueue`, `label`), `api/client.ts` (`apiSendQueued`), `screens/Settings.tsx` (`SyncBox`), `components/AppShell.tsx` | 3-hour reminder and push notifications not done (need backend, step 10b) |
| 8 · Offline warning when tapping scan | 2, shopping run | `screens/Scan.tsx`, `screens/ShoppingRun.tsx` | |
| New strings | All screens | `i18n/m15.ts` (`run`, `history`, `scanPlan`, `sync`) | |
| Sample data | | `api/mock.ts` | 5-item sample request, a half-done run for Minh, 11 sample receipts over 4 months |

## 2c. Part E (feedback 01/11, PR #5, merged 08:09)

| Task | File |
|---|---|
| Recurring bill details screen (`/items/recurring/:id`, `/items/recurring/new`) | `screens/RecurringDetail.tsx` (new), `components/RecurringList.tsx`, `app/App.tsx` |
| The Recurring bills row in the Spending book links to Items | `screens/Spending.tsx`, `styles/m15.css` (`.bars15__link`) |
| Order history includes paid recurring bills | `screens/PurchaseHistory.tsx`, `api/mock.ts` (`/receipts/history`), `api/types.ts` (`kind: "recurring"`) |
| Group field with suggestions (5 standard groups) | `components/GroupInput.tsx` (new), used in `screens/ItemDetail.tsx` and `components/ReceiptLines.tsx` |
| Strings | `i18n/m15.ts` (`recd`, `groupInput`, `history.recurringTag`) |

## 3. Milestones (commit history in the original repository)

Each line is one change. Any milestone can be restored without losing the others.

**Merged into main (PR #2, 31/10):**
- `a053c57` Screens 0–4 from the mockups.
- `bb22317` Items: collapse groups, edit name and group in item details.
- `a89213e` Recurring: drop the word "Monthly".
- `0e88daa` Spending book: recurring first.
- `704ecf9` Screen 5 Plans.
- `d19d067` Plans: back button on the title row.
- `cefa24d` Plans: Vietnamese text.
- `c3167e9` Screen 6 Settings.

**Merged into main (PR #3, 01/11 06:17):**
- `69fd1a7` One-file prototype.
- `40b55f4` Delete plan button.
- `9962c9f` Renamed to Shopping basket.
- `34e7c97` Plan picker sheet.
- `e445a2e` Shopping basket can be deleted.
- `68cf2ea` Check items opens the Items tab.
- `3b675e1` Small + Add button.
- `a04476c` Tick and trash icons.
- `668b0b0` History with every receipt.

**Merged into main (PR #4, 01/11 06:17) · Prototype for Spec 1.5:**
- `84426eb` Choose shopper, paper-plane button, Not finished.
- `2f3f327` Shopping-run screen, requester sees progress.
- `2c0cfd0` Receipts show → plan, scanning while offline.
- `36f4531` Order history 4c, Receipt details 4d.
- `00d9184` Outbox, Waiting to sync, fix N3, questions 3–5.

## 4. Process for a change request

1. Say which screen and where (a screenshot helps).
2. For a big change go through **Gate 1**: describe it in words first. Small changes are done right away.
3. Change only that screen's files (table in section 2), committed as **one separate step**.
4. Take before/after screenshots and update the prototype.
5. Add a line to `mimi-1-5-overview.md` (section 11) and update that screen's description in the same file.
6. Group into a PR; merge into main when approved.

If a step is not liked, revert only that step (`git revert`); the others stay.
