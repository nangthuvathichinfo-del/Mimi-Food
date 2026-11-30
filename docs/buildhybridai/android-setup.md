# Mimi AI for Android · setup and install

App code: [`android/`](../../android). The Android app runs the Mimi web app itself (the same screens) and plugs native
AI (Gemini Nano + Cloud through Firebase AI Logic) into Mimi Scan Food and Mimi Scan Receipt. The APK is built by
GitHub Actions (workflow **Android**).

## For judges

1. On an Android phone (Android 8.0 or later), download the APK from the
   [latest release](https://github.com/nangthuvathichinfo-del/Mimi-Food/releases/latest)
   (file `mimi-food-android-v0.7.apk` or newer).
2. Open the file and allow installing from your browser if asked. On Samsung phones, if the install is blocked, turn off
   **Settings > Security and privacy > Auto Blocker** while installing.
3. Open **Mimi AI**, tap **Judge / tester sign-in** and enter the tester account from the Devpost testing instructions.
4. Tap **Mimi AI Scan**, then **Mimi Scan Food** (photo of a meal) or **Mimi Scan Receipt** (photo of a receipt).
5. The result shows where the image was analyzed: **On-device** (Gemini Nano) or **Cloud** (Gemini).
6. Tap **What to eat today?** for meal ideas with USDA nutrition facts.

On-device needs a phone with Gemini Nano on AICore (for example Google Pixel 9 or 10, Samsung Galaxy S24 or S25, with
the latest system updates). Other phones and emulators have no Gemini Nano; analysis then runs in the Cloud.
Optional: long-press the app icon → **AI Diagnostics** to see the Gemini Nano status, download the model, switch between
Prefer on-device / Device only / Cloud only, and view the log (no photo content is logged).

The rest of this page is for the team (building and releasing the app).

## 1. Devices

Gemini Nano through the ML Kit Prompt API is only available on the devices listed at
<https://developers.google.com/ml-kit/genai#prompt-device> (for example Pixel 9/10, Galaxy S25/S26, Xiaomi 15,
OnePlus 13…). Emulators have no Nano. Unsupported devices still run the app in Cloud mode.

## 2. Firebase console (project `mimi-food-devpost`, never `mimi-1-5`)

1. Project settings → **Add app → Android**, package name **`app.mimi.food`**, nickname "Mimi AI Android".
   SHA-1 (the fixed debug signing key in the repository, `android/app/debug.keystore`, not a secret):
   `47:8E:54:72:44:D8:01:5C:24:32:F0:41:BB:1C:14:EF:59:C0:ED:48`
2. Download **google-services.json**.
3. GitHub repository → Settings → Secrets and variables → Actions → **New repository secret**:
   name `GOOGLE_SERVICES_JSON`, value = the whole file content. (Never commit this file.)
4. Firebase AI Logic: the **Vertex AI Gemini API** (new name: Agent Platform Gemini API) is enabled (since 23/11 for the
   web). From build 0.3 the Android app also calls the Cloud through Vertex AI (location `global`), billed to Google
   Cloud. To go back to the Gemini Developer API, build with the environment variable `MIMI_AI_BACKEND=googleai`.
   AI Diagnostics shows a "Cloud backend" line so you can see which one an APK uses.
5. App Check → Apps → the Android app → register the **Play Integrity** provider with SHA-256
   `32:67:4A:2D:76:6E:EC:8C:50:88:1D:45:D2:5C:CB:88:5B:59:04:12:F6:13:E6:C5:8F:5F:EC:0E:55:59:EB:13`
   (the contest build uses a debug token, which the rules allow). After the first install: run one Mimi Scan Food in
   Cloud mode → long-press the app icon → AI Diagnostics → **Copy token** → App Check → Android app → ⋮ →
   **Manage debug tokens** → Add.

## 3. Get and install a development APK

1. GitHub → **Actions** tab → workflow **Android** → latest green run → **Artifacts** → `mimi-food-apk`.
2. Unzip and copy `app-debug.apk` to the phone, open it to install (allow "install unknown apps").
3. Later builds install over the previous one (same debug signing key) and keep the App Check token.

## 4. Prepare Gemini Nano on the device

Long-press the app icon → **AI Diagnostics** → **Check**. `DOWNLOADABLE` → tap **Download Nano** (Wi-Fi, can take a few
minutes; managed by AICore). `AVAILABLE` means ready. `UNAVAILABLE` = the device is not supported.

## 5. Stage 5 test (the most important checkpoint)

AI Diagnostics → **Device only** → turn on **Airplane mode** → open Mimi → Scan → Mimi Scan Food → take a photo of a
meal. Passes when the "How Mimi analyzed this meal" card on the result screen shows the Image analysis step as **Local**.
Record the screen as evidence; AI Diagnostics → **Copy log**.

## 6. Publishing the APK for judges

Artifacts in the Actions tab require a GitHub sign-in and expire after 30 days, so the judge build is published on the
**Releases** page (public download):

1. After the PR is merged into `main`: GitHub → **Releases** → **Draft a new release** → in *Choose a tag* type
   `android-vX.Y` → **Create new tag on publish**, target `main` → **Publish release**.
   (Or from a machine with git: `git tag android-vX.Y && git push origin android-vX.Y`.)
2. The **Android** workflow builds and attaches `mimi-food-android-vX.Y.apk` + a `.sha256` file to that release
   (about 3 minutes), also when the release was created with the GitHub button.
3. Link for the Devpost submission: `https://github.com/nangthuvathichinfo-del/Mimi-Food/releases/latest`.

Note: how judges pass App Check (so the Cloud works on their phones) is discussed in "App Check for judges" in
[`security-evidence-food.md`](security-evidence-food.md).

## 7. The APK uses live data (from build 0.3)

The APK opens the live web app `https://mimi-food-devpost.web.app` (change with the repository variable `MIMI_WEB_URL`;
the value `bundled` = the old sample-data build). Google blocks OAuth sign-in inside a WebView, so the "Sign in with
Google" button in the app calls Android's Credential Manager (account picker), gets a Google ID token, and the web app
signs in to Firebase with `signInWithCredential`. Email-link sign-in does not work inside the app (the link opens in the
browser); judges use **Judge / tester sign-in**.

One-time manual steps:
1. Firebase console → Project settings → Your apps → Android app `app.mimi.food` → **Add fingerprint** → paste SHA-1
   `47:8E:54:72:44:D8:01:5C:24:32:F0:41:BB:1C:14:EF:59:C0:ED:48` → Save. Without it the account picker fails.
2. Download google-services.json again after adding the SHA-1 and update the `GOOGLE_SERVICES_JSON` secret (the new
   file has the Android OAuth client).
3. Redeploy the web app (Cloud Shell): `cd ~/Mimi-Food && git checkout main && git pull && bash deploy/redeploy-code.sh mimi-food-devpost`
   so the web app knows to use native sign-in inside the app.
