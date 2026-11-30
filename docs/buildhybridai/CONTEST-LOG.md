# Development log for #BuildHybridAI 2026

Pre-existing code baseline: `1716911` (Mimi build 0028, main on 2026-11-19). Everything below was built during the
submission period. Newest first. Full diff: `git diff 1716911..main --stat`.

## 2026-11-29 · Mimi Scan Receipt on Android with Gemini Nano (APK 0.6) — PR #16, #17

- New native bridge task `receipt-read` (`NativeBridge.kt`, `ReceiptReader.kt`, `Receipt.kt`): Firebase AI Logic for
  Android in PREFER_ON_DEVICE mode; Gemini Nano on AICore reads the receipt photo (1536 px) into text lines, with the
  same prompt and checks as the web. If Nano fails or the result is unusable, the Cloud is asked (ONLY_IN_CLOUD). The
  "read by" label comes from `inferenceSource`.
- Web (`receiptNano.ts`): inside the Android app the receipt is read through the bridge, then the text goes to
  `POST /receipts/read-text`, as on the PC. Older APKs without this task, Android browsers or any error: the photo goes to
  the server as before.
- Receipts longer than Nano's output limit (1,024 tokens on device, about 20–30 lines): the app keeps the lines already
  read, sends only those to `read-text`, and the review screen says the receipt is longer than the on-device limit
  (web `salvageCutPage`, Android `ReceiptText.parseText`).
