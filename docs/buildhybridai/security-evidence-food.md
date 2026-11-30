# Mimi Food (Mimi AI) — Security & Production Checklist evidence (2026-11-23, updated 25/11 and 29/11)

Scope: the Mimi Food part of the #BuildHybridAI entry (web + Android), first reviewed on branch
`claude/project-thread-4y66r8` (PR #5), commit 24fd2a8. Payments (PayPal/Braintree, items 11–13 and tests 3, 4, 5, 8)
belong to the original Mimi; the demo runs `PAYPAL_MODE=fake`.

Legend: ✅ in place with evidence · 🔧 fixed in that change · ⚠️ user action needed · ⏳ after the contest.

## P0

| Item | Status | Evidence |
|---|---|---|
| No secrets on the client | ✅ | The USDA key lives only in Secret Manager `usda-fdc-api-key` and is sent in the `X-Api-Key` header from the backend (`nutrition/fdc.go`); the URL is not logged. The build bundle has no key other than the Firebase web API key (public by design, protected by App Check). `google-services.json` and `.env` are not in git (only `.env.example`). |
| Per-resource authorization (IDOR) | ✅ + 🔧 test | Every `/food/*` route takes the uid from the token; data lives under `users/{uid}/...`; the id in the URL is only a child key. New test `TestFoodDevicesScopedToCaller`: B cannot read or overwrite A's device even with the right id; no token → 401. |
| Firestore deny by default | ✅ | `backend/firestore.rules`: `allow read, write: if false` for every document; clients only go through the API. |
| Logs without tokens / sensitive data | ✅ | HTTP logs record only route, status and duration; no Authorization header. USDA errors map to stable codes without the URL (`TestNutritionUpstreamErrorsHideDetails`). Meal photos do not go to the server: Nano processes them on the device, the Cloud receives them through Firebase AI Logic; EXIF/GPS is stripped before sending. |
| AI cost: quota, payload/token limits, rate limits, budget alert | 🔧 + ⚠️ | 🔧 Gemini Cloud `maxOutputTokens` 2048; images scaled to at most 1024 px. 🔧 USDA lookups limited to 120/min/user (`TestNutritionLookupsRateLimited`), writes 60/min/user (existing). ✅ App Check enforced on AI Logic: only the real app can call Gemini. ✅ **Budget alert** in place: "Firebase Project mimi-food-devpost", monthly, 1,000,000 VND, alerts at 50% / 90% / 100% (screenshot of 25/11 kept in the team's project files). ✅ The **per-user quota** of Firebase AI Logic cannot be adjusted on this project (25/11: every quota row of `firebasevertexai.googleapis.com` is Adjustable = No). Replaced by: App Check enforced, `maxOutputTokens` 2048, images ≤ 1024 px, the Android bridge only for Mimi pages, and the budget alert. Spend cap: not enabled before 1/12 so the demo cannot stop mid-judging. |
| Android AI bridge only for Mimi pages (25/11) | 🔧 | Before, the WebView did not block navigation: a store link (Channel3, Calendar) opened the external page inside the WebView, which could call `MimiAndroid.run` → Gemini with the app's App Check (AI cost, least-privilege violation). Now: external links open in the system browser (`shouldOverrideUrlLoading`), the shim is installed only for Mimi origins, and `NativeBridge.run` re-checks the current page origin before running (a blocked call logs `bridge_blocked`, origin only). JVM test `OriginsTest` (lookalike domains, `@`, http, file:, javascript:, data:). `DiagnosticsActivity` is no longer exported. |
| Upload limits before the AI step | 🔧 | Blocks wrong file types (MIME allowlist), files over 15 MB, and now checks **magic bytes** (JPEG/PNG/WebP/HEIC), so renamed files are blocked. Images are redrawn through a canvas (EXIF removed, pixels only). e2e test: a `fake.jpg` containing `<script>` is rejected. |

## Payments (original Mimi, demo `PAYPAL_MODE=fake`) — reviewed 25/11

| Item | Status | Evidence |
|---|---|---|
| Signed webhooks | ✅ | Braintree: HMAC-SHA1 against Mimi's public key, payload ≤ 64 KB. `TestCardWebhook`: wrong signature / other public key rejected; late old messages do not overwrite state; unknown kinds ignored. `TestParseWebhook`. |
| Idempotency | ✅ | `TestOnlineFlow`: a second capture returns the first capture, money is taken once; refunds above the paid amount are rejected. `TestIdempotency`: the same `Idempotency-Key` applies once, a different body is rejected, keys are per user. `TestFakeIsStatelessAndIdempotent`. |
| User approval before paying | ✅ | `TestCheckoutGuards`: no `approve` → `approval_required`; no role → 403; ids like `../x` → 404. |
| Server computes the amount | 🔧 | Checkout does not accept `amount` from the client; prices come from the server price table. Items using an "old receipt price" are now looked up by the server on the user's own saved receipts (`Service.WithReceiptPrices`, `fsstore.Store.Prices`); the client's `price_vnd` is only a reference for the price guard. No matching receipt → the choice is dropped. Test `TestDemoShopBasket`: editing the bread price down to 1,000 VND still charges 50,000 VND and asks again; other people cannot use the owner's receipts. |

Rerun: `cd backend && go test ./...` — all packages passed on 25/11 (branch `claude/project-thread-f1szpk`).

## Section 4 acceptance tests (the parts that apply to Food)

| Test | Result |
|---|---|
| 1. Change an ID to see someone else's data | Pass — `TestFoodDevicesScopedToCaller` |
| 6. Wrong type / fake MIME / oversized file | Pass — e2e `food.spec.ts` (fake.jpg, a.txt); over 15 MB blocked by `MAX_BYTES` |
| 7. Repeated calls → rate limit | Pass for USDA and writes (`TestNutritionLookupsRateLimited`, `TestAllowWriteSharedAcrossInstances`). Gemini: relies on App Check + token caps + budget alert (per-user quota not adjustable). |
| 9. Bundle and logs without secrets | Pass on the local build (scanned for `AIza…`, `X-Api-Key`). Rescan the deployed build. |
| 3. Change the amount at checkout | Pass — `TestCheckoutGuards`, `TestDemoShopBasket` (tampered receipt price) |
| 4. Capture/refund/webhook sent twice | Pass — `TestOnlineFlow`, `TestIdempotency`, `TestCardWebhook` |
| 5. Webhook without a valid signature | Pass — `TestCardWebhook` |
| 8. Prompt injection asking to pay | Pass by design — Food AI only returns meal JSON and has no payment tool; checkout requires the user's `approve`. External pages can no longer reach the Android AI bridge. |
| 2, 10 | Not part of Food, or ⏳ (backup) |

## User actions (Google Cloud console, project mimi-food-devpost)

1. ✅ (in place, 25/11) **Budget alert:** Billing → Budgets & alerts → Create budget, scope project mimi-food-devpost,
   alerts at 50% / 90% / 100%. Note: this is an alert, it does not stop spending.
2. ❌ (not adjustable, see P0 table) **Per-user Gemini quota:** IAM & Admin → Quotas, filter "Firebase AI Logic"
   (firebasevertexai.googleapis.com), lower "requests per minute per user".

## Contest deadline trade-offs (deferred until after 1/12)

- **Server-side per-user daily AI quota:** Gemini is called straight from the app through Firebase AI Logic (that is the
  contest requirement: hybrid Nano + Cloud), so a daily limit cannot be enforced in the backend without changing the
  architecture. Today: App Check + token caps + budget alert.
- **Firestore backup + restore test**, CI security scanning, audit log: P1, no impact on the demo.
- **Android uses the App Check debug provider:** valid for the contest build; a real release must switch to Play Integrity.
- ~~Android still uses the Gemini Developer API~~ → **done 25/11** (build 0.3): Android calls the Cloud through Vertex AI
  like the web. No secret/permission/data change; still behind App Check; cost billed to mimi-food-devpost (budget alert).

## App Check for judges (Android, open question of 25/11)

The APK uses the App Check **debug provider**: each device generates its own debug token, which must be added by hand
in the Firebase console before Cloud calls work. Judges' phones can therefore run Gemini Nano (if supported) while the
Cloud is blocked. Play Integrity does not help, because an APK installed outside the Play Store is not recognized by
Play. Options: (a) judges send their debug token and we add it; (b) ship one shared debug token in the APK (the rules
allow debug tokens; risk: anyone unpacking the APK can call Gemini on the project's credit until the token is removed,
mitigated by the budget alert and removing the token after 16/12); (c) keep Cloud on the APK for the demo video only, and
judges test the Cloud on the web app.

**Chosen 30/11: (d) Cloud through the web app.** The APK loads the live web app, which already has App Check with
reCAPTCHA Enterprise. When a native call fails (Cloud rejected by App Check) and the phone is online,
`frontend/src/food/ai/nativeEngine.ts` asks Gemini Cloud through the web Firebase AI Logic SDK instead; S05 records the
failed native call. Nano still runs natively. No shared token, App Check enforcement stays on, no new APK. Bills already
fell back to the server path (`POST /receipts/read`, App Check verified by the backend). Test:
`frontend/e2e/nativefallback.spec.ts`. Note (c) stays in the judge guide as a safety net.

## Native Google sign-in in the APK (25/11)

- The Google ID token is only returned to pages from an allowed origin (`Origins.isAllowed` re-checked in
  `NativeBridge.googleSignIn`), never logged or stored on the device; the web app immediately exchanges it for a Firebase
  session with `signInWithCredential`.
- Backend unchanged: it still verifies the Firebase ID token and checks permission per resource (the IDOR test above
  still applies).
- Re-authentication for sensitive actions (deleting the account) uses `reauthenticateWithCredential` with a fresh token,
  so `auth_time` stays fresh.

## Shared tester account for judges (27/11)

- The team chose **one shared account** for judges (instead of judges signing in with their own Google account).
  How: enable the **Email/Password** provider in Firebase Auth (mimi-food-devpost) and create one user in the console.
  The welcome screen has a small "Judge / tester sign-in" link → email + password form (`signInWithEmailAndPassword`).
- Least privilege: it is a normal user, owner of its own data only; no admin rights, cannot read other users' data
  (the backend still checks every resource; the IDOR test above still applies).
- The shared account cannot be deleted: the backend reads `PROTECTED_UIDS` (uids, not secret) and `DELETE /me` returns
  403 `forbidden` for them — `TestDeleteMeProtectedAccount`.
- Payments on mimi-food-devpost are fake (`PAYPAL_MODE=fake`); AI cost is limited by App Check + per-user rate limits +
  the budget alert. The shared account shares one per-uid limit.
- The password is only in the Devpost "Testing instructions" field (visible to judges), never in the repository. Brute
  force: Firebase blocks it (`auth/too-many-requests`).
- After 16/12: delete this user in the console (or change the password) and disable Email/Password if unused.

## Hybrid receipt scan (29/11, `RECEIPT_NANO` switch)

- Receipt photos are read through Firebase AI Logic hybrid inference (Nano on Chrome and in the Android app, the SDK
  switches to Gemini Cloud), like the meal scan. Cloud through the SDK: `maxOutputTokens` 8192 (up to 80 lines per
  photo), images ≤ 1536 px, at most 3 photos per receipt, App Check enforced.
- ⚠️ The server limit of 20 receipts/day/user only applies to the grouping step (`POST /receipts/read-text`), not to the
  Cloud reading call through the SDK. Same risk level as the meal scan; same compensating controls as the AI cost row
  of the P0 table (App Check, token cap, budget alert).
- `POST /receipts/read-text`: private route (auth + App Check + receipt write permission), body ≤ 128 KB; text from the
  device is validated like user input (3 pages, 80 lines/page, 150 lines, names ≤ 120 characters, amounts are numbers,
  quantities 0–10,000) before any quota is spent or the Cloud is called (`TestReadText`). The Cloud grouping step never
  receives amounts; money, quantities and printed names always come from the device reading. `read_by` is only a
  display label; unknown values count as cloud.
- Logs never record item names or amounts (only page count, line count, duration, error code).
