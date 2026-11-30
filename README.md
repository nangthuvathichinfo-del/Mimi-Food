# Mimi AI — hybrid AI for what your family eats and buys

Mimi AI is a household assistant that looks at a photo and does the boring part for you.

- **Mimi Scan Food:** take a photo of a meal. Mimi lists the dish and the visible ingredients, lets you
  correct them, and calculates calories, protein, carbs and fat from **USDA FoodData Central**.
- **Mimi Scan Receipt:** take a photo of a paper receipt. Mimi reads every line (name, quantity, amount),
  sorts the items into categories and saves them to the family's spending book.
- **What should I eat today?:** meal ideas based on the user's goals and food history, each with USDA nutrition facts.

The AI runs **on the device first** (Gemini Nano) and **falls back to the cloud** (Gemini) only when it has to,
through **Firebase AI Logic hybrid inference**, on the **web (Google Chrome)** and in the **Android app**.

| | |
|---|---|
| **Built for** | #BuildHybridAI 2026 (Firebase AI Logic hybrid inference) |
| **Platforms** | Web (Google Chrome, Gemini Nano via Firebase AI Logic) and Android (Gemini Nano on AICore via Firebase AI Logic) |
| **Try it (web)** | https://mimi-food-devpost.web.app |
| **Try it (Android APK)** | [Latest release](https://github.com/nangthuvathichinfo-del/Mimi-Food/releases/latest) |
| **Judges** | See [For judges](#for-judges) |
| **License** | MIT (see [LICENSE](LICENSE)) |
| **Team** | SMARTLIFE LAB |

## Why hybrid matters for Mimi

- **Private by default.** A meal photo or a receipt is personal. When Gemini Nano is available, the image is
  analyzed on the user's own device and the photo does not leave it for that step.
- **Fast and works with a weak connection.** On-device answers do not wait for the network. Ingredient-name
  cleanup can run on Nano when the device is offline.
- **Lower cost per scan.** Every scan Nano handles is a cloud call the family (and we) do not pay for.
- **Always works.** No Nano, an unsupported browser, an older phone, or a result Nano is unsure of: Mimi switches to
  Gemini in the cloud automatically, and the user still gets an answer.
- **Honest.** Every result shows where it was produced, **On-device (Gemini Nano)** or **Cloud (Gemini)**, read from
  the SDK's `inferenceSource`. Mimi never labels a cloud answer as on-device.

## How Mimi uses Firebase AI Logic

Firebase AI Logic is imported and called at runtime on both platforms:

| Platform | SDK | Where in the code |
|---|---|---|
| Web | `firebase` JS SDK 13 (`firebase/ai`, `getGenerativeModel` with `InferenceMode`) | [`frontend/src/hybrid/hybridModel.ts`](frontend/src/hybrid/hybridModel.ts), [`frontend/src/food/ai/webHybridEngine.ts`](frontend/src/food/ai/webHybridEngine.ts), [`frontend/src/hybrid/receiptHybrid.ts`](frontend/src/hybrid/receiptHybrid.ts), [`frontend/src/hybrid/receiptNano.ts`](frontend/src/hybrid/receiptNano.ts) |
| Android | `com.google.firebase:firebase-ai` 18.2.0 + `firebase-ai-ondevice` 16.0.0-beta08 (Gemini Nano on AICore), `@Generable` structured output | [`android/app/src/main/java/app/mimi/food/ai/HybridFoodEngine.kt`](android/app/src/main/java/app/mimi/food/ai/HybridFoodEngine.kt), [`ReceiptReader.kt`](android/app/src/main/java/app/mimi/food/ai/ReceiptReader.kt), [`FoodResult.kt`](android/app/src/main/java/app/mimi/food/ai/FoodResult.kt) |

App Check protects every cloud call (reCAPTCHA Enterprise on the web, the debug provider in the contest APK, which
the rules allow). Cloud Gemini runs on the Vertex AI backend of Firebase AI Logic. On a phone whose App Check debug
token is not registered (for example a judge's phone), the app's native Cloud call is rejected; the app then asks
Gemini Cloud through the web app's own Firebase AI Logic (reCAPTCHA Enterprise App Check), so Mimi Scan Food still
works. Gemini Nano still runs natively on the phone. See [`frontend/src/food/ai/nativeEngine.ts`](frontend/src/food/ai/nativeEngine.ts).

### Mimi Scan Food: the hybrid flow

```
photo ──► Is Gemini Nano available on this device?
           │
           ├─ yes ─► Gemini Nano (PREFER_ON_DEVICE) ─► result usable? ─ yes ─► On-device result
           │                         │                      │
           │                     error / timeout            no (not sure)
           │                         ▼                      ▼
           │                Gemini Cloud: fresh       Gemini Cloud checks
           │                    analysis              Nano's draft (web)
           │
           └─ no ──► Gemini Cloud (ONLY_IN_CLOUD) ─────────────────────────► Cloud result

result ─► user confirms or edits ingredients and grams ─► USDA FoodData Central (server) ─► nutrition
```

- **One contract for Nano and Cloud.** Both return the same `FoodResult` JSON (dish name, up to 3 alternatives,
  visible ingredients, portion size, needs-confirmation). Nutrition is never invented by the model: it is
  calculated in code from USDA data. Details: [`docs/buildhybridai/food-result-v1.md`](docs/buildhybridai/food-result-v1.md).
- **Quality fallback.** Mimi checks Nano's answer (on-device error or timeout, unknown dish, no ingredients, not food,
  needs confirmation).
  If it is not usable, Gemini Cloud takes over, and the result card shows both attempts.
- **Device profile.** Mimi remembers per device whether Gemini Nano works there, preloads the model when the scan
  screen opens, and re-checks after a new device or a reinstall.
- **Ingredient names.** A short text step turns names into USDA search terms. On the web it runs in the Cloud when
  online and on Nano when offline.

### Mimi Scan Receipt: the same hybrid mechanism

- The **AI part** (reading the photo into lines: printed name, quantity, unit, amount) runs Nano first through
  Firebase AI Logic, with Gemini Cloud as fallback, on Chrome and in the Android app. Other browsers use the Cloud
  through the same SDK.
- The **non-AI part** stays on the server: input validation, item grouping, currency conversion, merging and saving.
  The server treats text from the device like user input (page, line and length limits, numbers checked).
- If a receipt is longer than Nano's output limit, Mimi keeps the lines Nano already read and asks the user to scan
  the rest, instead of silently dropping items.
- The review screen says **Read on device (Gemini Nano)** or **Read by Gemini Cloud**.

### Android app

The Android app (`android/`, package `app.mimi.food`) runs the same Mimi web screens in a WebView and plugs the
native Firebase AI Logic Android SDK in through a JavaScript bridge (`window.mimiNativeAI`,
[`NativeBridge.kt`](android/app/src/main/java/app/mimi/food/web/NativeBridge.kt)). So the user gets one design
everywhere, and on Android the image is analyzed by Gemini Nano on AICore. The bridge only answers Mimi's own pages
([`Origins.kt`](android/app/src/main/java/app/mimi/food/web/Origins.kt)). A long press on the app icon opens
**AI Diagnostics** (Nano status, download, test modes, logs without photo content).

## Other technology

- **Frontend:** React 19, TypeScript, Vite, installable PWA.
- **Backend:** Go on Cloud Run (USDA FoodData Central proxy and nutrition calculator, receipt processing, user data).
  The USDA key stays in Secret Manager and never reaches the browser.
- **Firebase and Google Cloud:** Firebase AI Logic, App Check, Firebase Auth, Firestore, Firebase Hosting, Cloud Run,
  Secret Manager.
- **Data:** USDA FoodData Central (nutrition) and FNDDS 2021–2023 (dish-name suggestions).

## For judges

Free and unrestricted for testing until the end of judging (Dec 16, 2026). No real payments.
The shared tester account (email and password) is in the **testing instructions on the Devpost submission**.

**Web (Google Chrome):**

1. Open https://mimi-food-devpost.web.app in Google Chrome.
2. On the welcome screen, tap **Judge / tester sign-in** and enter the tester account.
3. Tap **Mimi AI Scan** → **Mimi Scan Food**, then take or upload a photo of a meal.
4. The result shows where the image was analyzed: **On-device** (Gemini Nano) or **Cloud** (Gemini).
5. Try **Mimi Scan Receipt** with a photo of a receipt, and **What to eat today?** for meal ideas.

To see **On-device** on the web you need Google Chrome 138 or later on a desktop or laptop (Windows 10/11, macOS 13+,
Linux or Chromebook Plus), at least 22 GB of free disk space, and either a GPU with more than 4 GB of VRAM or 16 GB of
RAM with 4+ CPU cores. The first run downloads the model and can take a few minutes. Any other browser works too, and
the analysis then runs in the Cloud.

**Android:**

1. On an Android phone (Android 8.0 or later), download the APK from the
   [latest release](https://github.com/nangthuvathichinfo-del/Mimi-Food/releases/latest).
2. Open the file and allow installing from your browser if asked. On Samsung phones, if the install is blocked,
   turn off **Settings > Security and privacy > Auto Blocker** while installing.
3. Open **Mimi AI**, tap **Judge / tester sign-in** and enter the tester account.
4. Tap **Mimi AI Scan**, then scan a meal or a receipt. The result shows **On-device** or **Cloud**.

On-device on Android needs a phone with Gemini Nano on AICore (for example Google Pixel 9 or 10, Samsung Galaxy S24
or S25, with the latest system updates). More detail: [`docs/buildhybridai/android-setup.md`](docs/buildhybridai/android-setup.md#for-judges).

> **Expected on the Android APK, not an error: App Check note.** The APK is installed outside Google Play, so Google
> can't verify the app for its own Cloud calls on your phone (Firebase App Check: Play Integrity only works for apps
> from Google Play, and the contest build uses a debug token that is registered per device). Gemini Nano on the phone is
> not affected. When the app's own Cloud call is rejected, Mimi AI automatically uses Gemini Cloud through the web app
> (App Check with reCAPTCHA Enterprise), so you still get a result, a few seconds later. While this happens the app
> shows a short "Heads-up, not an error" note, and the analysis details list that step as *skipped* with the reason.
> Cloud on the web app is never affected.

## Pre-existing code and what we built during the contest

Mimi existed before the hackathon: it is our household shopping assistant (receipt reading with Gemini on the
server, shopping plans, price lookup, spending book, sandbox payments), originally built for an earlier
competition. Everything up to commit **`1716911`** (main on 2026-11-19) is **pre-existing code**.

Built during the #BuildHybridAI submission period (after `1716911`, see
[`docs/buildhybridai/CONTEST-LOG.md`](docs/buildhybridai/CONTEST-LOG.md) and `git diff 1716911..main --stat`):

- The Firebase AI Logic hybrid layer for the web (`frontend/src/hybrid/`) and an on-device check page
  (`frontend/ai-check.html`) that rejects fake on-device results.
- **Mimi Scan Food** end to end (`frontend/src/food/`, `frontend/src/screens/FoodScan.tsx`): photo, review, result,
  food history, correct/edit feedback, friendly errors and manual entry, device profile for Gemini Nano.
- **What should I eat today?** with USDA nutrition.
- The **USDA FoodData Central** proxy and nutrition calculator (`backend/internal/nutrition/`).
- Dish-name rules and suggestions from FNDDS 2021–2023.
- **Mimi Scan Receipt** moved to hybrid inference: Nano reads the receipt on the device, the cloud is the fallback
  (`frontend/src/hybrid/receiptHybrid.ts`, `receiptNano.ts`, `backend/internal/receipt/text.go`).
- The whole **Android app** (`android/`): Firebase AI Logic Android with Gemini Nano on AICore, native bridge,
  native Google sign-in, AI Diagnostics, CI that publishes the APK to GitHub Releases.
- A judge sign-in, security hardening (rate limits, upload checks, token caps, bridge origin checks) and the
  Mimi AI branding.

Older features (shopping plans, online prices, payments, spending analytics) are kept as they were and are not
part of this entry.

## Repository layout

```
frontend/   React web app; hybrid AI in src/hybrid/ and src/food/ (see frontend/README.md)
android/    Android app: WebView + Firebase AI Logic Android (Gemini Nano on AICore)
backend/    Go API, worker and jobs (see backend/README.md)
deploy/     Setup and redeploy scripts for Google Cloud Shell
docs/       docs/buildhybridai/ = contest documentation
```

## Run it locally

**Requirements:** Node.js 22+, Go 1.26+. Android: JDK 17 and the Android SDK (or use the CI build below).

Web app with built-in sample data (no backend or keys needed; the AI step is a labelled demo, never shown as on-device):

```bash
cd frontend
npm ci
cp .env.example .env   # VITE_API_MODE=mock
npm run dev            # http://localhost:5173
```

In mock mode, enter any email, tap "Continue with email", then "Open link (demo)".

Web app with real Firebase AI Logic: set `VITE_API_MODE=live` and the `VITE_FIREBASE_*` and
`VITE_RECAPTCHA_ENTERPRISE_KEY` values from your own Firebase project in `.env` (Firebase AI Logic and App Check
enabled), then `npm run dev`. Open it in Google Chrome to get Gemini Nano.

Backend:

```bash
cd backend
make tidy
make test
make emulators   # in another terminal: Firestore and Auth emulators
make run-api
```

The USDA key is read from `USDA_FDC_API_KEY` (in production from Secret Manager).

Android: add your own `android/app/google-services.json` (not committed) and run
`cd android && ./gradlew assembleDebug`. The GitHub Actions workflow **Android** builds the APK and attaches it to
a release for every `android-v*` tag. Setup steps: [`docs/buildhybridai/android-setup.md`](docs/buildhybridai/android-setup.md).

## Deploy to Google Cloud

From Google Cloud Shell:

```bash
bash deploy/cloudshell-setup.sh <project-id>   # first time
bash deploy/redeploy-code.sh <project-id>      # later updates
```

Step-by-step guide: [`docs/buildhybridai/deploy-demo.md`](docs/buildhybridai/deploy-demo.md).
Secrets (USDA key and others) are read from Secret Manager; nothing secret is stored in this repository.

## Tests

```bash
(cd backend && go test ./...)
(cd frontend && npm run build && npm run test:e2e)
```

CI runs the backend tests, Firestore emulator tests, the frontend build, a secret scan and the Android unit tests on
every push and pull request.

## Team

**SMARTLIFE LAB**

- **Lien Pham:** Founder, Product Lead
- **Quang Linh:** Engineer and Video