- On-device logs record only where it ran, duration and errors; never receipt text.
- Tests: unit test `ReceiptTextTest` (Android CI), `tsc -b`, Playwright with a fake bridge.
- CI publishes the APK to a GitHub Release also when the release is created with the GitHub button (#17).

## 2026-11-29 · Mimi Scan Receipt through Firebase AI Logic hybrid inference — PR #13, #15

- Reading the receipt photo uses the same mechanism as the meal scan: Chrome with Nano uses PREFER_ON_DEVICE (Nano on the
  device, the SDK switches to Gemini Cloud), other browsers ONLY_IN_CLOUD through the SDK. If Nano's result is unusable,
  the Cloud is asked through the SDK.
- `backend/internal/receipt/text.go`: `ReadText` validates text from the device like user input (3 pages, 80 lines per
  page, 150 lines, names ≤ 120 characters, numeric amounts, quantities 0–10,000), shares the daily quota, then calls the
  Cloud once with text only to split names, group items, set categories and translate names (`gemini/classify.go`,
  amounts are never sent), then runs the existing grouping → merge → FX → draft. Money, quantities and printed names
  always come from the device reading.
- The draft has `read_by` (`on_device` | `cloud`); the review screen shows "Read on device (Gemini Nano)" or
  "Read by Gemini Cloud".
- Cloud through the SDK raises `maxOutputTokens` to 8192 for long receipts.
- Tests: `go test ./internal/receipt/ ./internal/httpapi/` (new `text_test.go`), `tsc -b`, Playwright in mock mode.

## 2026-11-29 · App renamed to Mimi AI — PR #14

- User-visible name changed from "Mimi Food" to "Mimi AI": Home header, logo, sign-in screen, browser tab title, PWA
  manifest, version line, Android app label (APK 2.3-hybrid-0.5), Gate 1 page title, APK release name.
- Feature names: "Mimi Scan Food" and "Mimi Scan Receipt" (chooser "Mimi AI Scan"), result screen "Mimi Scan Food Result".
- Unchanged: repository name, package `app.mimi.food`, project id `mimi-food-devpost`, URLs.

## 2026-11-29 · Judge sign-in — PR #11

- "Judge / tester sign-in" on the welcome screen (Firebase Email/Password) for one shared tester account.
- `PROTECTED_UIDS` makes `DELETE /me` return 403 for that account (`TestDeleteMeProtectedAccount`).

## 2026-11-27 to 29 · Dish names — PR #12

- `frontend/src/food/dishName.ts`: one naming rule for every source (scan on Nano/Cloud, web and Android, meal ideas,
  typed names, Food History): Title Case, small connecting words in lower case, two main components joined with "&",
  no "a plate of…", common variants mapped to the 5 curated names.
- The "Meal name" field on the review screen suggests 1,112 dish names from the reviewed FNDDS 2021–2023 table (dishes
  only). Suggestions only; no AI or USDA call; the list loads lazily (~28 KB). Brand names are excluded.
- Tests: `e2e/dishname.spec.ts` (6 tests), `e2e/food.spec.ts`.

## 2026-11-25 · Android on live data, Vertex AI, security — PR #6 to #10

- The APK opens the live web app `https://mimi-food-devpost.web.app` with native Google sign-in (Credential Manager →
  `signInWithCredential`) (#9).
- Android Cloud calls go through Vertex AI like the web (`GenerativeBackend.agentPlatform`); public APK releases on
  `android-v*` tags (#9).
- The Android AI bridge only answers Mimi pages, external links open in the browser, AI Diagnostics is not exported (#6).
- Online basket charges the stored receipt price, never the client's price (#6).
- Section 17: the Android hybrid log deletes entries older than 30 days; AI-agent Google Cloud policy (#7).
- Security checklist status and compensating controls for the non-adjustable AI Logic per-user quota (#8).
- Welcome screen name, Android launcher icon from the Mimi logo, camera permission before capture, Photo Picker for the
  gallery, Android privacy note (APK 0.4, #10).

## 2026-11-23 · Real Gemini Nano on Chrome, scan quality, security P0

- First real scan on `mimi-food-devpost` in Google Chrome on the team's PC showed "Image analysis: On-device" (Gemini
  Nano on the Chrome CPU path).
- Device profile for Gemini Nano (remembers per device whether Nano works, re-checks on a new device/reinstall); Nano is
  preloaded when the scan screen opens; the scan never waits more than 3 s for Nano at "Preparing photo".
- Prompt food-v2 (visible ingredients first; "Check again with Cloud" on the review screen) and food-v3 (specific
  ingredient names, typical grams for chili/broth, penalize baby food).
- Prompt food-v4 (30/11): the dish name is never a meal time such as "Breakfast"; a code guard replaces it with a name built from the main foods and asks the user to confirm.
- Dish name from the approved FNDDS list (30/11): code shortlists dishes that share the visible ingredients, then a short text-only AI call (dish-pick-v1, Cloud online / Nano offline) picks one or keeps the AI's name. Same on web and Android.
- When Nano is not sure, the Cloud corrects Nano's draft instead of starting over.
- Ingredient-name normalization runs on Gemini Cloud when online, on Nano when offline (Nano capped at 20 s, then Cloud).
- USDA: prefer basic ingredients over prepared foods; one failing ingredient no longer breaks the whole meal; understands
  "bun", "beef patty"; nuts and spices get a few grams. Review screen: one row per ingredient, warning when
  normalization failed.
- What Should I Eat Today?: 5 curated American dishes from the brief.
- Web Gemini Cloud on the Vertex AI backend (`AI_BACKEND=vertex`, default in the deploy scripts).
- Security P0: USDA lookup rate limit, IDOR test, magic-byte upload check, output token cap; security checklist and
  evidence docs.

## 2026-11-22 · Android app, hybrid scan flow, Stages 9–13 — PR #2, #4

- New roadmap (Android + web), see [roadmap-2026-11-22.md](roadmap-2026-11-22.md).
- `android/`: Kotlin app `app.mimi.food`, Firebase AI Logic 18.2.0 + `firebase-ai-ondevice` 16.0.0-beta08 (Gemini Nano on
  AICore), App Check debug provider. `ai/FoodResult.kt` (FoodResult v1, `@Generable`), `ai/Prompts.kt` (food-v1),
  `ai/HybridFoodEngine.kt` (3 modes, `inferenceSource` from the SDK), `ai/QualityPolicy.kt` (Mimi Quality Fallback),
  `ai/OnDeviceModel.kt` (check/download Nano), `data/EventLog.kt` (JSONL log + corrections).
- The Android app runs the Mimi web app in a WebView (no separate UI) and plugs native AI in through
  `window.mimiNativeAI` (`web/NativeBridge.kt`, tasks `image-analysis` and `ingredient-normalization`); AI Diagnostics
  is a native screen (long-press the app icon).
- `.github/workflows/android.yml`: unit tests + APK build.
- Scan flow: Nano first when available, Cloud when Nano fails or the result is unusable, Cloud directly without Nano;
  the Nano attempt is shown on quality fallback; 45 s timeout; alternatives on the review screen.
- Correct/Edit feedback (Stage 9), What Should I Eat Today? (Stage 10), friendly AI errors and manual entry (Stage 13).
- USDA results are kept in Firestore and served (marked) when USDA is temporarily unavailable.
- Deploy: enables the Firebase AI Logic APIs; step-by-step demo deploy guide.

## 2026-11-19 · Mimi 2.3, USDA key, Gate 2 preparation

- "Mimi 2.3" is this repository as deployed on `mimi-food-devpost`.
- `deploy/redeploy-code.sh` attaches `USDA_FDC_API_KEY` to mimi-api when the `usda-fdc-api-key` secret exists.
- `webHybridEngine.ts`: a step with an unknown `inferenceSource` is recorded as `unknown`, not `cloud`.
- "Estimated Nutrition" heading on the result screen; [handoff-review.md](handoff-review.md).

## 2026-11-19 · Scan Food S01–S06 on the web (Gates 4, 5)

- `frontend/src/food/`: data contract from the brief (`types.ts`), task-based AI layer (`ai/engine.ts`) with three
  engines: web Hybrid (Firebase AI Logic, `PREFER_ON_DEVICE` only on Google Chrome desktop, otherwise `ONLY_IN_CLOUD`),
  fake (mock build, always labelled "Demo data") and the native bridge `window.mimiNativeAI`.
  `pipeline.ts`: photo → AI → name normalization → USDA; `history.ts`: Food History on the device.
- `frontend/src/screens/FoodScan.tsx` + `styles/food.css` + `i18n/food.ts`: S01 Mimi AI Scan, S02 take/pick photo, S03
  progress from the real steps, S04 edit ingredients/grams/USDA record ("Please confirm" for unseen ingredients), S05
  kcal/protein/carbs/fat per serving, FDC ID, "How Mimi analyzed this meal" card, S06 Food History (view, delete).
- `frontend/e2e/food.spec.ts`: S01→S06 flow, never shows "On-device" in the mock build, recalculates when grams change.
- Touched old code: `Home.tsx` (scan button opens S01), `App.tsx` (3 routes), `api/mock.ts`, `lib/localData.ts`
  (sign-out clears Food History), `hybrid/hybridModel.ts`, e2e specs.

## 2026-11-19 · Gate 3: USDA proxy and nutrition calculator (backend)

- `backend/internal/nutrition/`: FDC client (key in the `X-Api-Key` header, 7-day detail cache), nutrient mapping by
  code and unit, candidate ranking (Foundation/SR Legacy, raw/cooked), calculator `Σ grams/100 × value/100 g` with
  `incomplete` instead of invented zeros.
- `backend/internal/httpapi/nutrition.go`: `GET /nutrition/search`, `GET /nutrition/food/{fdcId}`,
  `POST /nutrition/calculate` (the server reads FDC by fdc_id itself).
- Tests: `go vet ./...`, `go test ./...` (`internal/nutrition`, `TestNutritionRoutes`), `tsc -b`.

## 2026-11-19 · Gate 0 and the Gate 1 tool

- `frontend/src/hybrid/hybridModel.ts`: shared Hybrid AI layer (Firebase AI Logic, `InferenceMode`, Gemini Nano on the
  device + cloud fallback, reads `inferenceSource`, converts images to JPEG for Nano), on a separate Firebase app
  `mimi-hybrid`.
- `frontend/ai-check.html`, `frontend/src/hybrid/gate1.ts`: on-device check page with a JSON report; rejects Chromium's
  fake Prompt API. `npm run build:gate1`.
- `docs/buildhybridai/`: survey, gates, this log.
