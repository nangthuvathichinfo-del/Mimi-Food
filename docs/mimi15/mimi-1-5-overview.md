# Mimi 1.5 · Overall description (approved and coded)

Updated: 2026-10-31 16:15 · Code: PR #2 merged into `main` (screens 0–6); PR #3 (prototype on phones and feedback after 15:30) pending at the time.

> Pre-existing Mimi 1.5 (PayPal competition era), kept for history. The #BuildHybridAI features (Mimi Scan Food,
> Mimi Scan Receipt hybrid, What should I eat today?) are described in the repository README. Several "Coming soon"
> items below were built later.

This file merges the Gate 1 files (`man-hinh-0-4-cong-1.md`, `man-hinh-5-cong-1.md`, `man-hinh-6-cong-1.md`,
`gio-mua-sam-cong-1.md`, team project files) and all later feedback. It describes the app **as it runs**. The Gate 1
files are kept as history: the verbal walkthrough before coding, with the team's questions and answers.

Screenshots (team project files):
- Screens 0–4: `assets/mimi15-man-0-4/00-tong-hop-lan-2.png`
- Screen 5: `assets/mimi15-man-5/00-tong-hop.png`
- Screen 6: `assets/mimi15-man-6/00-tong-hop.png`

## 1. General rules

- **Voice:** Mimi calls itself "Mimi" and calls the user "Mom".
- **Dates and times:** the app uses the real date and time.
- **Language:**
  - Vietnamese by default, English in Settings.
  - Receipts are read and translated into the app language, so there is no separate receipt-language field.
- **No account (person) icon** in the header. Sign out is in Settings.
- **Header:**
  - Main screens: Mimi logo on the left (tap → Home) and the bell on the right.
  - Sub-screens: ‹ back button, screen title in the middle and the bell.
  - The title shows on **Shopping plans** and **Settings**. Items and Spending book do not show a title (question 3 still open).
- **Bottom tab bar** (Spending book · Items · Scan · Plans · Settings): on every screen except Home.
- **Features on hold** (code kept but locked in the UI):
  - Buy online, Mimi Online, Online purchase permissions, Online orders: dimmed with "Coming soon".
  - "What should I eat today": "Coming soon".
- **Grouping rules:** shared by Items, Upcoming and Suggestions.
  - **Household items:**
    - **Buy now:** stock is 0, or predicted to run out within 3 days.
    - **Running low:** predicted to run out within 7 days.
    - **Plenty left:** more than 7 days.
  - **Recurring bills:**
    - **Due:** due within 3 days, including overdue.
    - **Coming up:** due within 7 days.
    - **Later:** due after 7 days.
- **Cart button and Shop button** (decided 31/10 15:58, replacing "the nearest open plan"): tapping shows **"Add to which
  plan?"** with the existing plans ("Already there" if the item is in it) and **Create a new plan**. The cart button is
  filled when the item is in any plan. Inside one plan's details, "+ Add" and "Add product" still add straight to that plan.
- **Shopping basket** (formerly "Main plan", renamed 31/10 15:50): the server's default plan. Hidden when empty. Cannot
  be renamed; Delete empties it and it hides itself.

## 2. Screen 0 · Opening the app

- **Not signed in:** the sign-in screen as in 1.0.
- **Signed in:** opens Home directly.

## 3. Screen 1 · Home

- **Header:** "Mimi AI ✦" and the robot in the middle, bell on the right.
- **Bubble** "What should I eat today? · Coming soon".
- **Greeting** "Hi [name]!".
- **4 colored tiles**, each with an illustration:
  - **Spending book:** money spent this month.
  - **Items:** number of items running low.
  - **Plans:** number of items to buy.
  - **Settings.**
- **Round button "SCAN RECEIPT"**, with curved text above.
- **No bottom tab bar.**

## 4. Screen 2 · Scan

- Same as 1.0.
- Adds the hint "⚠️ Note: do not photograph personal information (card numbers, phone numbers, addresses…)".

## 5. Screen 3 · Items

The top has 2 toggles (**Household items** · **Recurring bills**), then a search field.

**3a · Household items**
- Items in 3 groups: Buy now (red), Running low (orange), Plenty left (green).
- **Collapsible groups:** each group has a collapse / expand control and an item count. The device remembers collapsed groups.
- **Item card:** name, quantity, "About N days left", "✎ Edit" and the cart button.

**3b · Item details**
- **Edit item:** edit **Product name** and **Product group**. The old "Edit name or group" section is gone.
- **Current quantity:** −/+ buttons and a unit picker. The device remembers the chosen unit.
- **Two main buttons:**
  - **Update product:** saves name and quantity, shows "Updated.".
  - **Shop:** adds the item to a plan.
