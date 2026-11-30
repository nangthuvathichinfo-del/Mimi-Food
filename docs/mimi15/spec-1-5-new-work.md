# Spec 1.5 · New work (4 P1 tasks and the 7 rules)

Date: 2026-11-01 05:10. Written from `step-6-proposal.md` (all decided at 05:03). This file describes **how the app
will work after the 4 tasks are done**. The app as it runs today is in `mimi-1-5-overview.md`. Server data is in
`data-model-1-5.md` (rows 1–13).

> Pre-existing Mimi 1.5 spec (PayPal competition era), not part of the #BuildHybridAI entry.

How to read: each part has **Screens**, **Rules**, **Data** and **Checks** (test statements; each must hold for the part
to count as done).

In the examples, **Mom** plans and asks someone to buy, **Minh** is the helper.

---

## 0. Plan states

| State | When | Shown on the plan card |
|---|---|---|
| Not finished | Left while editing without tapping Save (paper plane). Like a draft email | Label "Not finished" |
| Waiting to send | Saved while offline, in the outbox | "🕓 Waiting to send" |
| Sent / Shopping | The server has it, the shopper has the plan | "Shopper: Minh" |
| No shopper | The helper declined | Label "No shopper yet" |
| Done | The shopper tapped "Done shopping", or a receipt covered every item | Card moves to the bottom, dimmed |
| Cancelled | Mom deleted it before Minh finished | Disappears on both sides |

Each send creates **one timestamped sent version**. The shopper always works from the latest sent version they received.

---

## 1. Creating and sending a plan (screens 5b, 5c)

**Screens**
- Plan details have a **Shopper** field. Tapping opens "Choose a family member" with **Me** and the members. The last
  button is **"Choose"**. This sheet **only chooses, it does not send**.
- The **Save plan** button has a **paper-plane icon**, like a message send button.
  - No shopper chosen: the button is dimmed and disabled.
  - Shopper chosen: tapping saves and sends. The first time sends, later times update.
- Choosing **Me** means Mom shops herself; nothing is sent.

**Rules**
- Leaving a plan without Save: every edit stays on the device and the plan is **Not finished**. Coming back continues editing.
- Editing a sent plan without Save: Minh keeps the sent version. The new edits stay on Mom's device only.
- **Sequential sends, no simultaneous editing.** A sent version is fixed.
  - Minh has **not** tapped Done shopping: Mom edits and taps the paper plane. Minh sees the new version with
    "Mom updated the plan at 10:32". Items still in the new version keep Minh's ticks and edits; items Mom removed disappear.
  - Minh **has** tapped Done shopping: that request is finished. To ask again Mom creates a new request.
  - An update Minh **did not receive** before tapping Done shopping (one of them was offline): it becomes a **new plan** on
    Mom's side. Mom sees "Minh finished with the previous version. The update of 10:32 was saved as a new plan".
- Planning while offline: saved on the device like a draft. Items picked from Items are on the device; Expected spend
  uses previously saved prices.

**Checks**
- [ ] Choose Minh in the sheet and tap "Choose": Minh has **not** received anything.
- [ ] No shopper chosen: the paper-plane button is dimmed.
- [ ] Tap the paper plane: Minh receives the plan, with a notification.
- [ ] Edit, quit the app without Save, reopen: edits are there, label "Not finished", Minh still sees the old version.
- [ ] Mom updates after Minh ticked 2 items: the 2 ticks remain (if the items are still in the new version).
- [ ] Mom updates while Minh is offline and Minh taps Done shopping on the old version: Mom gets a new plan from the update.

---

## 2. The helper goes shopping (task 3)

Layout image: `assets/mau-thiet-ke/viec-3-di-mua-ho-chot.png` (team project files).

**Screens**
1. **Asked to buy tab:** a red count for new requests. Row "Mom asked Minh to buy". The card shows name, item count,
   store, time, "From: Mom", ›.
2. **Shopping list:**
   - Top: plan name and a **Decline** button (tap twice to decline).
   - Summary card: item count, store, time.
   - Every item shown, nothing collapsed. Each row: tick box, name, quantity −/+, **line total** (small line
     "2 × 14,000 VND"), ✎ button.
   - After scanning a receipt: 2 blocks, each with its own total.
     - **"Bought for [the requester's nickname]"** (for example "Bought for Mom"): items in the plan.
     - **"Mine"**: other items on the receipt, also tickable and editable.
   - Manual mode: no blocks.
   - A notes field. Two buttons **Scan receipt** and **✓ Done shopping**.
