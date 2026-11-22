/**
 * Engine web: Firebase AI Logic Hybrid Inference.
 * - Google Chrome desktop có Gemini Nano: PREFER_ON_DEVICE (chạy trên máy, không được thì cloud).
 * - Trình duyệt khác (Safari/iPhone, Edge, Chromium...): ONLY_IN_CLOUD. Chromium có Prompt API giả
 *   chỉ lặp lại câu hỏi, nên không bao giờ dùng on-device ngoài Google Chrome.
 * Nơi chạy ghi theo response.inferenceSource của SDK, không tự đoán.
 */
import type { GenerativeModel } from "firebase/ai";
import { CLOUD_MODEL, InferenceMode, createHybridModel, imagePart, runHybrid, type HybridResult } from "../../hybrid/hybridModel";
import type { DraftIngredient, InferenceStep } from "../types";
import type { FoodAIEngine, MealAnalysis, Normalized, StepResult } from "./engine";

const NANO = "Gemini Nano (Chrome Prompt API)";
const PROVIDER = "Firebase AI Logic";

export function isGoogleChrome(): boolean {
  const b = (navigator as unknown as { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  return Boolean(b?.some((x) => x.brand === "Google Chrome")) && !/Mobile|Android/i.test(navigator.userAgent);
}

const mode = () => (isGoogleChrome() ? InferenceMode.PREFER_ON_DEVICE : InferenceMode.ONLY_IN_CLOUD);

const PREP = { type: "string", enum: ["raw", "cooked", "unknown"] };

const ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    dish_name: { type: "string" },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          display_name: { type: "string" },
          search_name: { type: "string" },
          estimated_grams: { type: "number" },
          preparation_state: PREP,
          visible_in_image: { type: "boolean" },
          needs_confirmation: { type: "boolean" },
          confidence: { type: "number" },
        },
        required: ["display_name", "search_name", "estimated_grams", "preparation_state", "visible_in_image", "needs_confirmation"],
      },
    },
  },
  required: ["dish_name", "ingredients"],
};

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

const ANALYSIS_SYSTEM =
  "You are Mimi, a food recognition assistant for common American meals. Identify the dish and its likely ingredients from the photo. " +
  "Estimate a typical serving weight in grams for each ingredient; these are rough estimates the user will edit. " +
  "Ingredients you cannot see but are usually present (oil, butter, sauce, dressing, seasoning) must have visible_in_image=false and needs_confirmation=true. " +
  "search_name is a short generic English name suitable for a USDA FoodData Central search, e.g. 'egg whole cooked', 'white rice cooked'. " +
  "confidence is between 0 and 1. Never invent nutrition values.";

const NORMALIZE_SYSTEM =
  "You convert ingredient names into short generic English search names for USDA FoodData Central and decide if the food is raw or cooked. " +
  "Return exactly one item per input, in the same order. Use 'unknown' when unsure.";

let analysisModel: GenerativeModel | null = null;
let normalizeModel: GenerativeModel | null = null;
const models = () => {
  analysisModel ??= createHybridModel({ mode: mode(), system: ANALYSIS_SYSTEM, image: true, jsonSchema: ANALYSIS_SCHEMA });
  normalizeModel ??= createHybridModel({ mode: mode(), system: NORMALIZE_SYSTEM, jsonSchema: NORMALIZE_SCHEMA });
  return { analysisModel, normalizeModel };
};

/** Gọi khi người dùng bấm (cử chỉ người dùng): Chrome tải / nạp Gemini Nano. Không có Nano thì bỏ qua. */
export async function prepareOnDevice(onProgress?: (p: number) => void): Promise<void> {
  if (!isGoogleChrome()) return;
  try {
    await models().analysisModel.initializeDeviceModel(onProgress);
  } catch {
    /* không tải được: các bước sẽ chạy cloud */
  }
}

function step(task: InferenceStep["task"], r: HybridResult | null, ms: number, err?: unknown): InferenceStep {
  const execution = r?.source === "ON_DEVICE" ? "local" : r?.source === "IN_CLOUD" ? "cloud" : "unknown";
  return {
    task,
    provider: PROVIDER,
    model: r?.source === "ON_DEVICE" ? NANO : r?.source === "IN_CLOUD" ? CLOUD_MODEL : mode() === InferenceMode.ONLY_IN_CLOUD ? CLOUD_MODEL : `${NANO} / ${CLOUD_MODEL}`,
    execution,
    durationMs: ms,
    status: err ? "error" : "ok",
    ...(err ? { error: err instanceof Error ? err.message : String(err) } : {}),
    at: new Date().toISOString(),
  };
}

export class StepError extends Error {
  constructor(public step: InferenceStep, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
  }
}

async function run<T>(task: InferenceStep["task"], model: GenerativeModel, parts: Parameters<typeof runHybrid>[1], parse: (j: unknown) => T): Promise<StepResult<T>> {
  const t0 = performance.now();
  let r: HybridResult | null = null;
  try {
    r = await runHybrid(model, parts);
    const value = parse(JSON.parse(r.text));
    return { value, step: step(task, r, r.ms) };
  } catch (e) {
    throw new StepError(step(task, r, Math.round(performance.now() - t0), e), e);
  }
}

const str = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const prep = (v: unknown): DraftIngredient["preparationState"] => (v === "raw" || v === "cooked" ? v : "unknown");
const grams = (v: unknown) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
  return Math.round(Math.min(2000, Math.max(0, n)));
};

export function parseAnalysis(j: unknown): MealAnalysis {
  const o = (j ?? {}) as { dish_name?: unknown; ingredients?: unknown };
  const list = Array.isArray(o.ingredients) ? o.ingredients.slice(0, 15) : [];
  const ingredients = list
    .map((x) => {
      const i = (x ?? {}) as Record<string, unknown>;
      const displayName = str(i.display_name) || str(i.search_name);
      return {
        displayName,
        searchName: str(i.search_name) || displayName,
        estimatedGrams: grams(i.estimated_grams),
        preparationState: prep(i.preparation_state),
        visibleInImage: i.visible_in_image !== false,
        needsConfirmation: i.needs_confirmation === true || i.visible_in_image === false,
        ...(typeof i.confidence === "number" && i.confidence >= 0 && i.confidence <= 1 ? { confidence: i.confidence } : {}),
      };
    })
    .filter((i) => i.displayName);
  if (!ingredients.length) throw new Error("No ingredients recognized in this photo.");
  return { dishName: str(o.dish_name, 120) || "Meal", ingredients };
}

export function parseNormalized(j: unknown, n: number): Normalized {
  const items = Array.isArray((j as { items?: unknown })?.items) ? ((j as { items: unknown[] }).items) : [];
  if (items.length !== n) throw new Error(`Expected ${n} normalized items, got ${items.length}.`);
  return items.map((x) => {
    const i = (x ?? {}) as Record<string, unknown>;
    return { searchName: str(i.search_name), preparationState: prep(i.preparation_state) };
  });
}

export const webHybridEngine: FoodAIEngine = {
  name: "web-hybrid",
  async analyzeMealImage(image) {
    const parts = ["Identify this meal and its ingredients.", await imagePart(image)];
    return run("image-analysis", models().analysisModel, parts, parseAnalysis);
  },
  async normalizeIngredients(names) {
    const prompt = "Ingredients:\n" + names.map((n, i) => `${i + 1}. ${n}`).join("\n");
    return run("ingredient-normalization", models().normalizeModel, prompt, (j) => parseNormalized(j, names.length));
  },
};
