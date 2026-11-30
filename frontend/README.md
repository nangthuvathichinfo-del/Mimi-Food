# Mimi web (React + Vite, PWA on Firebase Hosting)

Frontend per ADR-003: a static PWA on Firebase Hosting; every call goes through `/api/**` (Hosting rewrite to the Cloud
Run service `mimi-api`), no CORS.

## Hybrid AI (#BuildHybridAI)

- `src/hybrid/hybridModel.ts`: shared Firebase AI Logic layer (`firebase/ai`, `InferenceMode`, Gemini Nano on the device
  + Gemini Cloud fallback, reads `inferenceSource`).
- `src/food/`: Mimi Scan Food and What Should I Eat Today? (`ai/engine.ts` picks the web hybrid engine, the native
  Android bridge `window.mimiNativeAI`, or the labelled mock engine).
- `src/hybrid/receiptHybrid.ts`, `src/hybrid/receiptNano.ts`: Mimi Scan Receipt reading through hybrid inference.
- `ai-check.html` + `src/hybrid/gate1.ts`: on-device check page (`npm run build:gate1`).

## Try it

```bash
npm install
cp .env.example .env      # keep VITE_API_MODE=mock: sample data, no Firebase needed
npm run dev               # http://localhost:5173
```

In mock mode: enter any email, tap "Continue with email", then "Open link (demo)".

With the Go backend locally: `VITE_API_MODE=live`, fill in the Firebase config, run
`firebase emulators:start --only auth,firestore` and `go run ./cmd/mimi serve-api` (port 8080).
Vite proxies `/api` to 8080.

## Mimi Online (PayPal sandbox, pre-existing feature)

Plan → "Let Mimi buy online" → basket at the sandbox store, permission check (ALLOW / ASK / BLOCK)
→ PayPal payment → Orders (simulated delivery) → photo of the delivered goods, confirm quantities → refund if missing.

- With `VITE_PAYPAL_CLIENT_ID` (sandbox): real PayPal Buttons; the backend must run `PAYPAL_MODE=sandbox` with the same
  PayPal app.
- Empty: a simulated button, used with `PAYPAL_MODE=fake` in the backend or with mock mode.

Online purchase permissions are in Settings.

## Spending analytics (AG Studio, pre-existing feature)

Spending book → "Spending analytics" (`/spending/analytics`): dashboards built with AG Studio 3.0 (with the same AG Grid
36.2 as Order history), loaded only when the screen opens. Code in `src/analytics/`:

- `data.ts`: turns receipt history, receipt details (latest 60 receipts), items and the Plan price table into four
  relational tables for Studio (Receipts, Receipt lines, Items, Current prices).
- `report.ts`: a ready-made report with three pages: Overview, Price comparison, Receipts. Users can edit it (Edit
  dashboard), the edited version is remembered on the device, "Reset" clears it.
- `widgets.tsx`: two Mimi widgets, Run-out Radar and Savings, fed through `widgetApi.getData` so they accept filters like
  built-in widgets.
- `theme.ts`: Studio theme in Mimi colors (`styles/tokens.css`).
- `askMimi.ts`, `gemini.ts`: the "Ask Mimi" agent (Studio Agent Framework) with four tools, delegating chart work to
  Studio's built-in widget/page/data agents. Every agent calls Gemini through the server's `POST /api/ai/turn` (no key in
  the browser). In mock mode, `src/api/mockAi.ts` returns sample answers.

AG Studio license: `VITE_AG_STUDIO_LICENSE` (see `.env.example`). Without it only a watermark is shown.

## UI language

English by default (contest build). All strings are in `src/i18n/en.ts` and `src/i18n/vi.ts`; the `Messages` type keeps
both complete. To see Vietnamese add `?ui=vi` to the URL (remembered on the device), back to English with `?ui=en`.
The VI/EN switch on the sign-in screen is the receipt translation language, not the UI language.

## Deploy

```bash
npm run build
firebase deploy --only hosting           # or hosting:channel:deploy pr-123 for a PR
```

`firebase.json` already has: rewrite `/api/**` → Cloud Run `mimi-api` (asia-southeast1), SPA fallback, `immutable` cache
for `/assets/**`, `no-cache` for `index.html` and `sw.js`, security headers.

## Structure

```
src/
  app/          App (routes, sign-in gate), queryClient (IndexedDB cache)
  api/          client (token, App Check, Idempotency-Key, queue), hooks, types, mock
  hybrid/       Firebase AI Logic hybrid layer, receipt hybrid reading, Gate 1 check
  food/         Mimi Scan Food, meal ideas, dish names, device profile
  lib/          firebase, auth (email link + Google redirect), offlineQueue, image (compress, strip EXIF), text
  components/   AppShell (top bar, bottom bar, offline strip, Undo), ItemRow, MimiMark
  screens/      Welcome, Home, FoodScan, Items, ItemDetail, Scan (+ Review), Stub
  styles/       tokens.css, base.css, screens.css, food.css
```

## Conventions

- The client never calculates money or day counts. Every number comes from the API; the client only formats it.
- Color always comes with text. `#FF8A3D` is only for borders and focus rings; orange text uses `--st-soon` (#B4530A)
  for enough contrast.
- Inputs at least 16px (no iOS zoom), touch targets at least 48px.
- The service worker only caches the app shell; API data lives in the TanStack Query cache (IndexedDB), cleared on
  sign-out and when data is deleted.
- Light writes (edit stock, tick the basket) queue while offline and flush when the app opens or the network returns.
  Saving a receipt is always sent directly, with `receipt_id` as the idempotency key.
- Types in `src/api/types.ts` are hand-written; with `api/openapi.yaml` run `npm run gen:api`.
