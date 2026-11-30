# Gate 0 · Survey of Mimi and feasibility of Hybrid AI

Date: 2026-11-19 · Code baseline: `1716911` (Mimi 0028)

## 1. What Mimi already has

| Component | Location | Reuse for the contest |
|---|---|---|
| React 19 + Vite PWA, TypeScript | `frontend/` | UI base for the two new features |
| Firebase JS SDK **13.0.0** (already has `firebase/ai` with Hybrid support: `InferenceMode`, `onDeviceParams`, `inferenceSource`, `initializeDeviceModel`) | `frontend/package.json` | No SDK upgrade needed (minimum 12.5.0) |
| Firebase Auth, App Check (reCAPTCHA Enterprise) | `frontend/src/lib/firebase.ts` | App Check is needed for Cloud fallback (AI Logic requires App Check since 2026-11-02) |
| Photo screen: in-page camera, gallery picker, `grabFrame`, image compression | `frontend/src/screens/Scan.tsx`, `frontend/src/lib/image.ts` | Reuse the capture part for **Scan Your Meal** |
| "What should I eat today?" screen (a "Coming soon" page), route `/today`, button on Home | `frontend/src/screens/Stub.tsx` (`TodayMeal`), `Home.tsx:50` | Ready hook for **What Should I Eat Today?** |
| Home inventory (items, quantities, running low) | `frontend/src/api/hooks.ts`, `backend/internal/item`, `home` | Meal ideas from ingredients at home |
| Bilingual vi/en | `frontend/src/i18n/` | Strings for the new screens |
| Mock mode (no backend needed) | `VITE_API_MODE=mock`, `src/api/mock.ts` | Demo and e2e tests without a server |
| Gemini on Vertex AI in the Go backend (receipt reading, prices, delivery, Ask Mimi) | `backend/internal/gcp/gemini` | Kept as is; pre-existing cloud AI, not the Hybrid part |
| Playwright e2e, GitHub Actions CI | `frontend/e2e`, `.github/workflows/ci.yml` | Add tests for the new parts |

## 2. Contest requirements vs architecture

| Requirement | Current state | Work needed |
|---|---|---|
| AI on the device with Gemini Nano through Firebase AI Logic Hybrid | Missing. All AI goes through the backend (Vertex AI) | New module `src/hybrid/hybridModel.ts` calling `getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })` in the browser |
| Prove real ON_DEVICE results | Missing | Check page `ai-check.html` (Gate 1), JSON evidence + offline test |
| Cloud fallback | Cloud Gemini in the backend, but not through AI Logic | `PREFER_ON_DEVICE` with `inCloudParams` through AI Logic on `mimi-food-devpost`; needs AI Logic + App Check |
| Scan Your Meal | Camera/photo exists for receipts | New screens: photo → Gemini Nano (multimodal, JPEG/PNG) → dishes + grams → USDA |
| What Should I Eat Today? | Route and button exist, empty page | Meal ideas from home items + nutrition goals |
| Nutrition from USDA FoodData Central | Missing | Call the FDC API (`/fdc/v1/foods/search`, `/food/{id}`) through the backend to keep the key private; cache by `fdcId` |

## 3. Technical checks (run)

- `firebase@13.0.0` installs; `tsc -b` and `vite build` pass with the new Hybrid module.
- From the SDK source: in `ONLY_ON_DEVICE`, if the device has no model the SDK **throws** and does not fall back to
  the cloud; `PREFER_ON_DEVICE` runs on the device only when `LanguageModel.availability()` is `available` and the
  request is supported (no function calling, images only JPEG/PNG), otherwise it calls the cloud.
- **Key finding:** Chromium (not Google Chrome) ships a fake `LanguageModel`: it reports `available` and then answers
  "On-device model is not available in Chromium, this API is just echoing back the input". The SDK still labels this
  fake answer `inferenceSource = ON_DEVICE`. The Gate 1 page therefore requires **Google Chrome**
  (`userAgentData.brands`) and rejects answers that echo the prompt. Checked on headless Chromium: the page reports
  FAIL as intended.
- A real ON_DEVICE result is impossible on a cloud server: it needs the user's Chrome Desktop.

## 4. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Gemini Nano may not support Vietnamese | The brief targets the US market with an `en-US` UI: prompts and JSON are in English |
| The user's machine lacks hardware / disk space | Cloud fallback; the UI states the inference source |
| On-device images only accept JPEG/PNG, ~9216 token limit | `imagePart()` converts to JPEG and scales the long side to 1024 px |
| App Check is required for AI Logic cloud | Reuse the existing reCAPTCHA Enterprise; debug tokens in development |
| The USDA FDC key must stay on the server | Call through the Go backend (new routes), key in Secret Manager |
| Do not break the `mimi-1-5` demo | Deploy only to `mimi-food-devpost` |