- **Purchase history:** latest, lowest and average price, then each purchase.

**3c · Recurring bills**
- Bills in 3 groups: Due, Coming up, Later.
- **Bill card:** "amount · due date" (the word "Monthly" removed), "✎ Edit" and the cart button.
- **Edit on the card:** save, cancel, "Paid this period" and Delete.
- **"+ Add bill" button** at the end of the list.

## 6. Screen 4 · Spending book

Two toggles: **Spent** · **Upcoming**.

**4a · Spent**
- Month picker.
- **Total:** compared with last month (▲ or ▼ with %).
- **By category:**
  - **Recurring bills always come first**, other categories by amount.
  - The top 5 categories, with "See all".
- **Biggest savings.**
- **Stores:** grouped by store.
- **Purchase history:** expandable. Keeps **every receipt** of the month, each row with store, date and amount (feedback
  31/10 16:32; previously only the 3 latest receipts).

**4b · Upcoming**
- **Expected spend** has 2 rows; each opens a detailed list:
  - **Recurring bills:** Due and Coming up.
  - **Household items:** Buy now and Running low, at the latest purchase price.

## 7. Screen 5 · Shopping plans

**5a · List** (Plans tab)
- **Title:** "Shopping plans".
- **Two toggles:** **My plans** · **Asked to buy**.
- **Plan card:**
  - Icon and plan name.
  - Number of products and **Budget**, at the latest purchase price (2.0 will use online prices).
  - Store, shopping date and time.
  - Status label, and "Shopper: X" if sent to a family member.
- **"+ New plan" button** and the note "Each plan has its own shopping list."
- **Asked to buy:** shows cards for now. The detailed shopping screen comes later.

**5b · Plan details**
- **Header:** logo and bell, **no** plan name.
- **Name row:** ‹ button, icon box and name field side by side. The Shopping basket cannot be renamed.
- **Date, time, store:** editable.
- **Planned items:** tapping ✎ on an item shows −/+, a **tick** (save quantity) and a **trash** button (remove). The
  quantity is only saved with the tick.
- **Suggestions:** Buy now and Running low items not yet in the list, "+ Add" to add.
- **Two add buttons:**
  - **Check items:** opens the Items tab directly (feedback 31/10 16:22).
  - **Add product:** search by name.
- **Expected spend:** total, cheapest store and "See price comparison".
- **Shopper:**
  - **Me.**
  - **Send to a member:** opens sheet 5c.
  - **Mimi:** locked, "Coming soon".
- **Bottom buttons:** **Delete** next to **Save plan** (feedback 31/10 15:43). Delete changes to "Delete for good", a
  second tap deletes. Every plan can be deleted (feedback 31/10 16:04); for the Shopping basket, Delete removes all items,
  date, time and store, and the empty basket hides itself.

**5b' · Choose a plan icon**
- 6 icons: Bag, Family, Kids, Gift, Home, Food.
- Two buttons: Cancel · **Save icon**.

**5c · Choose a family member**
- Each member shows their name and **family role**. Only 1 person can be chosen.
- Two buttons: Cancel · **Send plan**.
- After sending: "Plan sent to Minh".

**5e · Add to which plan?** (cart button in Items or Shop in item details, decided 31/10 15:58)
- Lists existing plans: icon, name, item count, shopping date. Plans that already have the item say "Already there".
- Last row **Create a new plan**: creates "Plan dd/mm hh:mm" and adds the item.
- Then "Added [item] to [plan]" with Undo.

## 8. Screen 6 · Settings

All 5 proposals approved 31/10 14:46.

**6a · Settings**
- **Title:** "Settings".
- **Profile card:** "View profile ›".
- **General:**
  - **Notifications & reminders ›**, subline "08:00 · 7 days ahead".
  - **Language & region ›**, subline "Vietnamese · VND · time zone".
  - Note: receipts follow the chosen language.
- **Family:**
  - **Members ›**, subline "N members".
  - **Online purchase permissions:** dimmed, label "Off".
- **Shopping:** **Online orders**, dimmed, label "Coming soon".
- **Account:** **Privacy & security ›** and **Sign out** (red).
- Tapping a dimmed item shows "This feature is coming soon."

**6a' · Sub-pages**
- **Profile:** edit the name Mimi uses. Email is read only.
- **Notifications & reminders:** email reminders on/off, send time, how many days ahead.
- **Language & region:**
  - Vietnamese / English: changes both the UI and the receipt language.
  - Currency fixed to VND.
  - Time zone picker.
- **Privacy & security:** a text page for now.

**6b · Members**
- **Household card:**
  - "[Owner]'s household" and member count.
  - **Household code:** "Invite members" creates a code. It works for 48 hours and has **Copy code** ("Code copied").
