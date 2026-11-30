# Deploying the Mimi AI demo to `mimi-food-devpost`

Run in Google Cloud Shell (https://shell.cloud.google.com), signed in with the Google account that owns the project.
Never run it against `mimi-1-5` (the older live demo).

## 1. Get the latest code

```bash
cd ~ && [ -d Mimi-Food ] || git clone https://github.com/nangthuvathichinfo-del/Mimi-Food.git
cd ~/Mimi-Food && git checkout main && git pull
```

## 2. Once: enable Firebase AI Logic

1. Open https://console.firebase.google.com/project/mimi-food-devpost/ailogic
2. Click **Get started** and enable the **Vertex AI Gemini API** (Agent Platform Gemini API). The deploy scripts use the
   Vertex AI backend by default; set `AI_BACKEND=googleai` to use the Gemini Developer API instead.

The deploy script also enables the `firebasevertexai.googleapis.com` and `generativelanguage.googleapis.com` APIs.

## 3. Once: the USDA key

Follow [usda-setup.md](usda-setup.md) section 2 (store it in Secret Manager as `usda-fdc-api-key`).
When the secret exists, the deploy script attaches it to `mimi-api`. Never paste the key into chat, GitHub or `.env`.

## 4. Deploy

Project already installed (the usual case):

```bash
bash deploy/redeploy-code.sh mimi-food-devpost
```

First install (or to reset the whole configuration):

```bash
PAYPAL_MODE=fake BRAINTREE_MODE=fake bash deploy/cloudshell-setup.sh mimi-food-devpost
```

## 5. Once: Google sign-in

1. Firebase console → Authentication → Sign-in method → **Add new provider** → **Google** → Enable → Save.
2. APIs & Services → Credentials → **Web client (auto created by Google Service)** → Authorized redirect URIs →
   add `https://mimi-food-devpost.web.app/__/auth/handler` → Save.

## 6. App Check for the web (if not set up yet)

```bash
bash deploy/appcheck.sh mimi-food-devpost
```

Then in Firebase console → App Check → APIs → **Firebase AI Logic**: keep it "Unenforced" while testing and click
"Enforce" only once the app works (Cloud scans still succeed).

## 7. Check in Chrome on a PC

1. Open https://mimi-food-devpost.web.app in **Google Chrome** (not Chromium or Edge).
2. Sign in, tap the scan button → **Mimi Scan Food**, and pick a photo of a meal.
3. On the result screen (S05), "How Mimi analyzed this meal" lists each AI call and where it ran (On-device or Cloud).

### Trying Gemini Nano on the device

- Requirements: a GPU with more than 4 GB of VRAM, or 16 GB of RAM and a CPU with 4+ cores; about 22 GB of free disk.
- Open `chrome://on-device-internals` to see whether Nano has been downloaded.
- If Nano does not accept images: try enabling the Prompt API multimodal flag in `chrome://flags` (search
  "Prompt API") and restart Chrome. Check this on the real machine.
- If the machine cannot run Nano, images go to the Cloud automatically and the demo still covers the whole flow.

## Common problems

| Symptom | Fix |
| --- | --- |
| S05 shows an App Check error | Run step 6, or temporarily set Firebase AI Logic to "Unenforced" |
| S05 says the model or API is not enabled | Redo step 2 |
| No nutrition numbers | Check the `usda-fdc-api-key` secret and rerun step 4 |
| Google sign-in returns to a blank page or fails | Redo step 5 |
