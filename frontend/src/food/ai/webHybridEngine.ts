/**
 * Engine web: Firebase AI Logic Hybrid Inference.
 * - Google Chrome desktop with Gemini Nano: PREFER_ON_DEVICE (runs on device, otherwise cloud).
 * - Other browsers (Safari/iPhone, Edge, Chromium...): ONLY_IN_CLOUD. Chromium has a fake Prompt API
 *   that only echoes the prompt, so on-device is never used outside Google Chrome.
 * Where a step ran is recorded from the SDK's response.inferenceSource, never guessed.
 */
import type { GenerativeModel } from "firebase/ai";
import { CLOUD_MODEL, InferenceMode, createHybridModel, imagePart, runHybrid, type HybridResult } from "../../hybrid/hybridModel";
import type { DraftIngredient, InferenceStep } from "../types";
import type { AnalyzeOpts, FoodAIEngine, MealAnalysis, Normalized, StepResult } from "./engine";
import { friendlyAIError } from "./errors";
import { DISH_PICK_SCHEMA, dishPickPrompt } from "../dishPick";
import { SUGGEST_SCHEMA, parseSuggestions, type MealSuggestion } from "./suggest";
import { FOOD_PROMPT, FOOD_RESULT_SCHEMA, verifyPrompt, failureMessage, parseFoodResult, qualityReason, toMealAnalysis, type FoodResult } from "./foodResult";

const NANO = "Gemini Nano (Chrome Prompt API)";
const PROVIDER = "Firebase AI Logic";

export function isGoogleChrome(): boolean {
  const b = (navigator as unknown as { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  return Boolean(b?.some((x) => x.brand === "Google Chrome")) && !/Mobile|Android/i.test(navigator.userAgent);
}

const mode = () => (isGoogleChrome() ? InferenceMode.PREFER_ON_DEVICE : InferenceMode.ONLY_IN_CLOUD);

const PREP = { type: "string", enum: ["raw", "cooked", "unknown"] };

const NORMALIZE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: { type: "object", properties: { search_name: { type: "string" }, preparation_state: PREP }, required: ["search_name", "preparation_state"] },
    },
  },
  required: ["items"],
};

const NORMALIZE_SYSTEM =
  "You convert ingredient names into short generic English search names for USDA FoodData Central and decide if the food is raw or cooked. " +
  "Return exactly one item per input, in the same order. Use 'unknown' when unsure.";

let analysisModel: GenerativeModel | null = null;
let cloudAnalysisModel: GenerativeModel | null = null;
let normalizeModel: GenerativeModel | null = null;
let cloudNormalizeModel: GenerativeModel | null = null;
let suggestModel: GenerativeModel | null = null;
let pickModel: GenerativeModel | null = null;
let cloudPickModel: GenerativeModel | null = null;
const models = () => {
  // FoodResult v1 + prompt food-v2: same contract as the Android app (foodResult.ts).
  analysisModel ??= createHybridModel({ mode: mode(), image: true, jsonSchema: FOOD_RESULT_SCHEMA });
  cloudAnalysisModel ??= createHybridModel({ mode: InferenceMode.ONLY_IN_CLOUD, image: true, jsonSchema: FOOD_RESULT_SCHEMA });
  normalizeModel ??= createHybridModel({ mode: mode(), system: NORMALIZE_SYSTEM, jsonSchema: NORMALIZE_SCHEMA });
  cloudNormalizeModel ??= createHybridModel({ mode: InferenceMode.ONLY_IN_CLOUD, system: NORMALIZE_SYSTEM, jsonSchema: NORMALIZE_SCHEMA });
  return { analysisModel, cloudAnalysisModel, normalizeModel, cloudNormalizeModel };
};

/** Wait at most this long for Nano to load, then continue; Chrome keeps downloading in the background and steps use the Cloud until Nano is ready. */
export const PREPARE_WAIT_MS = 3_000;
let nanoInit: Promise<boolean> | null = null;

/**
 * Called on a user tap (user gesture): Chrome downloads / loads Gemini Nano. Skipped when Nano is not available.
 * Never blocks longer than PREPARE_WAIT_MS: on a device without the model (or too weak) this call can wait a very long time.
 */
export async function prepareOnDevice(onProgress?: (p: number) => void, waitMs = PREPARE_WAIT_MS): Promise<void> {
  if (!isGoogleChrome()) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // One load shared by the whole page (opening S02, picking a photo, tapping Analyze); on error, try again next time.
    nanoInit ??= models().analysisModel.initializeDeviceModel(onProgress).then(() => true, () => { nanoInit = null; return false; });
    const init = nanoInit;
    await Promise.race([init, new Promise<void>((r) => { timer = setTimeout(r, waitMs); })]);
  } catch {
    /* could not load: steps will run in the cloud */
  } finally {
    clearTimeout(timer);
  }
}