- **Member list:** name, family role and role (Owner / Member).
- **"+ Invite members" button.**
- **Privacy card:** only shopping plans are shared.
- **Online purchase permissions:** dimmed.
- **Leave the household / join another:**
  - Red-outlined **Leave household** button.
  - A field to join another household by code, shown only when alone.

**6c · One member**
- Name and role.
- **Family role:** Brother, Sister, Younger sibling, Dad, Mom, Child, Grandpa, Grandma, Other. Shown in the Send plan sheet (5c).
- **Remove from household** button, owner only.

## 9. Data stored only on the device for now

Not yet stored on the server, so on another device these must be chosen again. They move to the server once the backend
has a place for them.

- Display unit per item.
- Plan icons.
- Family roles of members.
- Collapsed groups.

## 10. Open / later

- Question 3: show the screen title on Items and Spending book?
- Detailed shopping screen for "Asked to buy".
- 2.0: buy online, Mimi Online, budget from online prices, "What should I eat today".

## 11. Changes after merging PR #2 (in PR #3 and later)

| Time | Feedback | Change |
|---|---|---|
| 31/10 15:43 | Add a Delete button next to Save plan | Delete → "Delete for good" (tap twice) |
| 31/10 15:50 | Rename Main plan | To **Shopping basket** |
| 31/10 15:58 | Shop should let me choose the plan | Sheet 5e "Add to which plan?" + Create new plan; basket hidden when empty |
| 31/10 16:04 | No plan should be undeletable | Deleting the Shopping basket empties it and it hides; "cannot delete" hint removed |
| 31/10 16:22 | Rename "Check family items" to "Check items", tapping goes to Items | Button renamed, opens the Items tab |
| 31/10 16:23 | Shrink the + Add button in Add new item | Small button on the right, full item name visible |
| 31/10 16:28 | Item editing: trash on the right, tick to save on the left; every floppy-disk save becomes a tick | Edit row: −/+ · ✓ · 🗑. "Update product" uses a tick |
| 31/10 16:32 | Purchase history keeps receipts: store, date, amount | The API returns every receipt of the month (previously 3); Stores counts all too |
| 31/10 16:34 | Prototype OK for now | Current prototype approved |
| 01/11 01:50 | Receipts deduct from the plan scheduled first | Decided questions 1, 2 of step 6 (not coded) |
| 01/11 01:57 | Purchase history: tapping opens its own screen with the full receipt, no personal information | Added to step 6 (screens 4c, 4d), not coded |
| 01/11 02:11 | Layouts for 4c Order history and 4d Receipt details | Layout recorded in step 6, mockups saved; not coded |
| 01/11 02:15 | Layout proposal for task 3 (shopping for someone) | Comments and 5 tweaks recorded in step 6, awaiting decision |
| 01/11 02:54 | Task 3 layout v2: 6 screens, two ways to record (manual / scan), notes field, no "Could not buy" | Recorded in step 6 with 5 small tweaks and 2 questions; not coded |
| 01/11 03:00 | Task 3: ✓ Done shopping for both ways; keep editing receipt lines; plan items count for the requester, other items for the shopper | Recorded in step 6; not coded |
| 01/11 03:02 | Shop-for-me receipt details: every item, tagged bought-for vs the shopper's own | Recorded in step 6; not coded |
| 01/11 03:02 | Manual without a receipt: tick and Done shopping adds to Mom's Items and spending | Recorded in step 6 (amount at expected price); not coded |
| 01/11 03:05 | Tapping a plan item allows editing name, quantity, price | Recorded in step 6 (shopping screen and 5b); not coded |
| 01/11 03:07 | Manual edits in every plan before Done shopping and after scanning; normalized items cannot be renamed | Recorded in step 6; not coded |
| 01/11 03:38 | Task 3 demo refined: 5 screens, back to the list after scanning, edit quantity and price on the list | Task 3 updated with 5 comments; not coded |
| 01/11 03:42 | Items outside the plan: manual → edit in Items; scanned → "Other items on the receipt" block, tick to add to the shopper's account | Recorded in task 3; not coded |
| 01/11 03:45 | After scanning, the list splits in 2 (Bought for Mom / Mine); manual has no split | Recorded in task 3; not coded |
| 01/11 03:46 | Do not share the shopper's receipt with the requester (privacy) | Minh's receipt card removed; Mom only sees her items; not coded |
| 01/11 03:48 | Prices: enter unit price, show line total | Decided; task 3 final version; not coded |
| 01/11 03:56 | Task 4 · Offline Outbox & auto sync (3 queues, temporary receipt photos, no duplicates) | Recorded in step 6 with current code status; not coded |
| 01/11 04:02 | The shopper's edits are saved on the device, the network only syncs; a sent plan is fixed, edits are resent (sequential, not real time) | Recorded in task 4; not coded |
| 01/11 04:05 | Before Done shopping: Mom edits then Send/Update, Minh sees a timestamped notice. After Done shopping: the request is finished, a new one is needed | Recorded in task 4; not coded |
| 01/11 04:11 | Task 4 consolidated into a final version | Merged decisions 03:56–04:09; not coded |
| 01/11 04:13 | Unbought items (scanned or manual) move to a new shopping plan | Decided question 3; not coded |
| 01/11 04:17 | Deleting a sent plan: sequential rule, only "Done shopping" counts as bought | Decided question 4; not coded |
| 01/11 04:18 | Permissions: the owner adds/removes members; plan owners delete and send their plans; helpers may decline (the requester sees a waiting state) | Decided question 5; not coded |
| 01/11 04:20 | Plan icons go to the server; nicknames are per account, the system uses account ids | Decided question 6, data model updated; not coded |
| 01/11 04:21 | Recurring bills: keep the double-count protection | Decided question 7 |
| 01/11 04:22 | Nicknames stored in the setter's account, restored on a new device | Decided; not coded |
| 01/11 04:27 | One side offline: an update Minh did not receive before Done shopping becomes a new plan | Recorded in task 4; not coded |
| 01/11 04:28 | Done shopping offline: saved on the device, sent when online, notify after a few hours unsent | Recorded in task 4; not coded |
| 01/11 04:29 | Sending a plan like email: outbox, "Waiting to sync" in Settings | Recorded in task 4; not coded |
| 01/11 04:33 | Offline: manual entry and waiting to send; scanning (needs AI) offline warns right away and suggests manual entry. No receipt-photo queue, no batching | Task 4 decided; not coded |
| 01/11 04:34 | Mom planning offline: saved like a draft, sent through the outbox | Recorded in task 4; not coded |
| 01/11 04:36 | Choosing a shopper does not send; only Save plan sends, and Save is a paper plane | Recorded in task 4 section 3 and row 5.9; not coded |
| 01/11 04:40 | Step 6 review: fixed leftovers, added 10 server changes to the data model | Docs only |
| 01/11 05:02 | A shopper must be chosen before the paper plane works; leaving without Save makes the plan "Not finished" | Recorded in task 4 section 3; not coded |
| 01/11 05:03 | All additions approved (questions 3, 4, 5, task 4 section 3). Step 6 closed | Docs only |
| 01/11 05:15 | Wrote Spec 1.5 new work (`spec-1-5-new-work.md`); updated the index, frontend map (2b) and data model | Docs only, prototype untouched |
| 01/11 05:30 | Prototype updated for Spec 1.5 sections 1–8 (5 commits on `feat/mimi15-spec-viec-moi`, PR #4) | Screenshots in `assets/mimi15-spec-moi/`; prototype link reposted 06:14 |
| 01/11 06:17 | Merged PR #3 and PR #4 into main; frontend zip exported again | |
| 01/11 06:18 | 3 comments: see details of paid recurring bills, what the group field is for, best-price hints in the plan list | Proposals recorded in step 6 Part E; awaiting decision |
| 01/11 06:30 | Comment 1 decided: Recurring bills in the Spending book opens Items (3c); Order history adds paid recurring bills | Recorded in step 6 Part E; prototype not changed yet |
| 01/11 06:33 | Comment 2 decided: the Product group field in item details is a text field suggesting 4–5 of the 300 standard groups | Recorded in step 6 Part E; prototype not changed yet |
| 01/11 06:34 | Comment 4 decided: recurring bills get their own details screen, like item details | Recorded in step 6 Part E; prototype not changed yet |
| 01/11 06:39 | Comment 3 (price hints in the plan list) on hold; additions to comment 1 and the comment 4 layout approved; comment 2 addition awaits an explanation | Docs only |
| 01/11 06:41 | The receipt review screen shares the group field with suggestions; no explanation line. Part E decided (except comment 3 on hold) | Prototype work started |
| 01/11 07:05 | Prototype updated for Part E comments 1, 2, 4; screenshots in `assets/mimi15-phan-e/` | PR #5 awaiting review |
| 01/11 07:32 | Approved; preview link reposted with Part E | PR #5 awaiting merge |
| 01/11 08:09 | Merged PR #5 (Part E) into main | Frontend zip updated |
| 01/11 15:29 | Added the missing Google Cloud parts to the checklist: 10b (Cloud Tasks, 3 jobs, Calendar), 13 (project setup, Secret Manager, App Check, Scheduler). Best-price hints still on hold | Checklist only |
| 02/11 10:33 | Merged PR #6: Idempotency-Key for every write (data model change 5) | Waiting for the lot fix decision (V3) |
