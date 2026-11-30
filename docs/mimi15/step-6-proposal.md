# Step 6 · Functional spec · Proposal for Mom to approve (version 2)

> Pre-existing Mimi 1.5 (PayPal competition era). The #BuildHybridAI demo is described in the repository README.

Date: 31/10/2026 16:55. **Version 2 was rebuilt from scratch from the prototype Mom approved at 16:34** (`mimi-1-5-overview.md`), screen by screen from 0 to 6. Version 1 (16:45) only re-assigned priorities on this morning's old 46-row list, which was written from spec 2.0 before the prototype existed, so it was dropped.

**Compared with the old list:**
- The old list had many rows that are no longer on any screen (Meal Plan, Delta, PayPal, Mandate, orders…). These rows are now grouped under **On hold** at the end.
- The old list was also missing many things that are new in the prototype: the plan picker sheet, Shopping cart, deleting plans, plan icons, Upcoming spending, Shopping locations, 48-hour invite codes, household roles…

**How to read:**
- **Server** column:
  - ✅ = works with the real server.
  - 💾 = stored only on the current device.
  - 🐞 = has a bug.
  - ❌ = not built yet.
- **Priority** column:
  - **P1** = needed for a working version.
  - **P2** = should have.
  - **P3** = later.
- Every row below already exists in the prototype, except rows marked ❌.

---

## Part A · Features by screen (55 rows, 49 done)

### Screen 0 · Entering the app

| # | Feature | Server | Priority |
|---|---|---|---|
| 0.1 | Sign in with an email link | ✅ | P1 |
| 0.2 | Signing out clears data on the device (N2) | ✅ | P1 |
| 0.3 | **Offline Outbox & auto sync** (see task 4, includes bug N3) | 🐞 | **P1 · to do** |

### Screen 1 · Home

| # | Feature | Server | Priority |
|---|---|---|---|
| 1.1 | Greeting "Hi [name]!" | ✅ | P1 |
| 1.2 | 4 tiles: spent this month, items running low, items to buy, Settings | ✅ | P1 |
| 1.3 | Round Scan receipt button | ✅ | P1 |
| 1.4 | Notification bell | ✅ | P2 |

### Screen 2 · Scan

| # | Feature | Server | Priority |
|---|---|---|---|
| 2.1 | Take several photos, report errors per photo | ✅ | P1 |
| 2.2 | Read receipts with Gemini (real in the demo, simulated in sample mode) | ✅ | P1 |
| 2.3 | Confirmation screen: edit lines, choose category | ✅ | P1 |
| 2.4 | Reminder not to capture personal information | ✅ | P1 |
| 2.5 | Duplicate receipt warning | ✅ | P2 |
| 2.6 | **Receipt is deducted from the plan scheduled earliest** (see task 1). Currently the app picks the most recently opened plan | ❌ | **P1 · to do** (question 1) |

### Screen 3 · Household items