3. **Scan receipt:** after taking the photo it returns to screen 2, ticks matching items and shows the "Mine" block. No
   separate review screen.
4. **Recorded:** label "With receipt (scanned)" or "Manual", "Linked to plan [name]", total (with a receipt, 2 more lines
   for each side's share), "Result sent to Mom", **Back to plan** button.
5. **Mom on screen 5b:** bar "Bought 5/8 items", "Bought" label per item, card "Minh's notes ›". **No card with Minh's receipt.**

**Editing items by hand** (in every plan, before Done shopping, also after scanning)
- ✎ opens an editor: name, quantity −/+, **unit price**. ✓ saves, 🗑 removes the item.
- Enter the **unit price**, the **line total** is shown. Weighed goods take the price per kg.
- **Normalized** items cannot be renamed. Hand-added items can.

**Write rules** (only on Done shopping, written once)
- Before that: ticks, edits and lines read from the receipt are temporary (on the device, synced when online). The
  receipt photo is not kept.
- With a receipt:
  - Ticked items in the "Bought for" block go to the **requester's** Items and Spending book.
  - Ticked items in the "Mine" block go to the **shopper's**.
  - Unticked items are written nowhere.
  - A whole-receipt discount is split in proportion to each side's amount.
- Manual: ticked items go to the **requester's**. Missing prices use the latest purchase price (label "Estimate").
  Never-priced items are written as 0 VND with a reminder.
- Items Minh buys for himself in manual mode: Minh adds them in his own Items tab.
- Items not ticked at the end: move to a new plan (section 5).

**Privacy**
- Minh: screen 4d shows the whole receipt, each item tagged "Bought for Mom" / "Mine", with 2 lines for each side's share.
- Mom: never sees Minh's receipt or Minh's items. Order history has an entry **"Minh bought for you · [plan]"**; tapping
  shows the date, store, Mom's items and the total.

**Checks**
- [ ] A 135,000 VND receipt (Mom's milk and eggs 120,000; Minh's water 15,000): Mom +120,000 labelled "Minh bought for you", Minh +15,000.
- [ ] Tapping Done shopping twice on a flaky network: written once.
- [ ] Renaming a normalized item: not allowed.
- [ ] Changing quantity from 2 to 3: the line total is recalculated from the unit price.
- [ ] Mom never sees Minh's "Mine" items on any screen.

---

## 3. Receipts deducted from plans (task 1)

**Rules**
- Receipt items **are deducted from the plan with the earliest shopping date first**; any excess goes to the next plan.
- Plans without a date come after dated plans; older plans first.
- Done plans are not deducted again.
- Items outside every plan are still written to Items and the Spending book as usual.
- When a helper scans: deducted from the plan sent to them (section 2).

**Receipt review screen** (scanning for yourself)
- Each item shows "→ [plan name]". Tap to change the plan or choose "Not part of a plan".
- Name, quantity and price stay editable.

**Checks**
- [ ] "Weekend shopping" (02/11) needs 2 milk, 10 eggs; "Baby things" (05/11) needs 3 milk. A receipt with 4 milk and 10 eggs: the 02/11 plan is Done; the 05/11 plan gets 2, still missing 1, not done.
- [ ] Changing an item's "→" to another plan: the item is deducted from the chosen plan.

---

## 4. Order history (task 2)

Layout image: `assets/mau-thiet-ke/4c-4d-lich-su-chi-tiet-hoa-don.png` (team project files).

**Screens**
- **4a Spending book:** keeps the Order history summary. The title opens 4c, a receipt opens 4d.
- **4c Order history:** search "Search stores, items…" (stores and items), filters by store and category, month picker
  (default "All months"). One block per month "October 2026 (8 receipts)", the 3 newest receipts, "See N more receipts… ›".
- **4d Receipt details:** read only, no receipt photo. Store card, card "Deducted from plan: [name] ›" (hidden if none),
  items as "quantity × unit price" with line totals, discounts in green, Subtotal, Discount, **Total**. Footer note:
  "Personal information (customer name, phone number, address, card number, member code…) is not stored."

**Rules**
- The server keeps **every purchase** (separate lots). Lowest price, average price and stock use the full history.
- Personal information on receipts is filtered out when reading. Receipt photos are not kept.

**Checks**
- [ ] An item bought 25 times: history and average price use all 25.
- [ ] Searching "milk": returns receipts with milk.
- [ ] A receipt with the customer's phone number: stored nowhere.

---

## 5. Unbought items when a plan is done (rule 3)

- Unbought items **move to a new plan automatically**, both with a receipt (items not on the receipt) and manually (items not ticked).
- Named "[old name] · remaining", editable. Keeps the icon and store, **no date**.
- Shop-for-me: the new plan is on the **requester's** side and is not resent automatically.
- The split happens when the plan closes (Done shopping, or Mom confirms a receipt against it). A plan that only received
  receipt leftovers is not split.
- Notification "Moved 1 unbought item to a new plan ›". Nothing is created if everything was bought.

**Checks**
- [ ] A 5-item plan, 4 bought: the old plan is Done with 4 items, and a "· remaining" plan has 1 item.

---

## 6. Deleting a sent plan (rule 4)

- Minh has not finished: Mom deletes (tap twice) to cancel. Minh gets "Mom cancelled the plan at 10:40", the card
  disappears and Minh's temporary data is discarded.
- Minh has finished: deleting only removes the plan, not what was recorded.
- Offline: the server goes by arrival order. If Mom cancelled first, Minh's result is recorded in Minh's account, with
  "The plan was cancelled by Mom. The items you bought were recorded in your account".

---

## 7. Who may do what (rule 5)

| Action | Who |
|---|---|
| Invite, remove members | Household owner |
| Edit, delete, send a plan | Whoever created that plan (even the owner cannot edit someone else's plan) |
| Go shopping or decline | The helper |
| Scan receipts, edit own Items and Spending book | Everyone |

**Decline:** the card disappears for Minh. Mom sees the label "No shopper yet" and "Minh declined the plan [name] at
10:45". A finished run cannot be declined. Declining offline goes through the send queue.

---

## 8. Offline and automatic sync (task 4)

**General rules**
- Every important action is **saved on the device first** and synced when online. Local data is never deleted before the
  server confirms.
- Store the final state, not every small action.
- Two queues:
  - **Data Outbox:** quantity, price, tick, notes, plan updates, stock, Done shopping.
  - **Message Outbox:** send / update a plan, send shopping results, decline. Works like email: outbox → Sent.
- Scope is only these actions. The whole app is not made to work offline.

**Scanning a receipt while offline:** say right away "There is no connection, so Mimi cannot read the receipt yet. Please
enter it manually." with an **Enter manually** button. No queued photo, no stored image.

**Session expired:** refresh the session and resend. If that fails, keep the queue and say "2 changes are not synced.
Sign in again to continue sending."

**No duplicates:** each record has its own ID (`Idempotency-Key`, `shopping_result_id`). The server skips IDs it has
already processed.

**On screen** (small lines, no popups): "✓ Saved on this device", "🕓 Waiting to sync", "🕓 Waiting to send",
"✓ Synced", "✓ Sent to Minh", "✓ Result sent to Mom", "⚠ Not synced".

**Long waits**
- After **3 hours** without sending, remind once per item, for example "The shopping result has not been sent to Mom yet".
- The Settings tab shows a red dot while items are waiting. **"Waiting to sync (N)"** lists each item with its time and a
  **Retry** button.
- The app asks for persistent storage so the phone does not clear waiting data. Notifications while the app is closed
  only work if Mimi is on the Home Screen and notifications are allowed.

**Checks**
- [ ] Offline, tick 3 items, tap Done shopping, close the app. Back online, open the app: the result is sent and Mom gets everything.
- [ ] Session expires midway: no action is lost (bug N3).
- [ ] The network drops right after the server receives: resending never adds the money twice.
- [ ] Tapping Scan receipt offline: the message and the Enter manually button appear.
- [ ] Offline for 3 hours: exactly one reminder.

---

## 9. Data kept only on the device (rules 6, 7)

- **Plan icons** go to the server.
- **Display units, collapsed groups:** on the device.
- **Nicknames for others** (Son, Mom, Lan…): per account, stored in the account of whoever set them. The system only uses account ids (uid).
- **Recurring bills paid through a receipt:** unchanged; a period matched to a receipt is not added again.

---

## 10. Proposed order

1. Task 4 (foundation: queues, fix N3, duplicate protection, sent versions), because the others depend on it.
2. Section 1 (choosing a shopper, paper-plane button, plan states).
3. Task 3 (shopping-run screen, splitting receipts) with rules 3, 4, 5.
4. Task 1 (deduction by date).
5. Task 2 (lots, screens 4c, 4d).

Each task goes through: update the prototype → Mom reviews → code → screenshots → PR.
