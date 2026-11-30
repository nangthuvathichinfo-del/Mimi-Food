/**
 * Engine cho app native (Android: Gemini Nano qua Firebase AI Logic; iOS sau này: Apple Foundation Models).
 * The native app installs window.mimiNativeAI.run(task, payloadJson) and returns a JSON StepResult. The native side records
 * execution from the source the SDK reports (response.inferenceSource).
 *
 * Cloud fallback through the web (30/11): the contest APK uses the App Check debug provider, so on devices whose debug
 * token is not registered (judges' phones) every native Gemini Cloud call is rejected by Firebase. When the native call fails
 * while online, the engine calls Gemini Cloud with the page's own Firebase AI Logic for web (App Check reCAPTCHA
 * Enterprise, as on the web build). Nano on the device still runs natively; App Check stays enforced, no shared token.
 * Every call is recorded on S05 (earlierSteps) so the path is visible.
 */
import type { InferenceStep } from "../types";
import type { FoodAIEngine, MealAnalysis, Normalized, StepResult } from "./engine";
import { StepError } from "./webHybridEngine";

async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

type Bridge = { run(task: string, payload: string): Promise<string>; nanoStatus?: () => Promise<string> };

/**
 * Web-side wait limit for each native call (30/11: network off on a Samsung, the analysis screen spun for 4 minutes).
 * The app limits each call to 45 seconds, but an SDK call without network can hang without being cancellable.
 * Image: Nano (45 s) + Cloud (45 s) in the app, plus a small margin.
 */
export const NATIVE_TIMEOUT_MS: Record<InferenceStep["task"], number> = {
  "image-analysis": 95_000, "ingredient-normalization": 50_000, "dish-pick": 25_000, "meal-suggestion": 50_000,
};
/** Offline and no Gemini Nano ready on the device: report right away, do not call the app. */
export const OFFLINE_NO_NANO = "You're offline, and this phone can't analyze the photo on its own (Gemini Nano isn't ready). Connect to the internet and try again.";

function timeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`The app's AI took too long to answer (over ${Math.round(ms / 1000)} s).`)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
/** Cloud fallback engine (live build: webHybridEngine; test build: mockEngine). */
export type CloudFallback = () => Promise<FoodAIEngine>;

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

/** Error caused by App Check (APK installed outside Google Play, device debug token not registered), not by the photo or the model. */
export function isAppCheckError(msg: string): boolean {
  const m = msg.toLowerCase();
  return /app.?check|attestation|unauthenticated|permission_denied|\b40[13]\b/.test(m);
}

/** The page (S03) listens for this event to tell the user right away that this is normal, not an error. */
export const APP_CHECK_FALLBACK_EVENT = "mimi:appcheck-fallback";
/** S05 step recording the switch to web Cloud because of App Check (S04 shows a one-line explanation). */
export const isAppCheckFallbackStep = (s: InferenceStep) => s.status === "skipped" && s.provider === APP_PROVIDER;
const APP_PROVIDER = "Firebase AI Logic · Android app";

/** Known App Check case: record "skipped" with a short explanation for the S05 viewer, not as an error. */
function nativeFailed(task: InferenceStep["task"], ms: number, e: unknown): InferenceStep {
  const raw = e instanceof Error ? e.message : String(e);
  const appCheck = isAppCheckError(raw);
  if (appCheck && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(APP_CHECK_FALLBACK_EVENT));
  return {
    task,
    provider: APP_PROVIDER,
    model: "Gemini Cloud from the Android app",
    execution: "unknown",
    durationMs: ms,
    status: appCheck ? "skipped" : "error",
    error: appCheck
      ? "This APK is installed outside Google Play, so App Check can't verify the app's own Cloud call on this phone. Mimi asked Gemini Cloud through the web app instead (reCAPTCHA App Check)."
      : `${raw}. Mimi asked Gemini Cloud through the web app instead.`,
    at: new Date().toISOString(),
  };
}