| # | Feature | Server | Priority |
|---|---|---|---|
| 3.1 | Consumables split into 3 groups, each collapsible | ✅ (collapsed groups remembered: 💾) | P1 |
| 3.2 | Search | ✅ | P1 |
| 3.3 | Item card: quantity, "About N days left", cart button | ✅ | P1 |
| 3.4 | Detail: edit name, category | ✅ | P1 |
| 3.5 | Detail: quantity −/+, Update product | ✅ | P1 |
| 3.6 | Choose display unit | 💾 | P3 |
| 3.7 | Item purchase history: latest, lowest, average price, every purchase | ✅ V3 fixed 02/11 (PR #9): reads the full history, up to 500 purchases | P1 |
| 3.8 | Recurring expenses split into 3 groups | ✅ | P1 |
| 3.9 | Edit recurring expense on the card: save, cancel, Paid this period, Delete | ✅ | P1 |
| 3.10 | + Add expense | ✅ | P1 |
| 3.11 | Variants of the same item deduct each other's stock (V4) | 🐞 | P2 |

### Screen 4 · Spending book

| # | Feature | Server | Priority |
|---|---|---|---|
| 4.1 | Choose month, total, compared with last month | ✅ | P1 |
| 4.2 | By category: recurring first, 5 categories and See all | ✅ | P1 |
| 4.3 | Biggest savings | ✅ | P2 |
| 4.4 | Shopping locations | ✅ | P1 |
| 4.5 | Purchase history: every receipt (store, date, amount) | ✅ (since 16:32) | P1 |
| 4.6 | **Screen 4c Purchase history, 4d Receipt detail** (see task 2) | ❌ | **P1 · to do** |
| 4.7 | Upcoming spending: recurring and consumables, tap for detail | ✅ | P1 |

### Screen 5 · Shopping plans

| # | Feature | Server | Priority |
|---|---|---|---|
| 5.1 | Card list: name, item count, budget, store, date and time, status, shopper | ✅ | P1 |
| 5.2 | + New plan | ✅ | P1 |
| 5.3 | Edit name, date and time, store | ✅ | P1 |
| 5.4 | Choose plan icon: move storage to the server (question 6) | 💾 | P2 |
| 5.5 | Item list: change quantity with −/+ and a check mark, delete with the bin | ✅ | P1 |
| 5.6 | Buying suggestions (Buy now, Running low) with + Add | ✅ | P1 |
| 5.7 | Add product by name, Check household items | ✅ | P1 |
| 5.8 | Estimated spend, cheapest store, price comparison | ✅ | P1 |
| 5.9 | Send to a member: choose the shopper in the plan, **sent when Save plan is tapped** (paper plane button), see task 4 item 3 | ✅ | P1 |
| 5.10 | Delete plan (tap twice) | ✅ | P1 |
| 5.11 | "Add to which plan?" sheet and Create new plan, with Undo | ✅ | P1 |
| 5.12 | Shopping cart: hidden when empty, Delete empties it | ✅ | P1 |
| 5.13 | Status Planning → Shopping → **Done** (switches automatically when Done shopping is tapped or when a receipt covers every item, per tasks 1 and 3) | ✅ | P1 |
| 5.14 | Asked to buy: cards for plans sent by family members | ✅ | P1 |
| 5.15 | **Shopping screen for the person asked to buy** (approved, see task 3 in Part D) | ❌ | **P1 · to do** |

### Screen 6 · Settings

| # | Feature | Server | Priority |
|---|---|---|---|
| 6.1 | Profile: edit the name Mimi uses | ✅ | P1 |
| 6.2 | Notifications & buying reminders: email, time, days in advance | ✅ | P2 |
| 6.3 | Language (also changes receipts), time zone | ✅ | P1 |
| 6.4 | Members: 48-hour invite code, copy code | ✅ | P1 |
| 6.5 | Join another household by code, leave a household | ✅ | P1 |
| 6.6 | Household owner removes members | ✅ | P1 |
| 6.7 | Nicknames and household roles (Brother, Sister, Dad, Mom…): per account, stored in the account of the person who set them (question 6) | 💾 | P2 |
| 6.8 | Privacy & security | Text page | P3 |
| 6.9 | Sign out | ✅ | P1 |

### On hold (code kept, shown as "Coming soon" or hidden)

These are rows from the old list, all P3:
- What to eat today, Meal Plan, portions, amount to buy (Delta), expiry dates.
- Plan with Mimi, BUY / WAIT, price scanning.
- Mimi buys online, online purchase mandate, PayPal, orders, checking delivered goods, refunds.
- Predictions with reasons and confidence, guests visiting.

---

## Part B · Logic gaps found in the prototype itself

12 old gaps were found while reviewing spec 2.0. 9 of them belong to the On hold part (double counting with Meal Plan, pack-size rounding, WAIT, online prices, Mandate, refunds…) so they are postponed. While clicking through the prototype, Mimi found these points that need a decision:

| # | Question | Mimi's proposal |
|---|---|---|
| 1 | **Which plan is a scanned receipt matched against?** (old gap 9) | ✅ Approved: deducted step by step from the plan scheduled earliest. See task 1. |
| 2 | **An item is in 2 plans:** where is it marked as bought when a receipt is scanned? | ✅ Approved, following the task 1 rule. |
| 3 | **What happens when a plan is "Done"?** Where do the unbought items go? | ✅ Approved: unbought items move automatically to a new shopping plan (both receipt scan and manual). See question 3 in Part D. |
| 4 | **Deleting a plan that was sent to a family member to buy** | ✅ Approved: follows the sequential sending rule. Before "Done shopping" it is cancelled and Minh is notified; after that only the plan is deleted. See question 4 in Part D. |
| 5 | **Who can do what in the household?** (old gap 11) | ✅ Approved: the owner adds and removes members; each plan is edited, deleted and sent by its creator; the person asked to buy can decline. See question 5 in Part D. |
| 6 | **Plan icons and household roles are stored only on the device** | ✅ Approved: icons move to the server; nicknames for family members are a per-account preference, the system uses account IDs. See question 6 in Part D. |
| 7 | **Are recurring expenses counted twice?** (old gap 12) | ✅ Approved: keep as is, a period matched to a receipt is not counted again. |

---

## Part C · Summary

**49/55 rows already work** (in the prototype and on the real server). The P1 work left is **4 tasks**:
1. Receipt is deducted from the plan scheduled earliest (2.6). ✅ Approved.
2. Full purchase history: the server keeps every purchase (3.7, bug V3) and screens 4c, 4d (4.6). ✅ Approved.
3. Shopping screen for the person asked to buy (5.15). ✅ Approved.
4. Offline Outbox & auto sync (0.3, includes bug N3). ✅ Approved.


**Next steps** (all 4 tasks and 7 questions are approved):
- Mimi writes Spec 1.5 covering these 4 tasks and the rules from questions 1–7.
- Then each task goes through the gate process: Gate 1 in words → code → screenshots → PR.

---

## Part D · Each issue explained (with examples)

### The 4 remaining P1 tasks

**Task 1 · Which plan a receipt is deducted from** ✅ Approved (01/11 01:50)

**Problem:** the app currently matches a receipt against the most recently opened plan behind the scenes.
- Example: Mom opened "Baby things" yesterday, today she does the weekend shopping and scans the receipt.
- Wrong result: "Baby things" is marked as bought, while "Weekend shopping" still shows as not bought.

**Rule:** receipt items are **deducted step by step from the plan with the earliest planned shopping date first**. Anything left over is deducted from the next plan.
- Plans with no date: ordered after the dated plans, the one created first is deducted first.
- Plans already "Done": no longer deducted from.
- Items not in any plan: still recorded in the Spending book and Household items as usual.
- Item in 2 plans: follows the rule above. The earlier plan is deducted first.
- The person asked to buy scans a receipt: deducted from the plan sent to them (see task 3).

**Example:**
- "Weekend shopping" (02/11) needs 2 cartons of milk and 10 eggs.
- "Baby things" (05/11) needs 3 cartons of milk.
- Mom scans a receipt with 4 cartons of milk and 10 eggs.
- Result:
  - "Weekend shopping" is complete and switches to "Done".
  - "Baby things" gets 2 cartons, still 1 carton short.

**Receipt confirmation screen:**
- Each item shows "→ [plan name]" so Mom sees where it will be deducted.
- Tapping it lets her change the plan, or choose "Not in any plan".
- Name, quantity and price stay editable as today.

**Task 2 · Full purchase history** ✅ Approved (01/11 02:11)

Two parts done together.

**Server part:** keep every purchase.
- The app currently recalculates from only the last 20 purchases, so older ones are lost.
- Consequence: "Lowest price", "Average price" and stock can be wrong.
- Fix: store each batch of goods (lot) as its own record, see `data-model-1-5.md`.

**Screen part:** the Spending book gets its own Purchase history screen. Layout image: `assets/mau-thiet-ke/4c-4d-lich-su-chi-tiet-hoa-don.png`, styled like the existing app.

- **Screen 4a Spending book:** keep the Purchase history summary as today. Tapping the title opens 4c, tapping a receipt opens 4d.
- **Screen 4c · Purchase history** (all months):
  1. ‹ button and screen title.
  2. Search box "Search stores, items…": searches both store names and item names. Filter button by store and category.
  3. Month picker, default "All months".
  4. One block per month:
     - Heading "October 2026 (8 receipts)".
     - The 3 newest receipts: icon, store name, date · time, total, › mark.
     - A line "See N more receipts… ›".
- **Screen 4d · Receipt detail** (view only, no editing, no original receipt photo):
  1. ‹ button and screen title.
  2. Store card: name, date · time.
  3. Card "Deducted from plan: [name] ›".
     - Deducted from 2 plans: both names shown.
     - Not in any plan: card hidden.
  4. "Items bought (N)". Each item has the category icon, name with pack size, "quantity × unit price", line total. A discount adds a green line.
  5. Totals block: Subtotal, Discount, **Total**.
  6. Receipts bought on someone's behalf: the shopper sees every item tagged "Bought for Mom / Mine"; the requester sees only their own items (see task 3).
  7. Footer note: "Personal information (customer name, phone number, address, card number, member ID…) is not stored."
- **Personal information on receipts:**
  - Covers customer name, phone number, address, card number, member ID, card transaction ID.
  - This is filtered out as soon as the receipt is read; the server does not keep it.
  - The receipt photo is not kept after reading.

**Task 3 · Shopping screen for the person asked to buy** ✅ Approved (01/11 03:48)

Demo image: `assets/mau-thiet-ke/viec-3-di-mua-ho-chot.png`. Styled like the existing app.

**Problem:** Mom sends a plan to Minh to buy, but today Minh only sees a card that can't be tapped. Minh can't mark items as bought, and Mom doesn't know how far Minh has got.

**5-screen flow**

1. **Minh receives the task:**
   - The "Asked to buy" tab has a red badge for new tasks.
   - A line "Mom asked Minh to buy".
   - The plan card shows name, item count, store, time, "From: Mom" and a › mark. Tapping it opens screen 2.
2. **Shopping list** (plan name at the top):
   - Summary card: item count, store, time.
   - **Every item is shown, nothing collapsed.**
     - Each row has a checkbox, name, quantity −/+, **line total** (small line below reads "2 × 14,000đ") and an ✎ edit button.
     - Checked items stay visible.
     - There is no "Couldn't buy": an unchecked item is simply not bought.
   - **After scanning a receipt,** the list splits into 2 blocks, each with its own total:
     - **"Bought for Mom (N items)":** items from the plan. The word "Mom" comes from the requester's household role, e.g. "Bought for sister Lan".
     - **"Mine (N items)":** other items on the receipt, also checkable and editable.
   - **Manual mode:** no split. Minh adds anything bought for themselves in their own Household items tab.
   - A **note** box (e.g. "1 item missing, replaced with another brand").
   - Two buttons: **Scan receipt** and **✓ Done shopping**.
   - Hint line: "Scan the receipt to tick matching items automatically, or tick by hand and tap Done shopping".
3. **Scan receipt:** the camera takes the receipt photo.
   - After the shot it returns to screen 2, ticks matching items and shows the "Mine" block.
   - No separate confirmation screen. Minh checks and edits right on the list.
4. **Recorded:**
   - Label "Has receipt (scanned)" or "Manual".
   - Line "Attached to plan [name]".
   - Total. With a receipt, 2 more lines "Bought for Mom: 120,000đ" and "Mine: 15,000đ".
   - "Result sent to Mom" and a **Back to plan** button.
5. **Mom sees the result on plan detail screen 5b**, no extra tab:
   - Progress bar "Bought 5/8 items".
   - "Bought" label on each item.
   - Card "Minh's note ›".
   - Bell notification when Minh taps "Done shopping".
   - **No card for Minh's receipt**, because the receipt is the shopper's own business.

**When things are saved**
- **Nothing is written** to Household items or the Spending book **until "Done shopping" is tapped**.
  - Ticks, edits and receipt scans are only saved as a draft.
  - They survive closing and reopening the app.
- **Tapping "Done shopping"** writes everything once, following the rules below, and sends the result to Mom.

**Editing items by hand**
- **Where:** in every plan (My plans and Asked to buy), before Done shopping is tapped, including after a receipt scan.
- **How:** tapping ✎ opens an edit box with name, quantity −/+ and **unit price**. ✓ saves, 🗑 removes the item.
- **Price:**
  - **Entered as unit price** (like a receipt printing unit price × quantity). Changing the quantity recalculates the line total.
  - Price history compares unit prices.
  - Goods sold by weight take a price per kg.
- **Display:** large line total, small line below reading "quantity × unit price".
- **Name:**
  - **Normalized** items (already in Household items or a standard category): name not editable, the existing name is used.
  - Items **added by hand:** name editable.
- **Quantity and price:** editable for every item.

**Writing to Household items and the Spending book** (when "Done shopping" is tapped)
- **With a receipt scan:**
  - Checked items in the "Bought for Mom" block: go to the Household items and Spending book of the **requester** (Mom), not Minh's.
  - Checked items in the "Mine" block: go to the Household items and Spending book of the **shopper** (Minh).
  - Unchecked items: not recorded anywhere, e.g. a line the AI misread or a plastic bag.
  - A discount on the whole receipt: split in proportion to each side's amount.
- **Manual (no receipt):** checked items go to Mom's Household items and Spending book.
  - Quantity from the list.
  - Amount from the entered price. If none was entered, the latest purchase price is used, labelled "Estimate".
  - Items that never had a price are recorded as 0đ and Mom is reminded to enter it later.
- **Example:** a 135,000đ receipt with milk and eggs for Mom (120,000đ), plus 1 can of soda Minh bought for themselves (15,000đ).
  - Mom: +120,000đ, labelled "Bought by Minh".
  - Minh: +15,000đ.

**Receipts bought on someone's behalf: who sees what**
- **Minh (shopper):**
  - Screen 4d shows every item on the receipt, each tagged "Bought for Mom" or "Mine".
  - Under Total, 2 lines show each side's share.
- **Mom (requester):**
  - Doesn't see Minh's receipt, nor the items Minh bought for themselves.
  - Mom's purchase history has an entry "Bought by Minh · [plan name]". Tapping it shows the date, the store from the plan, Mom's items and the total.
- Each person's Spending book only adds their own share.

**Server work needed**
- Per-item status already exists.
- To add:
  - Split a receipt by item between 2 people. Today the whole receipt goes into the scanner's book.
  - Record estimated spending in manual mode.
  - Save the in-progress list (ticks, edits, lines read from the receipt) before Done shopping: saved on the device right away, synced to the server when online (task 4). Receipt photos are not stored.
  - Save the shopper's note.
  - Save hand-edited names and unit prices of plan items.
  - Notify the requester.

**Task 4 · Offline Outbox & auto sync** ✅ Approved (01/11 04:11, additions until 04:36)

**Goal:** users work normally in the supermarket even with weak signal, no signal or an expired session.
- Mimi always saves work on the device first.
- When the connection returns, the app sends or syncs whatever is waiting, like an SMS waiting to send.
- Data only leaves the queue once the server confirms it was received.
- Users never have to redo anything.

**1. Saving on the device and syncing are two separate things**
- **Saving on the device:** when the user changes a quantity or price, ticks an item, writes a note, taps Done shopping or sends a plan, the data is saved **immediately in the app, in device storage**, online or not.
- **Sync / send:** the app does this afterwards on its own. Being online is only needed to sync content, not to save.
- **Never delete data on the device** before the server confirms receipt.
- **Save the final state, not every small action.** For example, a shopping trip on someone's behalf saves one `ShoppingResult` with `plan_id`, items, quantities, prices, note, `completed_at`, `sync_status`. Not a chain of "milk −1, eggs +2…".

**2. Two kinds of queue (Outbox)**

| Kind | Covers | Flow |
|---|---|---|
| **Data Outbox** | Quantity edits, price edits, ticking items, notes, plan updates, stock changes, Done shopping | Saved on device → online → synced to server → "Synced" |
| **Message Outbox** | Mom sends / updates a plan for Minh; Minh sends the shopping result to Mom | Saved on device → "Waiting to send" → online → sent automatically → "Sent to Minh" / "Result sent to Mom" (the recipient is notified) |

**3. Sending and updating plans: sequential, no simultaneous editing**
- **Choosing the shopper and the Save button** ✅ (approved 01/11 04:36, current image `assets/mau-thiet-ke/5c-chon-thanh-vien-hien-tai.png`):
  - In a plan, the "Choose family member" sheet **only chooses the shopper**, it doesn't send right away. The button at the bottom of the sheet is **"Choose"** instead of "Send plan". After choosing, the plan shows "Shopper: Minh".
  - A plan is **only sent when Save plan is tapped**. The Save button has a **paper plane icon** (like a message send button).
  - Once a shopper is chosen, tapping the paper plane saves and sends (the first time it sends, later it is "Send / Update").
  - **A shopper must be chosen** before the paper plane can be tapped. Until then the button is greyed out. To shop yourself, choose "Me" (approved 01/11 05:02).
  - **Leaving a plan without tapping Save:** edits are kept on the device and the plan is **"Incomplete"** (like a draft email), not sent to anyone. Reopen the plan to keep editing and tap the paper plane to send (approved 01/11 05:02).
  - If a plan was already sent and Mom edits it again then leaves without Save: Minh keeps the previously sent version. The new edits stay only on Mom's device, as "Incomplete". ✅ (approved 01/11 05:03)
- **A sent plan is fixed.** When Mom taps Save (paper plane), Minh receives exactly the version at send time. Two people never edit at the same time in real time.
- **Minh hasn't tapped "Done shopping" yet:**
  1. Mom edits the plan and taps **"Send / Update"**.
  2. Minh sees the new version, with a timed notice, e.g. "Mom updated the plan at 10:32".
  3. Minh shops from the new version.
  
  If Minh already ticked some items: items still in the new version keep their ticks and edits, items Mom removed drop off the list.
- **Minh has tapped "Done shopping"** (with or without a receipt photo): that request **is complete** and can't be updated anymore. If Mom wants more, she has to **create a new request**.
- **One of the two is offline** ✅ (approved 01/11 04:27): an update from Mom that Minh **hasn't received** before tapping "Done shopping" **is treated as a new shopping plan**.
  - Minh still completes from the version Minh has, and that result is sent to Mom as usual.
  - Mom's update is split off as a new plan in Mom's list. Mom sees "Minh finished shopping from the previous version. The update from 10:32 was saved as a new plan", and can send it again if she wants.
  - Applies both when Mom is offline (the update reaches the server after Minh finished) and when Minh is offline (Minh couldn't download the new version).

**4. Scanning receipts while offline** ✅ (approved 01/11 04:33)
- Receipt scanning needs the AI to read, so it **needs a connection**. Offline there is **no capture-and-wait**, and no temporary photo is stored.
- Tapping Scan receipt while offline shows right away: **"You're offline, so Mimi can't read the receipt yet. Please enter it by hand."** With an **"Enter manually"** button that returns to the list to tick items and edit quantities and prices.
- After manual entry, tapping "Done shopping" saves on the device and waits to send when online, as in items 1 and 2.
- **Online:** receipt scanning works as usual. The AI never writes straight into the data. The user checks item names, quantities, unit prices, line totals and the related plan before confirming. Receipt photos are not kept after reading.

**5. Expired session**
- When the server reports an auth error, the app refreshes the session and sends again.
- **Refresh succeeds:** keep sending.
- **Refresh fails:**
  - Don't delete data, keep it waiting.
  - Show: "2 changes not synced. Sign in again to keep sending."

**6. Preventing duplicate sends**
- Every synced record has its own ID: `sync_id`, `shopping_result_id`.
- Case to block: the server received it, but the connection dropped before the app got the response, so the app sends again.
- The server recognises an already-processed ID and ignores it. No double spending, no double stock deduction, no duplicate receipts, no duplicate shopping results.

**7. Scope:** only important actions.
- Quantity edits, price edits, ticking items, notes.
- Plan updates, Done shopping.
- Sending / updating plans, sending shopping results, declining requests.
- Receipt scanning is **not** part of offline scope: offline means manual entry.

The whole app is not made fully offline.

**8. On-screen status:** a small line, no constant popups.
- "✓ Saved on device", "🕓 Waiting to sync", "🕓 Waiting to send".
- "You're offline, please enter it by hand" (when tapping receipt scan offline).
- "✓ Synced", "✓ Sent to Minh", "✓ Result sent to Mom".
- "⚠ Not synced".

**9. Code work needed**
- **Already there:**
  - An offline write queue (`frontend/src/lib/offlineQueue.ts`) for stock edits and cart ticks. The queue sends automatically when online or when the app is reopened.
  - Every action already carries an `Idempotency-Key`.
- **Fix bug N3:** today an expired session makes the queue treat the action as "permanently rejected" and delete it. Change it to refresh the session and resend, without deleting.
- **Server:**
  - Remember the `Idempotency-Key` to prevent duplicates. Today only the online order part has this.
  - Store **the sent version of the plan** for the person asked to buy, instead of letting them read the latest version directly as today.
- **New:**
  - Message Outbox.
  - The "offline, enter manually" message on the Scan receipt button.
  - The status lines.

**10. Further decisions**
- **No phasing:** since offline means manual entry and there is no capture-and-wait receipt part, task 4 is done in one go.
- **Mom planning while offline** ✅ (approved 01/11 04:34): works like email.
  - Creating and editing a plan (name, items, quantities, date, store) is saved on the device right away, like a draft email.
  - Tapping Save (paper plane) with Minh chosen puts it in the outbox, it sends automatically when online, then shows "Sent".
  - While offline, items are picked from the Household items list already on the device, and Estimated spend uses previously saved prices.
- **Tasks waiting a long time to send** ✅ (approved 01/11 04:28):
  - Tapping "Done shopping" offline saves on the device. It keeps sending when online.
  - If it still hasn't sent after **a few hours**, a notice says "Shopping result not sent to Mom yet".
  - ✅ (approved 04:30) Reminder after **3 hours**, once per task.
  - *Technical:* the app still asks the iPhone for "persistent storage" so iOS doesn't delete pending data. The notice can show while the app is closed if the user added Mimi to the home screen and allowed notifications. Otherwise it shows when the app is opened.
- **Where to see pending tasks** ✅ (approved 01/11 04:29): **sending a plan works like sending an email.**
  - Sending while offline puts the task in the "outbox". When online it sends automatically, then moves to "Sent".
  - The Settings tab has a small red dot while anything is unsent.
  - A **"Waiting to sync (N)"** section in Settings lists each task, e.g. "Send plan to Minh · 10:32", "Shopping result for Mom · 11:05".
  - Each line has a **Retry** button.

### 7 questions (all approved)

**Questions 1 and 2** ✅ Approved, merged into task 1 above.

**Question 3 · Unbought items when a plan is done** ✅ Approved (01/11 04:13)

**Rule:** unbought items **move automatically to a new shopping plan**. This applies to both ways:
- **Receipt scan:** plan items not on the receipt.
- **Manual:** items not ticked when "Done shopping" is tapped.

**Example:** "Weekend shopping" has 5 items, 4 were bought, Cooking oil was out of stock.
- "Weekend shopping" switches to "Done", with only the 4 bought items.
- A new plan is created with 1 item, Cooking oil.

**Additions** ✅ (approved 01/11 05:03):
- **New plan name:** "[old name] · remaining", e.g. "Weekend shopping · remaining". Can be renamed.
- **The new plan keeps** the icon and store of the old plan. **No shopping date yet**, Mom sets it.
- **Bought on someone's behalf:** the new plan sits in the **requester's** (Mom's) list and is not resent to Minh automatically. To ask again, Mom sends it as a new request.
- **When the split happens:** when the plan is finalised.
  - Someone taps "Done shopping", or Mom confirms a receipt deducted from that plan.
  - Under the step-by-step rule in task 1, a later plan that only **receives the receipt's leftover** isn't counted as done, so it isn't split.
- **Notice:** "Moved 1 unbought item to a new plan ›". Tapping it opens the new plan.
- **Everything bought:** no new plan is created.
- **"Done" plans:** the card moves to the bottom of the list, greyed out. Mom deletes it when no longer needed.

**Question 4 · Deleting a plan sent to a family member** ✅ Approved (01/11 04:17)

**Principle:** the app doesn't know whether Minh is in the supermarket. Minh only counts as having shopped once Minh taps **"Done shopping"** and sends it to Mom. Deletion follows the sequential sending rules from tasks 3 and 4, with no extra "Minh is shopping" prompt.

- **Minh hasn't tapped "Done shopping":**
  - Mom deletes it (tap twice like the existing Delete button) and the request is cancelled.
  - Minh gets a timed notice, e.g. "Mom cancelled the plan at 10:40".
  - The plan card disappears from the Asked to buy tab. The ticks and edits Minh had in draft are dropped too.
- **Minh has tapped "Done shopping":** the request is complete. Bought items are already in Mom's Household items and Spending book. Deleting the plan only deletes the plan and **does not delete** what was recorded.
- **Offline case** ✅ (approved 01/11 05:03): Minh taps "Done shopping" offline, but Mom had already cancelled. The server goes by whichever arrived first.
  - The request was cancelled, so Minh's result can't be sent to Mom.
  - The items Minh ticked are recorded in Minh's Household items and Spending book, with the notice "Mom cancelled the plan. The items you bought were recorded in your account".

**Question 5 · Who can do what in the household** ✅ Approved (01/11 04:18)

| Action | Who can do it |
|---|---|
| Add (invite), remove members | **Household owner** |
| Edit, delete a shopping plan, send a plan for someone else to buy | **The plan's creator.** Even the owner can't edit or delete someone else's plan |
| Accept a shopping request: go shopping, or **decline** | **The person asked to buy** |
| Scan receipts, edit their own Household items and Spending book | Everyone |

**When the person asked to buy declines:**
- **Their side (Minh):** the request disappears from the Asked to buy tab.
- **Requester's side (Mom):** the plan is **pending**, with no shopper yet.

**Additions** ✅ (approved 01/11 05:03):
- **Mom gets a timed notice:** "Minh declined the plan Weekend shopping at 10:45".
- **Mom's plan card** shows the label "No shopper yet". Mom sends it to someone else, or chooses "Me" to shop herself.
- **The "Decline" button** is on Minh's shopping list screen, next to the plan name. It takes two taps, like Delete.
- **After "Done shopping" it can no longer be declined.**
- **Declining while offline:** goes through the send queue in task 4.

**Question 6 · Data stored only on the device** ✅ Approved (01/11 04:20)

- **Plan icons:** move to the server, so the person asked to buy sees the same icon and nothing is lost when switching devices.
- **Display units (bottle, carton…) and collapsed groups:** personal preferences, kept on the device.
- **Nicknames and household roles you give others** (Brother, Sister, Dad, Mom, "Minh"…): a **personal preference of each account**, not synced to others.
  - Mom calls Minh "Kid", Minh calls Mom "Mom". Each person only sees the names they set.
- **The system works with account IDs:** every account has its own ID (uid). The server only uses this ID to send plans and notifications and to split receipts. Nicknames are for display only.
- **Where they're stored** ✅ (approved 01/11 04:22): **in the account of the person who set them.** Others can't see them. On a new device, signing in to the same account brings them back.

**Question 7 · Are recurring expenses counted twice?** ✅ Approved (01/11 04:21): keep what the code does today.
- Example: the 500,000đ electricity bill is a recurring expense. Mom pays at a convenience store and scans that receipt.
- Without handling, the Spending book would add 500,000đ twice: once from the recurring expense and once from the receipt.
- The current code already handles it: a period matched to a receipt is not counted again. Keep it that way.

---

## Part E · Feedback after reviewing the Spec 1.5 prototype (01/11 06:18)

Images Mom sent: `assets/mau-thiet-ke/gop-y-0111-1-dinh-ky.png`, `-2-chon-nhom.png`, `-3-goi-y-gia.png`. The prototype was fixed for feedback 1, 2, 4 (PR #5, 01/11 07:05; images `assets/mimi15-phan-e/`). Feedback 3 is on hold. The Category field on the recurring expense screen only shows "Recurring expense" and can't be edited, because the 300 standard categories are product categories.

**Feedback 1 · No way to see details of recurring expenses already paid** ✅ Approved (01/11 06:30)

**Today:** the "By category" table in the Spending book (Spent) is just data bars. Tapping any row opens nothing.

**Rule:**
1. **Tapping the "Recurring expenses" row** switches to the **Household items tab, Recurring expenses section** (3c) that already exists. No separate list opens in the Spending book.
2. **Purchase history (4c) also lists recurring expenses already paid**, together with receipts, sorted by date.
   - Each row: calendar icon, expense name (e.g. "Electricity"), "Recurring" label, payment date, amount.
   - Tapping it opens that expense in Household items (3c).
   - Search finds expenses by name. The month count includes recurring expenses, e.g. "October 2026 (8 receipts, 3 recurring)".
   - A period paid through a receipt (question 7) is shown only once, as that receipt, to avoid duplicates.
   - The Purchase history summary in the Spending book also counts recurring expenses.

**Addition** ✅ (approved 01/11 06:39): the other category rows (Milk, Meat fish eggs…) stay as today, view only.

**Feedback 2 · The "Product category" field** ✅ Approved (01/11 06:33)

**What categories are for:** every item is linked to one of the 300 standard categories (the Taxonomy file Mom made, e.g. "Fresh milk", "Dish soap"). Through the category, Mimi adds the item to the right entry in **Household items** (stock, predicted run-out date), compares **prices** with earlier purchases, files it under a **spending category** and deducts it from **plans**. Items with no category still record the amount ("Uncategorized") but don't go into Household items and get no prediction.

**Today:** in item detail (Household items → Consumables → tap an item, 3b), the "Product category" field looks like a dropdown. Tapping it opens an empty search box, you have to type to get suggestions, and there is an extra Cancel button.

**Rule:**
- The **Product category field is a text input**, not a dropdown.
- The field shows the current category. When Mom types a name (e.g. "milk"), **4–5 suggested categories** from the 300 standard ones appear right below, matching even without diacritics.
- Tapping a suggestion selects it and the field shows the new category. If no suggestion is chosen the old category is kept, no new category outside the 300 is created.

**Additions** ✅ (approved 01/11 06:41):
- The **receipt confirmation** screen uses the same field as Household items: each item has a category field, typing suggests 4–5 categories. The "Change category" button and the old search box are removed.
- No explanatory line under the field.

**Feedback 3 · No Mimi good-price suggestion in Shopping plans** ⏸ On hold, later (approved 01/11 06:39)

**Today:** price suggestions only appear in plan detail, in the "Estimated spend" field (e.g. "Bach Hoa Xanh · All 3/3 items" and a "See price comparison" button). The plan list (in Mom's image) has none.

**Mimi proposes:**
- Each plan card gets **one Mimi suggestion line**, with the Mimi icon, for example:
  - "Mimi suggests: buy at Bach Hoa Xanh, about 8,000đ cheaper."
  - When splitting across 2 stores is cheaper: "Mimi suggests: split across 2 stores, save about 15,000đ."
  - When Mom's chosen store is already cheapest: "Your store already has the best price."
- Tapping the suggestion opens plan detail with **Price comparison** already open.
- In the detail, move the "Estimated spend" field right below the item list and rename it **"Mimi's best price suggestion"** so it is easy to see.
- Without enough price history, no suggestion line is shown (no wild guesses).

**Feedback 4 · Recurring expenses get their own detail screen** ✅ Approved (01/11 06:34)

**Today:** in Household items → Recurring expenses (3c), tapping "Edit" opens the edit box inline in the list.

**Rule:** tapping a recurring expense **goes to its own detail screen**, like the item detail screen in Household items (3b).

**Layout** ✅ (approved 01/11 06:39), in the style of screen 3b:
1. ‹ button and the expense name, with the category icon.
2. **Expense name**, **Amount**, **Cycle** (monthly, quarterly…), **Next due date**, **Category** fields (using the type-ahead field from feedback 2).
3. **This period** card: due date, status (Waiting / Paid / Paid via receipt / Skipped), **Mark as paid** button.
4. **Period history**: each row has date, amount, payment method. A period paid via receipt is tappable and opens Receipt detail (4d).
5. Bottom of the screen: **Pause / Resume** button, **Delete** button (tap twice like other Delete buttons), **Save** button.

This screen is also where tapping a recurring expense in Purchase history leads (feedback 1). Adding a new expense still uses the "+ Add recurring expense" button, which opens this screen empty.