function step(task: InferenceStep["task"], r: HybridResult | null, ms: number, err?: unknown, note = ""): InferenceStep {
  const execution = r?.source === "ON_DEVICE" ? "local" : r?.source === "IN_CLOUD" ? "cloud" : "unknown";
  return {
    task,
    provider: PROVIDER + note,
    model: r?.source === "ON_DEVICE" ? NANO : r?.source === "IN_CLOUD" ? CLOUD_MODEL : mode() === InferenceMode.ONLY_IN_CLOUD ? CLOUD_MODEL : `${NANO} / ${CLOUD_MODEL}`,
    execution,
    durationMs: ms,
    status: err ? "error" : "ok",
    ...(err ? { error: err instanceof Error ? err.message : String(err) } : {}),
    at: new Date().toISOString(),
  };
}

/** message: plain-language text for the user; technical details stay in step.error. */
export class StepError extends Error {
  constructor(public step: InferenceStep, cause: unknown, public earlierSteps: InferenceStep[] = []) {
    super(friendlyAIError(cause));
  }
}

async function run<T>(task: InferenceStep["task"], model: GenerativeModel, parts: Parameters<typeof runHybrid>[1], parse: (j: unknown) => T, ms = AI_TIMEOUT_MS): Promise<StepResult<T>> {
  const t0 = performance.now();
  let r: HybridResult | null = null;
  try {
    r = await withTimeout(runHybrid(model, parts), ms);
    const value = parse(JSON.parse(r.text));
    return { value, step: step(task, r, r.ms) };
  } catch (e) {
    throw new StepError(step(task, r, Math.round(performance.now() - t0), e), e);
  }
}

const str = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const prep = (v: unknown): DraftIngredient["preparationState"] => (v === "raw" || v === "cooked" ? v : "unknown");
export function parseNormalized(j: unknown, n: number): Normalized {
  const items = Array.isArray((j as { items?: unknown })?.items) ? ((j as { items: unknown[] }).items) : [];
  if (items.length !== n) throw new Error(`Expected ${n} normalized items, got ${items.length}.`);
  return items.map((x) => {
    const i = (x ?? {}) as Record<string, unknown>;
    return { searchName: str(i.search_name), preparationState: prep(i.preparation_state) };
  });
}

/** If the Cloud hangs, S03 does not spin forever (Stage 13: Gemini Cloud timeout). */
export const AI_TIMEOUT_MS = 45_000;
/** Name normalization is a short text task: on device beyond this, switch to the Cloud instead of waiting the full 45 seconds. */
export const NORMALIZE_ON_DEVICE_MS = 20_000;
/** Dish-name picking is optional: if the Cloud takes longer than this, keep the name from the image step. */
export const PICK_TIMEOUT_MS = 15_000;
function withTimeout<T>(p: Promise<T>, ms = AI_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`The AI took too long to answer (over ${Math.round(ms / 1000)} s).`)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

async function callFood(model: GenerativeModel, image: Blob, prompt = FOOD_PROMPT): Promise<{ r: HybridResult; food: FoodResult }> {
  const parts = [prompt, await imagePart(image)];
  const r = await withTimeout(runHybrid(model, parts));
  return { r, food: parseFoodResult(JSON.parse(r.text)) };
}

/**
 * Image scan flow (same as the Android app):
 * - No Gemini Nano (not Google Chrome desktop, or Nano not ready): the SDK sends straight to Gemini Cloud.
 * - With Nano: Nano goes first. If Nano fails, or the result is unusable (not food / UNKNOWN /
 *   needs confirmation / no ingredients) while online, the photo is sent to Gemini Cloud.
 * Every call is recorded on S05 (earlierSteps) so the path is visible.
 */
export async function analyzeFood(image: Blob): Promise<StepResult<MealAnalysis>> {
  const t0 = performance.now();
  const earlierSteps: InferenceStep[] = [];
  const canEscalate = () => mode() === InferenceMode.PREFER_ON_DEVICE && navigator.onLine;
  const askCloud = async (why: string, draft?: FoodResult) => {
    const t1 = performance.now();
    try {
      // If there is a Nano draft, the Cloud corrects that draft instead of analyzing from scratch.
      return await callFood(models().cloudAnalysisModel, image, draft ? verifyPrompt({ dishName: draft.dishName, ingredients: draft.visibleIngredients }) : FOOD_PROMPT);
    } catch (e) {
      throw new StepError(step("image-analysis", null, Math.round(performance.now() - t1), e, ` · Cloud after on-device ${why}`), e, earlierSteps);
    }
  };

  let first: { r: HybridResult; food: FoodResult };
  try {
    first = await callFood(models().analysisModel, image);
  } catch (e) {
    const st = step("image-analysis", null, Math.round(performance.now() - t0), e);
    if (!canEscalate()) throw new StepError(st, e);
    // Nano could not handle this photo: move to the Cloud.
    earlierSteps.push({ ...st, provider: st.provider + " · on-device failed, asking Cloud" });
    const used = await askCloud("error");
    return finish(used, earlierSteps, " · after on-device error");
  }

  const reason = qualityReason(first.food) ?? (toMealAnalysis(first.food) ? null : "NO_INGREDIENTS");
  if (reason && first.r.source === "ON_DEVICE" && navigator.onLine) {
    // Nano ran but the result is not usable yet: record it, then ask the Cloud.
    earlierSteps.push(step("image-analysis", first.r, first.r.ms, undefined, ` · result unusable (${reason}), asking Cloud`));
    try {
      return finish(await askCloud("unsure", first.food), earlierSteps, " · Cloud reviewed on-device draft");
    } catch (e) {
      // Cloud failed: use Nano's result if still usable (S04 still asks the user to confirm).
      if (!(e instanceof StepError) || !toMealAnalysis(first.food)) throw e;
      earlierSteps.push(e.step);
    }
  }
  return finish(first, earlierSteps, "");
}