/** Prepend the earlier steps to earlierSteps of the Cloud result / error. */
function prepend<T>(r: StepResult<T>, before: InferenceStep[]): StepResult<T> {
  return { ...r, earlierSteps: [...before, ...(r.earlierSteps ?? [])] };
}

async function cloudWithSteps<T>(cloud: () => Promise<StepResult<T>>, before: InferenceStep[]): Promise<StepResult<T>> {
  try {
    return prepend(await cloud(), before);
  } catch (e) {
    if (e instanceof StepError) e.earlierSteps.unshift(...before);
    throw e;
  }
}

/** Call native; on error (usually Cloud blocked by App Check) while online, ask the Cloud through the web. */
async function nativeThenCloud<T>(task: InferenceStep["task"], native: () => Promise<StepResult<T>>, cloud: (() => Promise<StepResult<T>>) | null): Promise<StepResult<T>> {
  const t0 = performance.now();
  try {
    return await native();
  } catch (e) {
    if (!cloud || !online()) throw e;
    return cloudWithSteps(cloud, [nativeFailed(task, Math.round(performance.now() - t0), e)]);
  }
}

export function nativeEngine(bridge: Bridge, fallback?: CloudFallback): FoodAIEngine {
  // Nano status: remembered once AVAILABLE; if not yet (still downloading...) ask again next time. Error or over 3 seconds counts as not available.
  let nano: Promise<boolean> | null = null;
  const nanoReady = () => (nano ??= bridge.nanoStatus ? timeout(bridge.nanoStatus(), 3_000).then((s) => { if (s !== "AVAILABLE") nano = null; return s === "AVAILABLE"; }, () => { nano = null; return false; }) : Promise.resolve(true));
  const call = async <T>(task: InferenceStep["task"], payload: unknown): Promise<StepResult<T>> => {
    if (!online() && !(await nanoReady())) throw new Error(OFFLINE_NO_NANO);
    return JSON.parse(await timeout(bridge.run(task, JSON.stringify(payload)), NATIVE_TIMEOUT_MS[task]));
  };
  const cloud = <T>(f: (e: FoodAIEngine) => Promise<StepResult<T>>) => (fallback ? async () => f(await fallback()) : null);
  return {
    name: "native",
    async analyzeMealImage(image, opts) {
      const draftOf = (m: MealAnalysis) => ({ dishName: m.dishName, ingredients: m.ingredients.filter((i) => i.visibleInImage).map((i) => i.displayName) });
      const r = await nativeThenCloud(
        "image-analysis",
        async () => call<MealAnalysis>("image-analysis", { mimeType: image.type || "image/jpeg", data: await blobToBase64(image), ...(opts?.cloudOnly ? { cloud: true } : {}), ...(opts?.draft ? { draft: opts.draft } : {}) }),
        cloud((e) => e.analyzeMealImage(image, { cloudOnly: true, draft: opts?.draft })),
      );
      // Nano was unsure and the native Cloud failed: the app returns Nano's draft. If online, ask web Cloud to correct that draft.
      const nanoKeptAfterCloudError = r.step.execution === "local" && (r.earlierSteps ?? []).some((s) => s.status === "error");
      const check = cloud((e) => e.analyzeMealImage(image, { cloudOnly: true, draft: draftOf(r.value) }));
      if (!nanoKeptAfterCloudError || !check || !online()) return r;
      try {
        return prepend(await check(), [...(r.earlierSteps ?? []), { ...r.step, provider: r.step.provider + " · on-device unsure, asking Cloud from the web app" }]);
      } catch {
        return r; // Web Cloud failed too: keep Nano's result (S04 still asks the user to confirm).
      }
    },
    normalizeIngredients: (names) => nativeThenCloud("ingredient-normalization", () => call<Normalized>("ingredient-normalization", { names }), cloud((e) => e.normalizeIngredients(names))),
    // The Android app builds the same dish-pick-v1 prompt (DishPick.kt) and returns {value: dish number}.
    pickDish: (input) => nativeThenCloud("dish-pick", () => call<number>("dish-pick", input), cloud((e) => e.pickDish(input))),
  };
}
