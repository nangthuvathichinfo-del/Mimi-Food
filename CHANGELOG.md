# Changelog

Each update records: date, branch / PR, what was done per spec file, how it was checked, what is still missing.
Newest first. Work for #BuildHybridAI 2026 (from 2026-11-19) is summarized in
[`docs/buildhybridai/CONTEST-LOG.md`](docs/buildhybridai/CONTEST-LOG.md); entries before 2026-11-19 are the
pre-existing Mimi (PayPal competition era).

---

## 2026-11-30 · Android APK 0.7

- `versionCode` 7, `versionName` 2.3-hybrid-0.7. Contains prompt food-v4 with the meal-time guard, and the `dish-pick` bridge task from PR #19.
- Install over 0.6 (same signing key, sign-in and data kept). Release tag `android-v0.7`.

## 2026-11-30 · Dish name from the approved FNDDS list, matched by visible ingredients (web + Android)

- Rule (30/11): the dish name only needs to be roughly right. Nutrition still comes from USDA per ingredient, and the Review screen is unchanged.
- Data: `frontend/src/food/dishRecipes.json` has 1,106 dish names from the approved list `fndds-displayName-30-11.xlsx` with their visible ingredients and weight shares (FNDDS 2021–2023 recipes, nested recipes unpacked). Brand rows (Big Mac, Whopper…) are left out. Built by `frontend/scripts/gen-dish-recipes.py`; loaded only when a scan runs (15 kB gzip).
- Code (`frontend/src/food/dishPick.ts`): the AI's free-form ingredient names are mapped to the standard ingredient names (aliases, longest phrase first). If the AI's dish name is already in the list, it is used without another AI call. Otherwise code shortlists up to 8 dishes that share most visible ingredients.
- AI pick (task `dish-pick`, prompt dish-pick-v1, text only, no photo): the model answers with the number of the closest dish, or 0 if none fits. Same place as normalization: Cloud when online, Gemini Nano when offline. Web: `webHybridEngine.pickDish`; Android: `DishPick.kt`, `HybridFoodEngine.pickDish`, bridge task `dish-pick` in `NativeBridge.kt`.
- The pick runs in parallel with normalization and USDA matching, so the scan is not slower. On 0, error or timeout (15 s Cloud, 20 s Nano) the AI's own name stays. When the name changes, the AI's original name is the first alternative on the Review screen. Older APKs without the task fall back the same way.
- Checked: web `tsc -b`, build, e2e `dishname.spec.ts` (shortlist: pepperoni pizza, cheeseburger, fried rice, chicken and rice; exact prompt text) + `food.spec.ts`; Android unit test `DishPickTest.kt` checks the prompt is identical to the web one (Android CI).
- Needs a web redeploy and a new APK for the Android app.

## 2026-11-30 · Dish name is never a meal time (prompt food-v4, web + Android)

- Problem: for a lunchbox photo with several separate foods, Gemini Nano returned "Breakfast" as the dish name.
- Prompt food-v4 (web `foodResult.ts`, Android `Prompts.kt`): never use a meal time or generic word (Breakfast, Lunch, Dinner, Snack, Meal, Food) as the dish name; for several separate foods, name it after the 2 or 3 main foods and ask the user to confirm. The Cloud draft check says the same.
- Code guard (web `parseFoodResult`, Android `FoodResult.sanitized()`): if the model still returns a generic name, use the first real alternative, otherwise a name built from the visible ingredients ("Eggs with Grapes & Broccoli"), and set needsConfirmation so the Review screen asks the user. Real dish names such as "American Breakfast" or "Breakfast Burrito" are not touched.
- Checked: web `tsc -b`, build, e2e `dishname.spec.ts` + `food.spec.ts`; Android unit test `DishNameTest.kt` (runs in Android CI).
- Needs a web redeploy and a new APK for the Android app.

## 2026-11-29 (evening) · Mimi Scan Receipt with Nano in the Android app (APK 0.6)

- The Android app has a new task `receipt-read` in the native bridge (`NativeBridge.kt`, `ReceiptReader.kt`, `Receipt.kt`): Firebase AI Logic for Android in PREFER_ON_DEVICE mode; Gemini Nano on AICore reads the receipt photo (1536 px) into text lines, with the same prompt and checks as the web. If Nano fails or the result is unusable, the Cloud is asked (ONLY_IN_CLOUD). The "read by" label comes from inferenceSource.
- Web (`receiptNano.ts`): inside the Android app with the bridge, the receipt is read through the bridge and the text is sent to `POST /receipts/read-text`, as on the PC. Older APKs without this task, Android browsers, or any error: the photo goes to the server as before.
- On-device logs record only where it ran, duration and errors; never receipt text.
- Checks: unit test `ReceiptTextTest` (Android CI), `tsc -b`, Playwright in mock mode with a fake bridge: read OK → review screen "Read on device (Gemini Nano)"; old APK answers "Unknown task" → the photo goes to the server. Real Nano on Samsung not tested yet.
- Receipts longer than Nano's output limit (1,024 tokens on device, about 20 to 30 lines): the app keeps the lines already read, sends only those to `read-text` (not to the Cloud), and the edit screen says "The receipt is longer than the on-device reading limit…" (`cut_pages`, app side only). Applies to the web (`salvageCutPage`) and Android (`ReceiptText.parseText`; the Nano pass returns JSON text instead of structured output so partial results survive). The Cloud fallback still uses structured output.

## 2026-11-29 (afternoon) · Mimi Scan Receipt: reading the photo through Firebase AI Logic hybrid inference (plan B)

- Reading the receipt photo works exactly like the meal scan: Chrome with Nano uses PREFER_ON_DEVICE (Nano on the device, the SDK switches to Gemini Cloud), other browsers ONLY_IN_CLOUD through the SDK. If Nano's result is unusable, the Cloud is asked through the SDK. The Android app and any SDK error still use the old path `POST /receipts/read`.
- Cloud through the SDK raises `maxOutputTokens` to 8192 for long receipts. `POST /receipts/read-text` accepts `read_by` (from inferenceSource) to show the right label "Read on device" / "Read by Gemini Cloud".
- The mock build has `/receipts/read-text`. Checks: `go test ./internal/receipt/ ./internal/httpapi/`, `tsc -b`, Playwright in mock mode: SDK reads → read-text → review screen; SDK fails → photo to the server. Real Nano not tested yet.

## 2026-11-29 · App renamed to Mimi AI

- Branch `claude/project-thread-qs3cge`. The user-visible name changed from "Mimi Food" to "Mimi AI": Home header, logo, sign-in screen (vi/en), browser tab title, PWA name (manifest), version line at the bottom of Home, Android app label (APK 2.3-hybrid-0.5), Gate 1 page title, APK release name.
- English feature names: "Mimi Scan Food", "Mimi Scan Receipt" (chooser), scan screen title "Mimi Scan Food", result screen "Mimi Scan Food Result". The chooser is still "Mimi AI Scan". The Vietnamese UI keeps its own names.
- Unchanged: repository, package `app.mimi.food`, project id `mimi-food-devpost`, URLs, code comments.
- Checks: `npm run build` passes; manifest and `<title>` say "Mimi AI".

## 2026-11-29 · Hybrid receipt scan: Gemini Nano reads the receipt photo on the device (Mimi Food)

Branch `claude/project-thread-7bf3go`. Team decision: Nano only replaces the photo-to-text step; every later step keeps the existing server process. Off by default; enabled with `RECEIPT_NANO=1` at deploy (mimi-food-devpost only).