/** S04 "Ask Cloud to double-check": Gemini Cloud only; if there is a Nano draft, the Cloud corrects it. */
export async function analyzeFoodCloud(image: Blob, draft?: AnalyzeOpts["draft"]): Promise<StepResult<MealAnalysis>> {
  const t0 = performance.now();
  try {
    return finish(await callFood(models().cloudAnalysisModel, image, draft ? verifyPrompt(draft) : FOOD_PROMPT), [], draft ? " · Cloud reviewed on-device draft" : " · checked again with Cloud");
  } catch (e) {
    if (e instanceof StepError) throw e;
    throw new StepError(step("image-analysis", null, Math.round(performance.now() - t0), e, " · checked again with Cloud"), e);
  }
}

function finish(used: { r: HybridResult; food: FoodResult }, earlierSteps: InferenceStep[], note: string): StepResult<MealAnalysis> {
  const value = toMealAnalysis(used.food);
  const st = step("image-analysis", used.r, used.r.ms, value ? undefined : failureMessage(used.food), note);
  if (!value) throw new StepError(st, new Error(failureMessage(used.food)), earlierSteps);
  return { value, step: st, earlierSteps };
}

/** What Should I Eat Today?: text task, Nano when available (Chrome on PC), else Cloud. */
export function suggestMealsHybrid(prompt: string, avoid: string[]): Promise<StepResult<MealSuggestion[]>> {
  suggestModel ??= createHybridModel({ mode: mode(), jsonSchema: SUGGEST_SCHEMA });
  return run("meal-suggestion", suggestModel, prompt, (j) => {
    const list = parseSuggestions(j, avoid);
    if (!list.length) throw new Error("Mimi couldn't come up with a suggestion. Try again or change your preferences.");
    return list;
  });
}

export const webHybridEngine: FoodAIEngine = {
  name: "web-hybrid",
  analyzeMealImage: (image, opts) => (opts?.cloudOnly ? analyzeFoodCloud(image, opts.draft) : analyzeFood(image)),
  async normalizeIngredients(names) {
    const prompt = "Ingredients:\n" + names.map((n, i) => `${i + 1}. ${n}`).join("\n");
    const parse = (j: unknown) => parseNormalized(j, names.length);
    // Decision 23/11: when online, normalize names with Gemini Cloud (1–2 s; Nano on a PC CPU takes 45 s+).
    // Nano is used only for the image step. Offline with Nano available, it still runs on device.
    if (navigator.onLine || mode() !== InferenceMode.PREFER_ON_DEVICE) return run("ingredient-normalization", models().cloudNormalizeModel, prompt, parse);
    return run("ingredient-normalization", models().normalizeModel, prompt, parse, NORMALIZE_ON_DEVICE_MS);
  },
  async pickDish(input) {
    const prompt = dishPickPrompt(input.ingredients, input.aiName, input.candidates);
    const parse = (j: unknown) => {
      const n = Number((j as { choice?: unknown })?.choice);
      if (!Number.isInteger(n) || n < 0 || n > input.candidates.length) throw new Error(`Dish choice out of range: ${String(n)}`);
      return n;
    };
    // Runs where normalization runs: Cloud when online (fast), on device when offline and Nano is available.
    if (navigator.onLine || mode() !== InferenceMode.PREFER_ON_DEVICE) {
      cloudPickModel ??= createHybridModel({ mode: InferenceMode.ONLY_IN_CLOUD, jsonSchema: DISH_PICK_SCHEMA });
      return run("dish-pick", cloudPickModel, prompt, parse, PICK_TIMEOUT_MS);
    }
    pickModel ??= createHybridModel({ mode: mode(), jsonSchema: DISH_PICK_SCHEMA });
    return run("dish-pick", pickModel, prompt, parse, NORMALIZE_ON_DEVICE_MS);
  },
};
