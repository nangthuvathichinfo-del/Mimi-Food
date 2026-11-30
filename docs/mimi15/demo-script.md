# Mimi 1.5 demo script (basic loop)

Approved by Quang Linh, 2026-10-31 03:53. Screen details and sample data proposed by Claude.

> Pre-existing Mimi 1.5 (PayPal competition era). The #BuildHybridAI demo is described in the repository README.

**Mimi 1.5** = finishing 1.0 and preparing the base for 2.0.
User flow image: `assets/quy-trinh/user-flow-demo.png` (team project files).

**Main idea:** Mimi is **a member of the family**. Lan comes home from the supermarket; Mimi helps record it, knows what
is left at home, and plans next week together. After the next shopping trip the loop starts again.

## Scenes

| Scene | Story | Screen | What Mimi says / shows | Status |
|---|---|---|---|---|
| **1. Home, scan the receipt** | Lan comes back from the supermarket, the receipt is on the table. Mimi scans it. | Home → **Scan receipt** → camera | "Let Mimi record it for you!" | ✅ done |
| **2a. Mimi reads the receipt** | Mimi reads each item, price and store. Lan reviews, edits if needed, taps Save. | **Receipt review** | Item list; Mimi asks again about one item whose group it is unsure of | ✅ done |
| **2b. Into Items** | Items are added to Items automatically. | **Items** tab | "Added 8 items to our cupboard" | ✅ done, needs the line |
| **2c. Into the Spending book** | The amount is added to the Spending book. | **Spending book** tab | Monthly total goes up; the new receipt on top | ✅ done |
| **3a. Check the fridge** | Lan sees what is left and what is running low. | **Items** → Running low / In use | "Milk has about 2 days left, 3 eggs left" | ✅ done (simple "Running low") |
| **3b. Plan next week** | Create the plan "Saturday market", add items running low and typed items. | **Plans** tab | Spending estimate from price history, cheapest store | ✅ done, needs sub-tabs |
| **3c. Who shops** | Three choices: **I'll go** · **Ask family** · **Mimi buys** | Plan → **Who shops?** | Mimi buys: "Coming soon" label | 🟡 needs the 3-option screen |
| **4. Back home, loop again** | Back with a new receipt → Scene 1. Bought items are ticked off the plan. | Scan → Plans | "Bought 5/6 items, Eggs still missing" | ✅ done (plan matching) |

## Decisions

- **Mimi is a family member:** the existing Mimi robot (logo) appears at key moments with a short line. New (needs a mockup brief).
- **Ask family to buy:** the demo only needs to show **sent successfully**. The recipient's screen is designed later.
- **Mimi buys:** the button is there but locked, "Coming soon". Keeps the story without building the PayPal flow.
- **Scanning during the demo:** real Vertex AI (Gemini) with a real receipt. Sample receipts for rehearsals.

## Proposed sample data

- **Household:** Lan, Minh, 2 children. Mimi already has 3 weeks of shopping history.
- **Scene 1 receipt:** Bach Hoa Xanh, 8 items, about 412,000 VND (fresh milk, 10 eggs, pork belly, greens, ST25 rice, fish sauce, dish soap, cookies).
- **Scene 3a:** running low: Fresh milk (2 days), Shampoo (5 days), Eggs (3 left).
- **"Today":** the real date when the app opens, so the "Buy now" bug (V5) is gone.

## Decided (31/10 04:21)

1. **Voice:** Mimi calls itself **"Mimi"** and calls Lan **"Mom"**, like a child of the family.
2. **Dates in the app:** real dates.
3. **Receipt scanning:** **real Vertex AI (Gemini)** with real receipts. Sample data only for local runs.
4. **Sample data:** as proposed above.

## Decided (31/10 15:17)

The demo user flow follows the 5 scenes above. Scene 3c "Who shops" is in Plan details (Me · Send to a member · Mimi
locked), PR #2. Per-screen description: [mimi-1-5-overview.md](mimi-1-5-overview.md).