- `frontend/src/hybrid/receiptHybrid.ts`: on Google Chrome desktop with Nano and receipts of at most 3 photos, Nano (ONLY_ON_DEVICE) reads each photo into lines (raw_name, qty, unit, amount) and sends the text to `POST /receipts/read-text`. Nano fails, misses lines, the server rejects it, or the device has no Nano (from the device profile): the photo goes to `POST /receipts/read` as before.
- `backend/internal/receipt/text.go`: `ReadText` validates text from the device like user input (3 pages, 80 lines per page, 150 lines, names ≤ 120 characters, numeric amounts, quantities 0–10,000), shares the daily quota, then calls the Cloud once with text only to split names, group items, set categories and translate names (`gemini/classify.go`, amounts are not sent), then runs the same autoGroups → merge → FX → draft. Money, quantities and printed names always come from the Nano reading.
- The draft has `read_by` (`on_device` | `cloud`); the review screen shows "Read on device (Gemini Nano)" / "Read by Gemini Cloud" when the switch is on.
- Nano does not group items because the list of ~860 groups is too long for Nano. Nano is weak in Vietnamese: test real receipts before enabling. (At the time, the Android app still went to the Cloud.)
- Checks: `go test ./internal/receipt/ ./internal/httpapi/` (new `text_test.go`), `npx tsc -b`, `vite build`.

## 2026-11-29 · Dish-name suggestions while typing on the Review screen (Mimi Food)

- The "Meal name" field on the Review screen suggests 1,112 dish names (from the reviewed FNDDS 2021–2023 table `fndds-displayName-da-sua.xlsx`, dish rows only, plus the 5 curated dishes). Suggestions only; the user picks one or types another name. No AI or USDA call; the list loads lazily (separate ~28 KB file) when the field opens.
- Brand names are not in the list (Big Mac, McDouble → Double Cheeseburger; Whopper, Quarter Pounder → Hamburger/Cheeseburger). Nutrition is still calculated from ingredients.
- Matching AI names against the FNDDS table is left for after 1/12.

## 2026-11-27 · Dish-name normalization (Mimi Food)

Branch `claude/project-thread-i3111w`. One dish-name rule for every source: photo scan (Nano/Cloud, web and Android), "What should I eat today?" suggestions, typed names, Food History.

- `frontend/src/food/dishName.ts`: `canonicalDishName` (Title Case, small connecting words in lower case, two main components joined with "&", drops "a plate of…", Vietnamese names with diacritics only capitalize the first letter, common variants map to the 5 curated names), `dishKey` (comparison key without diacritics, "&" = "and"), `uniqueDishNames`.
- Applied in `parseFoodResult`, `analyzeMeal` (every engine), `parseSuggestions`, the Meal name field on S04 (on blur), when saving a meal and sending feedback, and when reading Food History (old records show the canonical name, not rewritten).
- No change to the prompt, the FoodResult v1 schema, `FOOD_PROMPT_VERSION` or the Android code.
- Checks: `e2e/dishname.spec.ts` (6 tests), `e2e/food.spec.ts` pass, `tsc -b` passes.

---

# Pre-existing Mimi (before #BuildHybridAI)

## 2026-11-04 · Pay by card through Braintree, next to the PayPal button

Branch `feat/braintree` (on `feat/nen-mua-online`). The Buy online screen gets a "Pay by card" button right under the PayPal button.

- Backend: package `internal/braintree` (GraphQL: client token, charge with a nonce, refund; a full refund of an unsettled transaction voids it) and a fake. Orders have `provider` paypal | braintree; new routes `POST /orders/card-token`, `POST /orders/{id}/card`; the basket has `card_enabled`. Refunds go back through the gateway that charged.
- App: Braintree Drop-in renders the card fields; card numbers never pass through Mimi's server. With the fake server (or mock build) tapping charges immediately. The order detail screen says "Paid with PayPal" or "Paid by card".
- Deploy: `BRAINTREE_MODE` (off | fake | sandbox | live), `BRAINTREE_PUBLIC_KEY`, private key from the `braintree-private-key` secret.
- Checks: `go test ./...` (new `internal/braintree`, `TestCardFlow`), `tsc -b`, mock build: Buy online → Pay by card → order screen Paid.
- 3D Secure: Drop-in enables `threeDSecure`; the app creates the order first and then asks for the card so the bank verifies the order's exact amount. If the bank supports 3DS and verification fails, the app does not charge and suggests another card or PayPal.
- Webhook: `POST /webhooks/braintree` (no token, trusted through the `bt_signature` signature). Settled, settlement declined and disputes are written to the order's `card_status` and shown on the order screen; delivery steps and Spending are unchanged. Orders are found through the `payments` book by `provider_txn_id` (new field override in `firestore.indexes.json`).
- When enabling sandbox/live: in the Braintree Control Panel → Webhooks, add `https://<cloud-run-url>/webhooks/braintree` with the kinds Transaction Settled, Transaction Settlement Declined, Dispute Opened/Won/Lost/Accepted/Auto Accepted/Expired.
- Missing: a real run on Braintree Sandbox once keys exist; a declined settlement or lost dispute only reports, it does not deduct from Spending yet.

## 2026-11-03 · Online price countries: Vietnam and the US

Branch `feat/nuoc-vn-us`. Decided 03/11: Settings → Country (online prices) offers Vietnam and the US; Singapore stays in the system because more countries will be added later.

- `market.Countries` adds the US (USD; initial source book Walmart, Target, Costco, Kroger, Whole Foods), Singapore unchanged. `market.Selectable` is the list shown in Settings; a new country is one line.
- With no country chosen, it is guessed from the time zone: US time zones → US, Asia/Singapore → SG, otherwise VN.
- Settings accepts VN, US, SG; the Settings screen shows Vietnam and the US. People who chose Singapore before still see it.
- Mock build: choosing the US gives fake USD prices at Walmart, Target, Costco.
- Checks: `go test ./...` (new `TestSelectableCountries`, US cases in CountryFor and Settings), `tsc -b`, mock build with the US shows "Cheapest at Target · 1.15 USD".

## 2026-11-03 · Notification emails in the recipient's language

Branch `feat/thu-theo-ngon-ngu`. Decided 03/11: reminders, shop-for-me links and emails follow the language in the recipient's Settings.

- Event emails (ask to buy, update, cancel, bought, could not buy, items moved) and the "running low" digest get an English version, chosen by the recipient's `settings.lang`, Vietnamese when missing.
- In-app notifications and the shop-for-me screen already render in the viewer's language.
- Checks: `TestEventMailLang`, `go test ./internal/notify`.
- Note: no real email service yet (after the demo); emails are only logged.

## 2026-11-03 · Whole-receipt discounts split across lines

Branch `feat/chia-giam-gia`. Agreed 03/11: a discount on the whole receipt is split across lines in proportion to their amounts, so each item's cost later reflects the discount.

- `domain.AllocateDiscount`: proportional split whose parts add up exactly to the discount (the rounding remainder goes to the line with the largest fraction); lines without a price get nothing.
- Saving a receipt with a promotion line (negative amount): each line also stores `discount_alloc_vnd` in receipts. Total spent, savings and price history are unchanged.
- Checks: `TestAllocateDiscount`, `TestSaveDiscounts` (12,000 VND split 7,529 + 4,471).
- Not used yet: per-lot cost is still on hold; this data is ready for it.

## 2026-11-03 · Bilingual UI that does not overflow on small screens

Branch `feat/giao-dien-song-ngu`. Decided 03/11: fixed strings tuned per language, product names follow the display rules.

- The English Home tab and tile "Shopping List" became "Plans" (matches the Vietnamese, no line break).
- Shop-for-me screen (English, 320px): "Add to Google Calendar" and the two bottom buttons wrap instead of widening the screen; long item names break.
- Order history (both languages, 320px): the search field shrinks, the Filter button keeps its size.
- Product names in lists (Items, Plans, shopping): up to 2 lines then "…" (Items used to be 1 line); detail screens show the full name.
- New automated test `e2e/layout.spec.ts`: opens 13 main screens in Vietnamese and English at 320px and fails if any overflows horizontally (runs in CI with the demo test). Removing the CSS fix makes the test fail, verified.

