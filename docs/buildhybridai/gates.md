# Gates and acceptance criteria

Based on Lien's two handoff documents (2026-11-17): "Mimi Food – Lien handoff" (product direction, USDA) and the
S01–S07 screen design with acceptance criteria AC01–AC07. Summary: [brief-summary.md](brief-summary.md).
A gate is done only when its acceptance criteria are met and the evidence is saved.

> Status lines below are from the 19/11 web plan. From 2026-11-22 the work followed
> [roadmap-2026-11-22.md](roadmap-2026-11-22.md) (Android + web). Current state: see [CONTEST-LOG.md](CONTEST-LOG.md).

## Gate 0 · Survey and feasibility — PASSED (19/11)

- Result: [gate0-survey.md](gate0-survey.md).

## Gate 1 · GO/NO-GO for Local AI on Chrome for Windows

Answers questions (1)–(3) of the design: which Chrome runs on-device through Firebase AI Logic, whether it accepts
images, and if not, which text task runs locally.

Tool: `frontend/ai-check.html` (`npm run build:gate1` → `dist-gate1/mimi-ai-check.html`).
Setup: Google Chrome Desktop 139+, `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` = Enabled.

| # | Test | Passes when |
|---|---|---|
| 1 | Environment | Google Chrome ≥ 139, secure context, `LanguageModel` present |
| 2 | Model download | `availability` = `available` |
| 3 | Text, `ONLY_ON_DEVICE` | `inferenceSource = ON_DEVICE`, has content, does not echo the prompt |
| 4 | Ingredient normalization → JSON (plan B local task) | as 3 + valid JSON |
| 5 | Meal photo, `ONLY_ON_DEVICE` (decides plan A) | as 3 |
| 6 | Offline | Offline, rerun 3 and 4: still PASS, `navigator_onLine: false` |

Decision:
- 1, 3, 4, 5 PASS → **Plan A**: image recognition on the device, cloud as fallback.
- 1, 3, 4 PASS, 5 FAIL → **Plan B**: image in the cloud, ingredient normalization (USDA name, raw/cooked) on the device.
- 3 FAIL → NO-GO for Local AI; the result must not be labelled Hybrid (design section 5).

Result (2026-11-23): a real scan in Google Chrome on the team's PC showed "Image analysis: On-device" (Gemini Nano,
CPU path), so plan A applies on the web.

Evidence: JSON report + screenshots (Chrome, SDK and model versions, as asked in section 9).

## Gate 2 · Cloud through Firebase AI Logic (AC06, cloud part)

- Enable Firebase AI Logic + App Check for the web app on `mimi-food-devpost`.
- Tests: `ONLY_IN_CLOUD` → `IN_CLOUD`; `PREFER_ON_DEVICE` in a browser without Nano → `IN_CLOUD`;
  in Chrome with Nano → `ON_DEVICE`.
- Acceptance: each inference step records `{task, provider, model, execution: local|cloud, durationMs, status}`.
  (Implemented in `webHybridEngine.ts`; an unknown source is recorded as `unknown`, never guessed as cloud.)
- How to run: after deploying with `deploy/redeploy-code.sh mimi-food-devpost`, open
  `https://mimi-food-devpost.web.app/ai-check.html` (live, with App Check) and run test 6 on:
  (a) Google Chrome with Nano, (b) Safari on iPhone, (c) Edge or Chrome without the flag.
- Gate 3 on the deployed app: `redeploy-code.sh` attaches the `usda-fdc-api-key` secret if it exists.

## Gate 3 · USDA proxy and nutrition calculator (AC04, AC07)

- Go backend: `GET /api/nutrition/search?q=` and `GET /api/nutrition/food/{fdcId}`; key in Secret Manager
  (`usda-fdc-api-key`), sent in the `X-Api-Key` header, URL not logged; cache by `fdcId`; rate limited.
- Mapping by **nutrient code**: Energy kcal (1008, or Atwater 2047/2048 when 1008 is missing, recorded),
  Protein (1003), Carbohydrate by difference (1005), Total lipid (1004); units must be g / kcal.
- Prefer Foundation / SR Legacy; match raw/cooked; never just take the first result.
- Formula: `N = Σ grams/100 × N_per100g`; missing values go to `missingNutrients`, never 0.
- Go tests: sample FDC JSON (Foundation, SR Legacy, Branded), kJ vs kcal, missing nutrients, 404, 429, wrong key.
- Acceptance: a table of 5 ingredients (egg, chicken breast, avocado, broccoli, rice) with traceable fdcIds.

## Gate 4 · Scan Food P0 (S01–S05; AC01–AC04, AC06)

- S01: the "Scan" button on Home opens the choice Scan Receipt / Scan Food. Scan Receipt keeps its own flow.
- S02 take/upload a photo (4:3, permission errors, wrong file, too large) → S03 progress from the real state →
  S04 edit ingredients/grams, "Please confirm" for oil/sauce → S05 kcal/protein/carbs/fat, FDC ID,
  "How Mimi analyzed this meal" card.
- Tests: Playwright e2e in mock mode (fake AI labelled "mock", UI only); Scan Receipt regression;
  Lien's 5 test dishes run for real in Chrome.

## Gate 5 · Food History P1 (S06; AC05, AC07)

- Saved after confirmation; no transaction, no inventory deduction; can be deleted; per-user.
  Stored on the device; per-user Firestore storage later if needed.

## Gate 6 · What Should I Eat Today? (S07)

- The two documents differ: the handoff puts 5 curated dishes in the MVP, the design makes it P2 with "Coming soon".
  Built as 5 fixed dishes with ingredients, steps and nutrition from Gate 3; no claim of inventory-based
  personalization.

## Gate 7 · Submission (26–29/11)

- Deploy `mimi-food-devpost`, English video ≤ 3 minutes (showing Local/Cloud), README, CONTEST-LOG,
  check the repository has no keys.
