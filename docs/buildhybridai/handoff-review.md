# Review of the two handoff documents against the build (2026-11-19)

Documents: (1) "Mimi Food – Lien handoff" v1.0, 17/11 (direction, USDA, API appendix);
(2) the S01–S07 screen design with AC01–AC07.

## A. Where the two documents disagree (team decision needed)

| # | Point | Document 1 | Document 2 | Proposal |
|---|---|---|---|---|
| 1 | What Should I Eat Today? | In the MVP, 5 curated dishes | P2, keep "Coming soon" | Build a compact version with 5 fixed dishes (real USDA data, no inventory-based personalization) if time allows |
| 2 | The 5 dishes | Eggs on Toast, Chicken & Rice with Broccoli, Turkey Sandwich, Salmon with Potatoes, Oatmeal with Banana (for S07) | American Breakfast, Grilled Chicken & Rice, Turkey Sandwich, Cheeseburger, Salmon & Roasted Vegetables (for testing Scan) | Use set 2 to test Scan Food, set 1 for S07 |
| 3 | Food History storage | "Optional, if infrastructure is easy" | P1, per user in Firestore | Stored on the device (IndexedDB, per user, deletable, cleared on sign-out). Meets AC05; Firestore later if needed |

## B. Where the documents differ from newer team decisions

- Both documents ask to **revoke the old USDA key** (it appeared in a screenshot). On 19/11 the team decided to keep the
  key for the demo. AC07 still holds: the key is only in Secret Manager, never in the bundle, logs, repository or
  video. Risk: someone with the old screenshot could use the key and exhaust the quota (1,000 requests/hour) while
  judges are testing.
- Document 1 set the Local AI GO/NO-GO **before 18/11**: that date was missed; Gate 1 ran later on the team's PC.
- Document 2 places the PWA at `mimi-1-5.web.app`: the contest build is deployed to `mimi-food-devpost` and
  `mimi-1-5` is not touched.
- Document 2's architecture uses "USDA proxy = Firebase Functions": we use the existing Go backend `mimi-api`
  (matching "a suitable server").
- Document 2's `FoodScanInput.imageStoragePath`: photos are not uploaded to Storage; they are processed on the device or
  sent straight to Gemini through Firebase AI Logic, and Food History keeps only a thumbnail on the device. Less
  personal data, no Storage rules needed.

## C. Requirements vs what was built (as of 19/11)

| Requirement | Status |
|---|---|
| S01 "Scan" button → choose Receipt / Food; Scan Receipt unchanged (AC01) | Done, with regression test |
| S02 4:3 photo, Take Photo / Gallery, wrong file, too large, read errors | Done. "Permission denied" cannot happen because the system picker is used |
| S03 progress from the real steps, Retry/Cancel; On-device shown only when the SDK says so | Done |
| S04 edit/add/remove, grams, raw/cooked, confidence, USDA match, "Please confirm" for oil/sauce | Done |
| S05 4 nutrition cards per serving, FDC ID, disclaimer, "How Mimi analyzed" card | Done; "Estimated Nutrition" heading added |
| Recalculate when grams or servings change; missing data never becomes 0 (AC03, AC04) | Done; automated tests for gram changes and missing nutrients |
| USDA through the backend, key in header, mapping by nutrient code, prefer Foundation/SR, ranked results | Code done, tested with sample JSON |
| Store fdcId, dataType, retrieval date, grams, unit, missing nutrients, calculation version | Done |
| Log each AI step `{task, provider, model, execution, durationMs, status}` (AC06) | Done |
| No transaction, no inventory deduction (AC05) | Done |
| Table of 5 ingredients with FDC IDs; logs for not found / missing nutrient / quota / wrong key | To run on the deployed app |
| 5 test dishes run for real in Chrome | Waiting for real photos and Gate 1 |
| Safe public repository, license, README; video ≤ 3 minutes | 25–28/11 |

## D. Open questions from the documents (as of 19/11)

1. Which Chrome runs on-device and whether it accepts images: answered on 23/11 (Google Chrome on the team's PC ran
   Gemini Nano on images).
2. Which FDC IDs / JSON did Lien test? None recorded; the 5-ingredient table is built from the running USDA proxy.
3. Which meal photos may be public in the repository and video?
4. Can the Mimi source be public: run a secret scan before opening the repository.