## 2026-11-03 · Item names translated to the app language, original receipt name kept for reference

Branch `feat/dich-ten-mon`. Decided 03/11.

- When scanning, the app sends the current language (`lang`, previously ignored by the AI). If the receipt is in another language the AI also returns `name_translated` in the same read (about 40 characters, brand kept), no extra call.
- Server: for lines with a translation, `name` is the translated name and `original_name` the normalized receipt name; `raw_name` is still the verbatim printed text. `original_name` is stored in receipts and returned in Order history details. Readings are cached per photo + language.
- App: the receipt review screen and Order history details show the translated name with the receipt name in small text below. Same-language receipts show one line as before.
- Checks: new cases in `TestRead` (lines with/without translation), `go test ./internal/receipt ./internal/history ./internal/httpapi`, `tsc -b`, Playwright in English.
- Not done: item names in Items still come from the receipt; receipts saved earlier have no translation.

## 2026-11-03 · Display currency per person (VND, USD)

Branch `feat/tien-te-hien-thi`. Decided 03/11: each person picks a display currency, VND and USD for now; amounts convert at the rate of the purchase date.

- Settings › Language & region: the Currency field offers VND or USD, stored on the account (`settings.currency`). The note now says language and currency are chosen separately.
- Server: `GET /fx/rates?currency=USD&from&to` returns daily rates (plus the latest date before `from`), sharing the index with `Store.Rate`. Amounts are still stored in VND; no data changes.
- App (`lib/money.ts`, `app/MoneySync.tsx`): loads 800 days of USD rates, cached on the device; `formatVnd(amount, date)` converts at the purchase date, using the latest earlier date when a day has no rate.
  - By purchase date: Order history (each receipt, each line), item price history, last / lowest purchase price.
  - Monthly totals (Spending book): past months at the last day's rate (fixed), this month at today's rate.
  - Current prices, plans, forecasts: today's rate.
- After saving settings the app updates its cached `/me` immediately; on startup it only trusts `/me` freshly loaded from the server (the IndexedDB copy may be stale).
- Checks: `go test ./internal/httpapi ./internal/user` (new `TestFXRates`), emulator test `TestRateHistoryEmulator`, `tsc -b`, Playwright switching to USD: Home 1,284,000 VND → US$50.46, Spending book and History follow.
- Not done: money inputs (edit price, recurring bills) are still in VND.

## 2026-11-03 · Language per account, new users follow the phone language

Branch `feat/ngon-ngu-theo-tai-khoan`. Decided 03/11: one app language, stored per account; new users follow the device language.

- New users: a phone set to Vietnamese opens in Vietnamese, otherwise English (previously always Vietnamese).
- The VI/EN switch on the sign-in screen used to be the "receipt translation language" and was not wired to anything; it is now the app language and switches immediately.
- After sign-in (`app/LangSync.tsx`): an account without a language gets the current one; an account with a different language switches the app to the account's (signing in on a new device keeps the right language). Opening with `?ui=` wins and is written to the account.
- Server: new accounts no longer default to `lang: vi`; the API describes `lang` as the account language (UI, translated item names, reminders, email).
- Checks: Playwright with vi-VN, en-US, fr-FR devices gets the right language and the VI/EN switch works; `go test ./internal/user ./internal/httpapi`, `tsc -b`.

## 2026-11-03 · A day's settled exchange rate is never overwritten

Branch `feat/ty-gia-khong-ghi-de`. Decided 03/11: rates are fetched once a day, an existing day is kept, a missing day uses the latest earlier rate.

- `fsstore.SaveRates` uses Create instead of Set: rerunning fx-sync on the same day does not change the stored rate, so receipts converted at that date always give the same number.
- "A missing day uses the latest earlier rate" was already correct (`Store.Rate`); fx-sync still runs at 6 AM daily.
- Checks: new emulator test `TestSaveRatesKeepsFirstOfDayEmulator` (two writes on the same day, the first one is read back).

## 2026-11-03 · Fixed household code with a Change code button

Branch `feat/ma-nha-co-dinh`. Decided 03/11: each household has one fixed code, used like a household ID; the owner has a "Change code" button if it leaks.

- Server: household codes no longer expire after 48 hours. `expires_at` is removed from the API; joining only checks the code and that the household has fewer than 8 people. The cleanup job no longer removes invite codes; existing codes (even with an old `invite_expires_at`) keep working.
- `POST /households/invites` now means "create or change the code": the old code stops working, current members are not affected.
- Settings → Members: without a code, "Invite members" creates one; with a code, it shows "Fixed code, used as the household ID", "Copy code" and "Change code" (tap twice to confirm).
- Checks: `go test ./...`, updated cleanup emulator test (old codes are not removed), `tsc`, build, mock build code change on iPhone 13.

## 2026-11-02 · Add a plan to the calendar (one time)

Branch `feat/them-vao-lich`. ADR-004 Calendar section: create the event once, no Google Calendar account link, no later edits.

- `lib/calendar.ts`: a prefilled Google Calendar link (title, time, store, item list, Vietnam time zone, 1 hour long; all day if no time).
- Plan details: once a shopping date is set, a "Add to Google Calendar" button appears, with a reminder to add it again if the time changes.
- Checks: tsc, build; in the mock build the link opens on 04/11 09:30 to 10:30.
- Removed the "iPhone Calendar" button (.ics file): on iPhone the file is only downloaded and does not open Calendar, even in Safari (tested 02/11). iPhone users use the Google Calendar button.
- Shop-for-me screen: the helper also gets "Add to Google Calendar" under the summary when the plan has a date (title, time, store, items from the original plan). The button lives in `components/AddToCalendar.tsx`.

## 2026-11-02 · Price scanning per country and source book

Branch `feat/gia-theo-nuoc` (on `feat/gia-nha-minh`). Decided 02/11. Full rules: `docs/mimi15/price-rules.md`.

- Settings has "Country (online prices)": Vietnam, Singapore. If not chosen, guessed from the time zone (Asia/Singapore → Singapore).
- The shared price table is split by country: key `market_prices/{country}_{item}` (for example `vn_sua-tuoi`). Prices outside Vietnam store the original amount (`local`, `currency`) and convert to VND with the fx-sync rate; with no rate the price is dropped, never guessed. Unreasonable prices are checked in each country's currency.
- The AI is asked about up to 5 items of the same country and category at once (nightly job and the Update prices button).
- Source book `price_sources/{country}_{site}`: stores category links and search URL patterns, never per-product links. Next time those links are given to the AI first (URL context), Google Search only when missing. A site enters the book after giving prices twice; two failed page reads in a row mark it, fall back to Google, and retry a month later.
- Shopee and Lazada only accept official stores (Mall, Official).
- Singapore price rows also show the original amount, for example "1.49 SGD".
- Note: old price rows (keys without a country) are no longer used; the nightly job looks them up again. Gemini reading pages together with Google Search was not yet tried on real Vertex; on error it retries with Google only.
- Checks: `go test -race ./...` (new tests for SGD Normalize, batches, source book, AI questions), emulator tests `TestPriceSourcesEmulator`, `TestWantedItemsCountryEmulator`; mock build with Singapore shows SGD prices.

---

## 2026-11-02 · Best price: online prices vs what the household paid before

Branch `feat/gia-nha-minh` (on `feat/cap-nhat-gia`). Decided 02/11: each account has its own price history; if the online price is 0 (missing) or higher than what the household paid before, the purchase-history price is used.

