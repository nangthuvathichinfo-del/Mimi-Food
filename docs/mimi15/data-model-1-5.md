# Mimi 1.5 · Data model (step 8)

Date: 2026-10-31 17:10. Compares the approved prototype (`mimi-1-5-overview.md`) with the backend data stored in
Firestore (`backend/internal/gcp/fsstore`).

> Pre-existing Mimi 1.5 design note (PayPal competition era), not part of the #BuildHybridAI entry.

**Conclusion:** the backend already has almost all the data for every screen. **13 changes** are needed: 3 from the
prototype (rows 1–3) and 10 from the decisions in `step-6-proposal.md` on 01/11 (rows 4–13). Updated 01/11 05:15.
Detailed rules in `spec-1-5-new-work.md`.

## A. Data stored today

Data is split **per person** (`users/{uid}/…`) and **per household** (`households/{hid}/…`).

| Data group | Stored at | Contains | Used by screen |
|---|---|---|---|
| users | `users/{uid}` | the name Mimi uses, language, time zone, reminder time | 6 Settings |
| households | `households/{hid}` | household name, owner, members (name, role owner / member), 48-hour invite code | 6b Members |
| receipts | `users/{uid}/receipts` | saved receipts: store, date, total, lines, matched plan | 2 Scan, 4 History, Stores |
| drafts, page_cache | `users/{uid}/…` | receipts being scanned, photo reading results | 2 Scan |
| purchases | `users/{uid}/purchases` | **each purchase** of each item: date, quantity, price, store | 3b Purchase history, prices, predictions |
| items | `users/{uid}/items` | household items: name, group, stock, predicted run-out date | 3 Items, 1 Home |
| months | `users/{uid}/months` | spending per month and per group | 4 Spending book |
| recurring, recurring_occurrences | `users/{uid}/…` | recurring bills and each period (pending / paid / paid by receipt / skipped) | 3c, 4b Upcoming |
| plans | `users/{uid}/plans` | plans: name, date and time, store, date reconciled with a receipt | 5 Plans |
| plans/{id}/items, plan_items | `users/{uid}/…` | items in each plan (the Shopping basket uses `plan_items`) | 5b |
| shopping_assignments | `households/{hid}/…` | shop-for-me requests: sender, shopper, plan, **status per item** | 5c, Asked to buy |
| asks, digests | | purchase requests, summary emails | Notifications |
| orders, payments, fx_rates | | online purchases, PayPal | **On hold** |

## B. Changes needed

| # | Change | Why | Screen | Priority |
|---|---|---|---|---|
| 1 | **Store lots (each batch still at home) as their own group** `users/{uid}/lots`. Saving a receipt adds lots; using or reducing quantity deducts first-in, first-out. | Lots are recomputed on every open, from only the latest 20 purchases, so old lots get lost (bug V3, P1 task 2) | 3 Items, 3b | P1 |
| 2 | **Plans get an `icon` field** (bag, family, kid, gift, home, food) | Only stored on the device today (question 6) | 5a, 5b' | P2 |
| 3 | **Household nicknames are per account** (decided 01/11 04:20): not shared on the member record. Stored in the account of whoever sets them (decided 04:22), for example `users/{uid}/contacts/{other_uid}.relation`. The system works with account ids (uid) | Each person names others their own way | 6c, 5c | P2 |
| 4 | **Sent plans have version numbers**: each Save (paper plane) stores a snapshot with the send time | A sent plan is fixed and updated in sequence; a version Minh had not received before Done shopping becomes a new plan (task 4) | 5b, 5c, Asked to buy | P1 |
| 5 | ✅ **Store `Idempotency-Key` on the server for every write**: `users/{uid}/idempotency/{key}`, 24-hour TTL (done, PR #6, 02/11) | Prevent duplicate sends when the network drops (task 4 item 6) | All screens | P1 |
| 6 | **Receipts split per item across people**: plan items go to the requester's Items and Spending book, "Mine" items to the shopper's; shared discounts split proportionally | The whole receipt is added to the scanner's book today (task 3) | 2, 4, Asked to buy | P1 |
| 7 | **A receipt matched to several plans**: each receipt line records its own `plan_id`, deducted from the plan with the earliest date | One receipt only links one plan today (task 1) | 2, 4d, 5 | P1 |
| 8 | **Estimated spending** for manual purchases: last price, or 0 VND with a reminder to enter the price | Task 3, manual entry | 4, Asked to buy | P1 |
| 9 | **Plan items also store** hand-edited names (non-normalized items), unit price, tick, shopper notes; **plans store the chosen shopper** (required before sending). The "Not finished" state stays on the device only | Task 3; choosing a shopper does not send right away (decided 04:36, 05:02) | 5b, Asked to buy | P1 |
| 10 | **"Declined" and "Cancelled" states** for shop-for-me requests (`shopping_assignments`) | The helper declines (question 5); the requester cancels before Minh finishes (question 4) | Asked to buy, 5a | P1 |
| 11 | **Automatically create a new plan for unbought items** when a plan is done, in the requester's list | Question 3 | 5a | P1 |
| 12 | **Purchase history: "X bought for you · [plan]" entries** in the requester's history, without exposing the shopper's original receipt | Tasks 2, 3 (privacy) | 4c, 4d | P1 |
| 13 | **Notifications** for recipients: plan sent / updated, shop-for-me results, declines | Tasks 3, 4, question 5 | Bell | P1 |

Also:
- API: add `icon` to `PATCH /plans/{id}`, storage for private nicknames, and the new fields of rows 4–13.
- Update `backend/api/openapi.yaml` (step 9).
- Firestore rules and indexes for `lots` (step 11).

## C. What already exists and can be reused

- **Per-item status for shop-for-me:** `shopping_assignments` already stores it (assigned / bought / returned). Needs a Declined state (row 10).
- **Receipts linked to plans:** the receipt API already accepts `plan_id`, but only one plan for the whole receipt. Needs to move to each line (row 7).

## D. A point affecting question 5 (who may do what)

- Plans are stored **per person** (`users/{uid}/plans`). Only the creator can see, edit and delete them.
- Household members only see a plan once it is sent (Save with the paper-plane button). They see the latest sent
  version. They can edit quantities, prices and ticks in their own shopping list but not the original plan. The helper
  may decline (question 5, decided 01/11 04:18).
- So question 5 ("whoever owns a plan edits, deletes and sends it") **matches the current storage**.
- If the whole family should edit one plan together, plans would have to move to household storage. That is a much
  bigger change, proposed for 2.0.

## E. Not changed in this version

- `consumption_key` for variants of the same item (bug V4): P2, later.
- Data groups of the on-hold part (orders, payments, Mandate): unchanged.