- The "Current prices" block is renamed "Best price". Each item takes the lower of the cheapest online price and the household's own past price (`unit_price`, `best_store` in Plans, read from the household's own receipts).
- Rows using the household's price say "What your household paid at … (only your household sees this)", with the online price for comparison or "no online price yet".
- UI only: the household's price is never uploaded or written to the shared price table.
- Note: online prices follow the source's pack size (for example 4x180ml), household prices follow the purchased unit, so the comparison is approximate.

---

## 2026-11-02 · "Update prices" button in Plans

Branch `feat/cap-nhat-gia` (on `feat/gia-online`). Asked 02/11: no waiting for the nightly job, only the items of the open plan are looked up.

- `POST /plan/market-prices/refresh`: looks up prices for the plan's items from the same public sources as the job. Skips items looked up in the last 24 hours, at most 12 items per call, 6 in parallel to fit Hosting's 60-second limit, 3 times per person per day (`quota/price-{date}`, separate from receipt reads). Decided 24 hours and 3 times (02/11). If nothing needs a lookup, no quota is spent.
- "Update prices" button under "Current prices", reporting "Looked up N items, M with prices" or a quota error. Below the button: "x/3 left today" and "Last updated" (stored in `quota/price-last`, returned by `GET /plan/market-prices` as `refresh`).
- Checks: `go test ./internal/market ./internal/httpapi`, emulator test `TestMarketTouchedAndRefreshQuotaEmulator`, mock build on iPhone 13.

---

## 2026-11-02 · Online prices: shared price table and the price-sync job

Branch `feat/gia-online`. Per ADR-004 (approved 02/11): the shared price table only uses public sources; prices on a household's receipts are only used for that household.

- `internal/market`: shared price table; `Sync` collects items currently in every household's Plans (names only), deduplicates, skips items priced in the last 3 days, looks up items needed by many households first, at most `PRICE_SYNC_LIMIT` (default 200) items per night, stops early after 5 source errors in a row. Sources plug in by priority; partners go before Gemini when available.
- `gemini.PriceSearch`: Gemini + Google Search, only accepts prices seen in search results; `market.Clean` drops unreasonable prices and odd links, merges duplicate sellers.
- Firestore `market_prices/{key}` (+ `price_history/{date}`), no field points to a user. History kept 30 days, deleted by Firestore TTL `expire_at`.
- `GET /plan/market-prices` and the "Current prices" block in Plans (next to "Estimate from price history").
- Deploy: job `mimi-job-price-sync` (60 minutes), scheduled at 2 AM, `sa-jobs` gets Vertex AI permission.
- Checks: tests for `market`, `gemini.parsePrices`, handler, OpenAPI; UI runs in the mock build.
- Missing: canonical item codes (the key is the item name without diacritics).

## 2026-11-02 · Scanning 2 receipts at once

Branch `feat/quet-2-bill` (on `fix/quet-hoa-don-that`).

- People often save receipts for a few days before scanning. Decision: at most 2 receipts per scan, each read separately (store, date and total are never merged).
- The capture screen has a "Next receipt" button: the current receipt is sent for reading right away (in the background) and the capture screen reopens for receipt 2. The corner of the camera frame shows receipt 1's status.
- "Done": review and save receipt 1, then "See next receipt" to save receipt 2. If receipt 1 fails: "Read receipt 1 again" (photos already read come from the cache) or "Drop receipt 1".
- Each receipt still counts as one scan. No backend change.
- On iPhone: camera permission was asked every time for receipt 2 or after a failed send. The camera now opens once for the whole scan screen (`useCamera`), stays on while sending, and turns off when leaving.
- Tried `GEMINI_THINKING=MINIMAL`: every receipt reported "temporarily unreadable" (the AI refused). The deploy script keeps LOW, with a note not to use MINIMAL.
- Temporary (decided): on iPhone/iPad the capture button opens the device's own camera (`<input capture>`), not the in-page camera, so no permission prompt. The frame shows the photo just taken. Android keeps the in-page camera. Drop this branch once there is an installed app.
- Checks: tsc, build, the 2-receipt flow in the mock build (iPhone 13 emulation, fake camera).

## 2026-11-02 · Real receipt scans asked to "retake" clear photos

Branch `fix/quet-hoa-don-that`.

- On mimi-1-5 with a sharp GO! receipt, the app said "Mimi couldn't read this receipt. Take a clearer photo".
- Most likely cause: the schema sent to Gemini had `category_key` with an enum containing an empty string, which Vertex AI rejects (400). Every 4xx AI error was then classified as "unreadable photo".
- Fix: remove the empty string from the enum; AI errors 400/403/404 become `ai_unavailable` ("try again later or enter manually"), no retake advice and no retry; the `receipt read` log also records `cause` (Google's message).
- Actual cause (shown by the new log): Google returned 404 for `gemini-2.5-flash` because the Gemini 2.5 line on Vertex AI was retired on 20/10/2026. The deploy script defaults to `gemini-3.8-flash` (tried on mimi-1-5: 3.8, 3.7, 3.5 flash return 200).
- After the model change, 1 photo worked but slowly; with 2 to 3 photos the later ones failed with `read_failed`. The wait per photo went from 20 to 40 seconds (the request still fits in 55 seconds).
- Capture screen on iPhone: the camera frame shrank to a thin strip once there were photos. The video now fills the frame (absolute position), the frame keeps at least 40% of the screen height, and the screen scrolls when tight.
- Retest on iPhone: the frame still showed video in a strip at the bottom after photo 1. The camera frame now has a fixed height (44% of the screen) that does not change when photos or messages appear; thumbnails and buttons are not squeezed; the hint hides after the first photo so "Done" stays on screen. After a failed send the camera restarts instead of leaving a black frame.
- Gemini 3.x "thinks" before answering by default, which slows receipt reading. Added `GEMINI_THINKING` (default `LOW`; empty lets the model choose).
- Checks: `TestSchemaEnumsHaveNoEmptyValue`, `TestClassify`, new service tests; rerun on mimi-1-5 with real receipts.

## 2026-11-02 · App Check enabled (reCAPTCHA Enterprise)

Branch `deploy/app-check`, stacked on PR #36.

- `deploy/appcheck.sh <project>`: enables the API, creates the reCAPTCHA key `mimi-web` for `web.app` and `firebaseapp.com`, registers the key with App Check for the web app, rebuilds the frontend with `VITE_RECAPTCHA_ENTERPRISE_KEY` and deploys Hosting. The server does not require it yet.
- `deploy/appcheck.sh <project> on`: the server requires App Check (`APP_CHECK_REQUIRED=true`). `off` turns it back off.
- Rerunning `deploy/cloudshell-setup.sh` keeps App Check on or off as it was, and adds the reCAPTCHA key to the frontend if it exists.
- Checks: `bash -n`; run for real on mimi-1-5, then test sign-in and saving a receipt before `on`.
- Missing: `MIMI_ENV=prod` waits for an email provider.

## 2026-11-02 · Command to build and deploy the demo from Cloud Shell

- `deploy/cloudshell-setup.sh <project-id>`: creates service accounts (sa-api, sa-jobs, sa-scheduler) and grants permissions, deploys `mimi-api` to Cloud Run from source, creates the jobs (fx-sync, cleanup, migrate, seed-demo), schedules fx-sync at 06:00 and cleanup at 03:00, gets the Firebase web config through the API (no committed keys), builds the frontend and deploys rules, indexes and Hosting to Firebase.
- `backend/firebase.json` so `firebase deploy --only firestore` uses the right rules and indexes.
- The demo runs `MIMI_ENV=dev`: emails are only logged, App Check off. Turned on once an email service and reCAPTCHA Enterprise are configured.

### How it was checked
- `bash -n deploy/cloudshell-setup.sh` passes. Run for real on project `mimi-1-5`.

---

## 2026-11-02 · Automated test for the demo script

- New Playwright test `frontend/e2e/demo.spec.ts` runs the demo script on the mock build: sign in, scan a receipt, review and save, Items (Buy now, Running low, Shampoo 5 days left), Spending book (monthly total, category labels), Plans (suggestions, expected spend, three ways to buy with Mimi locked).
- CI runs this test after the build. On failure the `playwright-report` can be downloaded.
- Bug caught: the mock build said "Unknown field" when saving a receipt because the fake backend's field list lacked `plans` and `price_source`. Fixed; saving a receipt in the mock build works again.

### How it was checked
- `npm run build && npm run test:e2e` pass (on a machine with Chromium set `PW_CHROMIUM_PATH`).

---

## 2026-11-02 · One source for spending categories (V2)

- The 27 spending categories (keys and Vietnamese/English labels) and the two system categories `hoa-don-dinh-ky`, `chua-phan-loai` now live in one file: `backend/internal/taxonomy/categories.json`.
- The backend reads the AI's list from this file (`taxonomy.SpendingKeys`), dropping the "TEMP KEYS" list in `cmd/mimi`. The two system categories use constants instead of hand-written strings.
- The frontend takes labels from the copy `frontend/src/i18n/categories.json`, dropping the two duplicate label tables in `vi.ts` and `en.ts`. Displayed text is unchanged.
- To add or change a category: edit the backend file, then copy it to the frontend. A test fails if the copy is forgotten.

### How it was checked
- `go test ./...` passes; new tests `TestSpendingKeys`, `TestSpendingByParentKnown` (default categories by parent group all exist), `TestCategoriesFrontendCopy` (the two files are identical).
- Frontend `tsc -b` and `npm run build` pass.

---

## 2026-11-02 · Sample data for the demo (V5)

- `mimi job seed-demo` writes 7 sample receipts for a demo household into the demo account (`DEMO_UID`): Co.opmart, Bach Hoa Xanh, WinMart over about 5 weeks, counted back from the run date.
- Receipts go through the real saving path, so Items, run-out predictions, the Spending book and price history all have data, as after scanning.
- The purchase schedule makes the demo day match scene 3a: Fresh milk about 2 days left, Eggs running low, Shampoo about 5 days left. Prices differ slightly between stores so price comparison has a cheaper option.
- No more fixed date 16/10 anywhere.
- README: how to run the job, and the schedule for the `digest`, `fx-sync`, `cleanup` jobs.

### How it was checked
- `go vet`, `go test ./...` pass; new tests `TestSeedDatesFollowToday`, `TestDemoSeedEmulator` (real save on the emulator, checks the milk prediction and that a rerun does not duplicate).
- `TestSeedLinesReachInventory` runs through the real receipt service: every demo line has a category, group and size to reach inventory. This test caught the job missing the category list (every line was treated as unclassified) and vegetables, bananas and cookies missing sizes.

---

## 2026-11-02 · Daily fx-sync job: exchange rates for foreign-currency receipts (Phase 4)

- `mimi job fx-sync` fetches daily rates from open.er-api.com (free, no key) and writes `fx_rates/{currency}_{date}` for 12 common currencies (USD, EUR, JPY, KRW, CNY, THB, SGD, GBP, AUD, TWD, HKD, MYR).
- Each rate records its source and fetch time; foreign-currency receipts use the latest rate not after the purchase date, as designed. Before this job such receipts could not be converted.
- Rates are computed as rationals from the original strings, never through floats, stored with 4 decimals.
- If the source fails or lacks VND the job reports an error and writes nothing; a missing currency is skipped.

### How it was checked
- `go vet`, `go test ./...` pass; new tests `TestSyncFromERAPI`, `TestSyncRejectsBadTable` (fake server), `TestSaveRatesThenRateEmulator`.

---

## 2026-11-02 · Daily cleanup job (Phase 4)

- `mimi job cleanup` (called daily by Cloud Scheduler) now really runs instead of reporting "not done":
  - Removes expired invite codes from households. If the owner just created a new code while the job runs, it is skipped, not removed by mistake.
  - Deletes in-app notifications older than 90 days (the Notifications screen only shows the last 30 days).
- New notifications have `expire_at` = creation + 90 days; `firestore.indexes.json` adds a TTL for `events`; the job cleans up older notifications without this field.
- Quota counters, receipt drafts, duplicate-send guards and rate-limit counters are still deleted by Firestore TTL.
- Index review: every multi-condition query already has an index.

### How it was checked
- `go vet`, `go test ./...` pass; new test `TestCleanupEmulator` runs in the CI emulator job.

---

## 2026-11-02 · Delete account, sign in again to confirm (B10)

- Settings → Privacy & security has Delete account. Tapping Delete permanently: if the user has not signed in within 5 minutes, Mimi asks them to sign in again (Google, or an email link that returns to this page), then they tap Delete permanently again.
- The app uses no passwords, so "re-enter your password" means signing in again. The server checks the token is not revoked and the sign-in time (`auth_time`) is within 5 minutes; otherwise it returns 403 `reauth_required` (not 401, so the app does not sign out by itself).
- The server deletes in order: an owner removes each household member (open shop-for-me runs are cancelled, items go back to the requester's plan) and then deletes the household; a member leaves the household. Then all of `users/{uid}` is deleted, and the sign-in account last. If it fails midway, calling again continues.
- Items bought for other household members stay in their books.
- After deletion the app clears local data and returns to the Welcome screen.

### How it was checked
- `go vet`, `go test ./...` pass; new tests `TestDeleteOwnerDissolvesHousehold`, `TestDeleteMemberOnlyLeaves`, `TestDeleteResumesAndStopsBeforeAuth`, `TestDeleteMeNeedsRecentSignIn`, `TestEraseUserEmulator` (with the emulator).
- `npm run build` passes; in sample mode: deleting asks to sign in again, after signing in and deleting the app returns to Welcome, no console errors.
- Not yet tried with real Firebase.

---

## 2026-11-02 · Reading prices for many items at once (A9)

- The server used to read the latest price and price history one item at a time: a 20-item basket meant 20 sequential Firestore reads, so price comparison and estimates slowed down with the number of items.
- Reads now run in parallel, at most 8 at a time; a 20-item basket takes about the time of 3 reads. Duplicate items are read once.
- Applies to prices per store (Basket, Best price, Home tile, shopping estimates) and the 90-day price history. Results keep the same order.

### How it was checked
- `go vet`, `go test -race ./...` pass; new test `TestEachGroupParallel`.

---

## 2026-11-02 · Write limit shared across servers (A5)

- Each server (Cloud Run instance) used to count 60 writes per minute per person on its own. With 3 instances a person could write 180 times.
- The counter now lives in Firestore (`users/{uid}/rate/{minute}`), and every instance reads and writes it in a transaction, so the total stays 60.
- The local counter still runs first to block obvious excess without a Firestore write. If Firestore fails the user is not blocked; the local counter keeps the limit.
- `firestore.indexes.json` adds a TTL for `rate.expire_at` (10 minutes after the counted minute). Deploy with `firebase deploy --only firestore:indexes` to enable the TTL.

### How it was checked
- `go vet`, `go test ./...` pass; new tests `TestAllowWriteSharedAcrossInstances`, `TestRateLimiterSharedEmulator` (with the emulator).

---

## 2026-11-02 · API contract: types generated from OpenAPI, CI fails on drift (A3)

- `frontend/src/api/schema.d.ts` is generated from `backend/api/openapi.yaml` (`npm run gen:api`) and committed. CI reruns the command; if the output differs from the committed file, CI fails.
- `frontend/src/api/contract.ts`: at build time, compares the field names of the 22 hand-written types in `types.ts` with OpenAPI. A missing or extra field makes `tsc` report the exact type and field.
- The backend has `TestOpenAPIMatchesRoutes`: every server route must be in OpenAPI and vice versa.
- Three things found when enabling the checks:
  - `openapi.yaml` had been broken earlier (missing `Item` name line, duplicate keys), so `gen:api` could not run. Fixed.
  - OpenAPI lacked fields the server sends: `Cart.plan_id`, `Cart.phase`, `Assignment.trip`, `BasketPrices.window_days`, `Stock.parts`. Added.
  - The app lacked types for `HomeSummary.receipt_count`, `Item.interval_days`, `PlanPrices.sale_offers`; OpenAPI listed `GET /ready`, which the server did not serve. Added.
- Not done: reorganizing the frontend by feature and replacing `types.ts` with generated types. OpenAPI needs complete `required` first.

### How it was checked
- `go vet`, `go test ./...` pass; `npm run gen:api` twice gives the same file; `npm run build` passes. Renaming a field in `types.ts` makes `tsc` fail in `contract.ts`.

---

## 2026-11-02 · Item search independent of how diacritics are typed (A2)

- The same Vietnamese letter can arrive in two forms: one character (phone keyboards) or a base letter plus a combining mark (pasted from a Mac, AI text read from photos). They look the same but the server treated them as different.
- The server normalizes all incoming text (item names, plan names, notes, household nicknames) to one form (NFC) before saving. Item names read by the AI from receipts too.
- Diacritic-insensitive search fully decomposes and drops the marks, so "dau goi" matches "Dầu gội" in both forms; old data stored decomposed is still found.

### How it was checked
- `go vet`, `go test ./...` pass; new tests `TestNFCAndFoldDecomposed`, `TestDecodeJSONNormalizesNFC`.

---

## 2026-11-02 · Warning when two devices edit the same plan (A1)

- Each plan has a version number `rev` (stored in `plan_rev`), incremented on every save of date, time or notes.
- The app sends `base_rev`, the number it read. If another device saved first, the server returns 409 "This plan was just edited on another device…" without overwriting; the app reloads the new version so the user can review and edit again.
- The check and write are in one Firestore transaction, so when two devices save at once only one wins.
- Older apps that do not send `base_rev` still save as before. Per-item edits (quantity, priority) are still last-write-wins.
- OpenAPI: `PlanState` adds `buy_minute`, `reconciled_on`, `rev`, `base_rev`; `PUT /plan/state` has 409 and the `plan_id` parameter.

### How it was checked
- `go vet`, `go test ./...` pass; new tests `TestSetStateRevConflict` and `TestSetStateRevEmulator` (with the emulator).
- `npm run build` passes; in sample mode: saving a plan twice in a row shows no false conflict; stale local data shows the conflict message and reloads.

---

## 2026-11-02 · Loading and error states on every screen (A10)

- New shared `LoadState`: the first load shows "Loading"; an error with no data shows the actual reason (offline, slow network, server error) with a Retry button; when cached data exists the screen is not covered.
- Fixed:
  - Receipt details (4d): a missing receipt or an error used to spin "Loading" forever; now it says "This item no longer exists" or shows the error with Retry.
  - Order history (4c), plan list, plan details, price history in Item details: error and Retry added (errors used to look like an empty list).
  - Shop-for-me screen: going offline no longer wrongly says "This shopping request no longer exists".
  - Spending book, Upcoming section: a load error no longer shows 0 VND as if there were no bills.
  - Recurring bill details: "no longer exists" is distinguished from a load error.
  - Home: if numbers cannot load, one line with Retry, tiles still work.
- Other screens (Items, Notifications, Scan, Settings, Online) already had loading and error states.

### How it was checked
- `tsc`, `npm run build` pass; sample mode Home, Plans, History, missing receipt details, Items, Notifications, no console errors.

---

## 2026-11-02 · Household notifications through a queue with retries (B9)

- Sending, updating or cancelling a plan notifies the shopper; the shopper tapping "Done shopping" or declining notifies the requester; unbought items moving to a new plan also notify the requester.
- Each notification is written in the same save as the change (`users/{uid}/events`), so it is never lost even if the email fails. The Notifications screen shows them at the top, unread in bold; tapping opens the right plan or shopping run and marks it read.
- With the Cloud Tasks queue `notify` configured, the server enqueues a task for `mimi-worker` to send the email: temporary errors are retried with backoff, up to 5 times; permanent rejections stop; a redelivered task never sends a second email. People with reminders off or no email get no email but still see it in the app.
- Emails contain no prices. Real email needs an email provider; the dev build logs instead of sending.
- README has a section on creating the queue and granting permissions.

### How it was checked
- `go test ./...` passes. New tests: `TestDeliver`, `TestEventMail`, `TestTaskBody`, `TestEndEventFor`, `TestListEvents`.
- `npm run build` passes; Notifications screen tried in sample mode.

---

## 2026-11-02 · Items without a price and estimated prices (B7)

- Each receipt line records a price source `price_source`: `receipt` (printed on the receipt), `manual` (entered by the shopper), `estimate`, `missing`. The value `online` is reserved for online price scanning.
- Shop-for-me without a receipt and without a price: use the latest purchase price of that item, marked "Estimate". The requester's items use the requester's past prices, the shopper's own items their own.
- Items that never had a price stay without a price: they do not add 0 VND to the total; Receipt details shows "no price yet" and counts items to fill in later.
- With a scanned receipt there is no estimate; the receipt price is used.
- Old receipts without `price_source` read as before.

### How it was checked
- `go test ./...` passes. New tests: `TestCompletePriceSources`, `TestLatestUnitPrices`, "price source is validated" in `TestSave`.
- `npm run build` passes.

---

## 2026-11-02 · Unbought items move to a "· remaining" plan (B6)

- When a plan is closed (the shopper taps "Done shopping", or the user confirms a receipt against it), open items move to a new plan named "[old name] · remaining".
- The new plan keeps the icon and store, has no shopping date or shopper yet, and sits in the requester's list. Partly bought items carry only the missing quantity.
- If everything was bought nothing is created. The main plan is not split because it is a long-lived list. A plan that only received leftovers from a receipt does not count as done.
- The receipt save screen says "Moved 1 unbought item to a new plan ›", which opens it. "Done" plans move to the bottom of the list, dimmed.
- The split runs right after saving the receipt. If it fails, the receipt is still saved and items stay in the old plan; the old plan records `split_to` so it is never split twice.

### How it was checked
- `go test ./...` passes. New tests: `TestRemainName`, `TestRemainLine`, `TestSplitRemainingEmulator` (with the Firestore emulator).
- `npm run build` passes.

---

## 2026-11-02 · A plan keeps at most 2 versions (B5)

- Each tap on the paper-plane button used to create another shopping request with only the new items, so the shopper saw several cards for one plan, and items the user removed stayed in the old one.
- Now each plan has two versions: the user's saved version and the version sent to the shopper. Sending again overwrites the sent version:
  - new items are added, removed items go back to the plan, bought items stay;
  - names and quantities follow the current plan;
  - the shopper sees "The plan was updated at 10:32". Items still in the new version keep their ticks and edits.
- Changing the shopper cancels the version sent to the old one, items go back to the plan and then to the new shopper. Once the shopper has tapped "Done shopping", the next send is a new request.

### How it was checked
- `go test ./...` passes. New test: `TestAssignKeepsTwoVersions`.
- `npm run build` passes.

---

## 2026-11-02 · Splitting a receipt per person (B4)

- The whole receipt used to be added to the scanner's Spending book, including items bought for others.
- Now each person only adds their share. Example: a 135,000 VND receipt with 120,000 VND of the basket owner's items and 15,000 VND of Minh's: owner +120,000 VND, Minh +15,000 VND.
- A whole-receipt discount comes off the payer's share. If the discount is larger than that share, the others' shares shrink proportionally so the total still matches the receipt.
- The owner's Spending book gets a line "Of which bought for household members …" (`delegated_spent`). The store list also includes runs where someone shopped for you (`delegated: true`), counting only your items.
- Past months are not recalculated: only receipts saved from this version on are split.

### How it was checked
- `go test ./...` passes. New tests: `TestSplitSpend`, `TestSplitCategories`, `TestDelegatedRows`. The shop-for-me emulator test now expects Owner +70,000 VND, Buyer 0 VND.
- `npm run build` passes.

---

## 2026-11-02 · Each receipt item is matched to its own plan (B3)

- The Review screen already showed "→ Baby shopping" per item, but saving sent only one plan for the whole receipt. Items of other plans were not marked bought.
- Each line now sends `plans: [{plan_id, qty}]`, exactly as shown: automatically split by the earliest shopping plan, or the plan the user picked, or "don't match". The server reconciles each plan with the exact split quantity.
- Receipt lines also store `plans`. Receipt details (4d) and History (4c) show every plan the receipt was matched to.
- Old receipts need no migration: lines without `plans` still read `source_plan_id` as before.

### How it was checked
- `go test ./...` passes. New tests: `TestPlanBuys`, and "per-line plans are validated and kept" in `TestSave`.
- `npm run build` passes.

---

## 2026-11-02 · Data version numbers and migrations (A4)

- Each `users/{uid}` has a `schema_version` field. New users get the current version (1). Old data without it counts as version 0 and is upgraded to 1 at the next sign-in. One number per person, so data does not grow.
- `internal/gcp/fsstore/migrate.go` holds the list of migration steps. Step 1 is only a marker and changes nothing. Later changes (for example B3, plans per receipt line) add steps 2, 3...
- Migrations run at sign-in, and through the `mimi job migrate` job for people who have not signed in for a while. Versions are never downgraded, so rolling back is safe.
- README has a "Data versions" section.

### How it was checked
- `go vet ./...`, `go test ./...` pass. New tests: `TestMigrationsOrdered`, `TestPendingMigrations`.

---

## 2026-11-02 · README: rollback steps (A6)

- `backend/README.md` gets a "Rollback" section: when to roll back, commands for Cloud Run (api, worker, jobs), Firebase Hosting, Firestore rules, and data-change rules so a rollback never breaks data.
- Adds the command to move traffic to the `canary` revision after testing.

---

## 2026-11-02 · The helper reports done or declines (B2)

- `POST /households/shopping-assignments/{id}/complete`: writes the ticked items as one receipt of the shopper, through the same receipt-saving path with `assignment_id`. Result:
  - Ticked requested items become "done" and enter the requester's inventory.
  - Unticked items go back to the requester's Plans.
  - The shopper's own items enter the shopper's inventory.
  - Spending counts for the payer.
  - The receipt id is `run-{run id}`, so the offline queue resending never writes duplicates.
- Items without a price are saved with unknown price (A7). If nothing is ticked, the run ends as "partly bought" and every item goes back to Plans.
- `POST /households/shopping-assignments/{id}/decline`: the helper declines. The run becomes `declined` and every item goes back to the requester's Plans.
- Only the helper can report done or decline. A finished run returns `invalid_state`.
- The app sends the full list, with only the fields the server needs.

### How it was checked
- `go test ./...` passes. New tests: `TestCompleteWritesReceipt`, `TestCompleteRules`, `TestDecline`.
- `npm run build` passes.

---

## 2026-11-02 · Items with unknown prices are never invented or counted as 0 (A7)

- Saving a receipt (`POST /receipts`): a line with an empty price is saved as "unknown price" (null). The item still enters inventory and history but is not added to the total, monthly spending or price history. A price in the wrong format is still an error.
- Receipt review screen: items with unknown prices are dimmed with "Unknown price", plus a line "n items with unknown price, not in the total".
- Receipt details (4d): items with unknown prices are dimmed, with a note under the total.

### How it was checked
- `go test ./...` passes. New case: "blank amount is saved as unknown price" in `TestSave`.
- `npm run build` passes.

---

## 2026-11-02 · Order history and Receipt details on real data (B1)

- `GET /receipts/history` (screen 4c) returns every receipt, newest first: own receipts (up to 500), items household members bought for you (grouped by the shopper's receipt, id `d-...`, only your items) and recurring bills paid by hand.
- `GET /receipts/{id}` (screen 4d) returns the items, subtotal, discount and plans matched. Receipts with shop-for-me items split "for the requester" and "mine".
- Shop-for-me receipts include `buyer_uid`, so the app shows the nickname the user set (Brother, Dad...), or the display name otherwise.
- Items with unknown prices have a null `amount`, are not added to the total and are counted in `missing_price`. The app shows "no price yet" instead of 0 VND. Dimming is part of A7.
- Only reads existing data (receipts, purchases, recurring_occurrences); no new collection or index.

### How it was checked
- `go vet ./...`, `go test ./...` pass. New tests: `TestHistory`, `TestDetail`.
- `npm run build` passes. Screens 4c and 4d tried in mock mode, no console errors.

---

## 2026-11-02 · Plan icons and household nicknames stored on the server (B11)

- A plan's icon is stored with the plan on the server (`icon` in `GET/POST /plans`, `PATCH /plans/{id}`). The main plan can only change its icon, stored in `default_plan_icon` on users/{uid}. The server accepts only the 6 keys of the app's icon set: bag, family, kid, gift, home, food.
- Household nicknames (Brother, Sister, Dad...) are stored in `settings.relations` by uid, per account. `PUT /settings {relations: {uid: "anh"}}` sends only changes, `""` deletes, at most 50 names.
- The app no longer keeps these on the device, so signing out and back in, or changing device, keeps them. This fixes sign-out losing icons and nicknames (since PR #7).

### How it was checked
- `go vet ./...`, `go test ./...` pass. New tests: `TestPlanIconStoredOnServer`, `TestRelations`.
- `npm run build` passes.

### Missing
- Icons and nicknames set on a device before this version are not moved to the server. Since PR #7 sign-out had already cleared them.

---

## 2026-11-02 · Item details read the full purchase history (bug V3)

- Every purchase is still stored as before (never deleted). The fix is in reading: Item details read up to 500 purchases instead of 20 (lots) and 30 (lowest and average price), so old purchases are no longer skipped.
- Item details still show only lots in stock and the latest 20.
- Multi-item baskets (Plans, store price comparison) keep the latest 30 purchases per item to open fast.

### How it was checked
- `go vet ./...`, `go test ./...` pass. New tests: `TestItemReadsFullHistory`, `TestVisibleLots`.

---

## 2026-11-02 · Offline queue and local data tied to the account

- Each pending operation records the uid. Another person signing in on the same device neither sees nor sends the previous person's operations; when the previous person signs in again they are sent. (issues 63, 65)
- Signing in with an account different from the one holding local data (the previous one was signed out because the session expired): the previous person's API cache and drafts are cleared first.
- A deliberate sign-out only clears your own pending operations.
- Flushing the queue rereads the store each round, so operations added while sending are not lost.

### How it was checked
- `tsc -b`, `npm run build` pass. Queue logic tried with an in-memory fake store: switching A → B → A, the right person sends the right operations.

---

## 2026-11-02 · Fixing 6 gaps from the 100-issue deployment table

- Sign-out clears all of the user's local data: API cache, write queue and every `mimi.*` key in localStorage (plan drafts, shop-for-me runs...). Only the UI language is kept. (issue 65)
- The app aborts requests after 20 seconds (receipt photos 65 seconds) and says "The network is too slow" instead of spinning; GET timeouts are retried. (issues 13, 90)
- The summary email is sent at the time chosen in Settings; temporary send errors are retried after 15 minutes, up to 3 times. (issues 52, 58)
- Each basket and PayPal order records the exchange rate's source and date (`rate_source`, `rate_as_of`); `PAYPAL_MODE=live` requires a declared rate. (issue 44)
- GitHub Actions: `go vet`, `go test -race`, frontend build, secret scan with gitleaks. (issues 71, 95)
- Duplicate-send protection for every write is in PR #6, to be merged separately.

### How it was checked
- `go vet ./...`, `go test ./...`, `npm run build` pass. New tests for email send time, retries and rate information.

---

## 2026-10-31 · Mimi 1.5: screens 0–6 from the approved mockups and feedback after Gate 3

- PR #2 (merged, `8ecf6a8`): screens 0–6 from the approved mockups.
- PR #3: one-file prototype, Shopping basket, "Add to which plan?" sheet, delete plan, edit item rows with tick and trash icons, Order history with every receipt.
- Description of the app as it runs: `docs/mimi15/mimi-1-5-overview.md`. Its section 11 records each piece of feedback and change by time.
- Screen → file map: `docs/mimi15/frontend-map.md`.

### How it was checked
- `go test ./...` and `npm run build` pass.
- Each screen tried with an automated browser on sample data, no console errors. Screenshots in `assets/mimi15-man-0-4`, `man-5`, `man-6`.

### Remaining
- Step 6: 4 P1 tasks (`docs/mimi15/step-6-proposal.md`).
- Step 8: 3 data changes (`docs/mimi15/data-model-1-5.md`).

---

## 2026-10-30 · Mimi 1.0: filling the gaps after re-checking the 10 spec files

- Branch: `feat/mimi1-specs` → `feat/mimi2-core-demo`
- PR: https://github.com/qlinh142/Mimi-Test/pull/1
- Commits: `647e216` (receipt review screen), `d9593f0` (Plans), `f0bff5d` (item details, tests), `dcc1034` (To Buy threshold)
- Comparison report: `doi-chieu-spec-mimi1.md` (team project files)

### Per spec file

| Spec | Added |
|---|---|
| 6.1 BUG-06 Save receipt | "Choose group" works; edit name / quantity / price, drop or keep each line; totals recalculate after edits; save errors highlight the right date field or line; server errors keep the edits |
| 7.1 Product names | The review screen shows 2 lines: "Brand Name" then "Group · size" |
| 5.1 BUG-05 Multiple photos | "Retake photo N" replaces that exact photo; up to 10 photos |
| 0.2 Taxonomy | `active` flag for groups (retired groups are not suggested); spending category taken from the group when the AI returns none |
| 3.1 Plans | "Check stock" has a + quick add; "Add to Plan" in item details, asking for the target plan when there are several; rename plans; shopping time like 09:30; states planning / shopping / reconciled; "Plenty left" warning for manually added items; To Buy threshold from the "warn ahead" days in Settings; helpers see the plan's name, time and notes |
| 0.1 Products & inventory | Item details: edit the normalized name, change the group when the AI misclassified (`PATCH /items/{key}`; purchase history, stock and predictions move along, merged if the target group already has the item); the 100-case test set of section 19 checked against taxonomy 0.2 |

### How it was checked
- `go vet ./...` and `go test ./...` (with the Firestore emulator) pass; `npm run build` passes.
- Sample-data build tried with an automated browser: review screen, Plans, item details, no console errors.

### Remaining
- Splitting `display_group_key` / `consumption_group_key` (0.1 section 18): the spec itself lists it as open (section 23), not done. Variants in the same group (Sure Diacerna, Sure Prevent) still share one stock row.

---

## 2026-10-30 · Mimi 1.0: content added from the 10 spec files

- Branch: `feat/mimi1-specs` → `feat/mimi2-core-demo`
- PR: https://github.com/qlinh142/Mimi-Test/pull/1
- Commits: `7153d59` (backend), `e825122` (frontend)

### Per spec file

| Spec | Content | Main location |
|---|---|---|
| 0.1 Product & Inventory | Pack sizes (2 x 900g, combos), standard units g / ml / m / item, FIFO purchase lots, stock per measurement dimension (never adding g to ml), set / increase / decrease / mark_out | `backend/internal/domain/packaging.go`, `lots.go`, `quantity.go`; `internal/item/service.go` |
| 0.2 Taxonomy | 300 product groups, 20 parent groups, vi / en labels, dimensions, units; brand dictionary; `GET /taxonomy` | `backend/internal/taxonomy/` |
| 1.1 Receipt reading | Names normalized once (the AI does not translate names), error codes per spec with `retryable`, errors point to the exact photo to retake, per-photo results cached so retaking one photo does not reread the whole receipt | `internal/receipt/service.go`, `internal/gcp/gemini/reader.go` |
| 6.1 / 7.1 Product names | Brand + name + size, proper capitalization, no marketing words; lines without a group are saved but `needs_review`, not in inventory / predictions | `internal/domain/productname.go` |
| Saving receipts | One transaction: inventory for the receiver, spending for the payer, matched to the right plan, closes / returns items of a shop-for-me run, matches recurring bills (never counted twice) | `internal/gcp/fsstore/save.go` |
| 2.1 Recurring & Forecast | Recurring bills, Paid (adds spending), Skip period, next period created automatically, 30-day `GET /forecast` | `internal/recurring/`, `internal/gcp/fsstore/recurring.go` |
| 3.1 Plans | Multiple plans (`/plans`), `?plan_id=` on every `/plan` route, add items from the taxonomy or by hand, delegated lines are locked | `internal/plan/plans.go`, `internal/gcp/fsstore/plan.go` |
| 4.1 Shop for me | Household: 48-hour invite code, join, leave, remove; send items for a member to buy, cancel, `GET /plan/delegated`. Each member manages their own data | `internal/household/`, `internal/gcp/fsstore/household.go`, `internal/authz/` |
| 8.1 Price history | Normalized unit prices (VND / ml, VND / g...), 90-day window, latest / lowest / average price, basket estimates by store coverage and split-store options | `internal/pricing/` |

### Frontend
- Plans: choose / create plans, add new items, ask a household member to buy, "Asked to buy", estimates from price history.
- Spending book: 30-day forecast, recurring bills.
- Settings: My household (members, invite code, join / leave).
- Item details: remaining lots, price history, Add / Use / Mark out.
- Scan: points to the photo to retake, lines needing a group, picking a receipt for a shop-for-me request.
- Mock (`VITE_API_MODE=mock`) covers all new APIs.

### API, data
- `backend/api/openapi.yaml`: new routes and schemas.
- `backend/firestore.indexes.json`: indexes for `recurring_occurrences`, `shopping_assignments`; TTL for `page_cache`.

### Checks
- `go vet ./...`, `go test ./...` pass, including Firestore emulator tests (personal and shop-for-me receipt saving, recurring bills, household and shop-for-me flows).
- `npm run typecheck`, `npm run build` pass; 4 screens tried in mock mode without errors.
- Fixed 2 tests already broken on the base branch: the `/health` route, and the permission check order when placing an online order.

### Not done / notes
- Not yet run with real Gemini and deployed Firestore; deploy the new indexes before use.
- Permission change: household members now have their own receipts, inventory, plans and spending (previously only the owner).
- `POST /recurring/scan`, `/households/asks` still return 501 as before.
