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
  // FoodResult v1 + prompt food-v2: cùng hợp đồng với app Android (foodResult.ts).
  analysisModel ??= createHybridModel({ mode: mode(), image: true, jsonSchema: FOOD_RESULT_SCHEMA });
  cloudAnalysisModel ??= createHybridModel({ mode: InferenceMode.ONLY_IN_CLOUD, image: true, jsonSchema: FOOD_RESULT_SCHEMA });
  normalizeModel ??= createHybridModel({ mode: mode(), system: NORMALIZE_SYSTEM, jsonSchema: NORMALIZE_SCHEMA });
  cloudNormalizeModel ??= createHybridModel({ mode: InferenceMode.ONLY_IN_CLOUD, system: NORMALIZE_SYSTEM, jsonSchema: NORMALIZE_SCHEMA });
  return { analysisModel, cloudAnalysisModel, normalizeModel, cloudNormalizeModel };
};

/** Chờ Nano nạp tối đa chừng này rồi đi tiếp; Chrome vẫn tải tiếp ở nền, các bước chạy Cloud cho tới khi Nano sẵn sàng. */
export const PREPARE_WAIT_MS = 3_000;
let nanoInit: Promise<boolean> | null = null;

/**
 * Gọi khi người dùng bấm (cử chỉ người dùng): Chrome tải / nạp Gemini Nano. Không có Nano thì bỏ qua.
 * Không bao giờ chặn quá PREPARE_WAIT_MS: trên máy chưa tải model (hoặc không đủ cấu hình) lời gọi này có thể chờ rất lâu.
 */
export async function prepareOnDevice(onProgress?: (p: number) => void, waitMs = PREPARE_WAIT_MS): Promise<void> {
  if (!isGoogleChrome()) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Một lần nạp dùng chung cho cả trang (mở S02, chọn ảnh, bấm Phân tích); lỗi thì lần sau thử lại.
    nanoInit ??= models().analysisModel.initializeDeviceModel(onProgress).then(() => true, () => { nanoInit = null; return false; });
    const init = nanoInit;
    await Promise.race([init, new Promise<void>((r) => { timer = setTimeout(r, waitMs); })]);
  } catch {
    /* không tải được: các bước sẽ chạy cloud */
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

/** message: câu dễ hiểu cho người dùng; chi tiết kỹ thuật giữ trong step.error. */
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

/** Cloud treo thì S03 không quay mãi (Stage 13: Gemini Cloud timeout). */
export const AI_TIMEOUT_MS = 45_000;
/** Chuẩn hóa tên là tác vụ chữ ngắn: trên máy quá chừng này thì chuyển Cloud thay vì chờ đủ 45 giây. */
export const NORMALIZE_ON_DEVICE_MS = 20_000;
/** Chọn tên món chỉ là phần thêm: Cloud quá chừng này thì giữ tên của bước ảnh. */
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
 * Quy trình quét ảnh (thống nhất với app Android):
 * - Không có Gemini Nano (không phải Google Chrome desktop, hoặc Nano chưa sẵn sàng): SDK gửi thẳng lên Gemini Cloud.
 * - Có Nano: Nano xử lý trước. Nếu Nano lỗi, hoặc kết quả không dùng được (không phải đồ ăn / UNKNOWN /
 *   cần xác nhận / không có nguyên liệu) mà đang có mạng, thì gửi ảnh lên Gemini Cloud.
 * Mọi lần gọi đều ghi vào S05 (earlierSteps) để thấy rõ đường đi.
 */
export async function analyzeFood(image: Blob): Promise<StepResult<MealAnalysis>> {
  const t0 = performance.now();
  const earlierSteps: InferenceStep[] = [];
  const canEscalate = () => mode() === InferenceMode.PREFER_ON_DEVICE && navigator.onLine;
  const askCloud = async (why: string, draft?: FoodResult) => {
    const t1 = performance.now();
    try {
      // Có bản nháp của Nano thì Cloud sửa bản nháp đó thay vì phân tích lại từ đầu.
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
    // Nano không xử lý được ảnh này: chuyển lên Cloud.
    earlierSteps.push({ ...st, provider: st.provider + " · on-device failed, asking Cloud" });
    const used = await askCloud("error");
    return finish(used, earlierSteps, " · after on-device error");
  }

  const reason = qualityReason(first.food) ?? (toMealAnalysis(first.food) ? null : "NO_INGREDIENTS");
  if (reason && first.r.source === "ON_DEVICE" && navigator.onLine) {
    // Nano chạy nhưng kết quả chưa dùng được: ghi lại rồi hỏi Cloud.
    earlierSteps.push(step("image-analysis", first.r, first.r.ms, undefined, ` · result unusable (${reason}), asking Cloud`));
    try {
      return finish(await askCloud("unsure", first.food), earlierSteps, " · Cloud reviewed on-device draft");
    } catch (e) {
      // Cloud lỗi: dùng kết quả Nano nếu còn dùng được (S04 vẫn hỏi người dùng xác nhận).
      if (!(e instanceof StepError) || !toMealAnalysis(first.food)) throw e;
      earlierSteps.push(e.step);
    }
  }
  return finish(first, earlierSteps, "");
}

/** S04 "Ask Cloud to double-check": chỉ Gemini Cloud; có bản nháp của Nano thì Cloud sửa bản nháp đó. */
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

/** What Should I Eat Today?: tác vụ chữ, Nano khi có (Chrome PC), không thì Cloud. */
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
    // Quyết định 23/11: có mạng thì chuẩn hóa tên bằng Gemini Cloud (1–2 giây; Nano chạy CPU trên PC mất 45 giây+).
    // Nano chỉ dùng cho bước ảnh. Mất mạng mà có Nano thì vẫn chạy trên máy.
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
    // Cùng chỗ chạy với chuẩn hóa: có mạng thì Cloud (nhanh), mất mạng mà có Nano thì chạy trên máy.
    if (navigator.onLine || mode() !== InferenceMode.PREFER_ON_DEVICE) {
      cloudPickModel ??= createHybridModel({ mode: InferenceMode.ONLY_IN_CLOUD, jsonSchema: DISH_PICK_SCHEMA });
      return run("dish-pick", cloudPickModel, prompt, parse, PICK_TIMEOUT_MS);
    }
    pickModel ??= createHybridModel({ mode: mode(), jsonSchema: DISH_PICK_SCHEMA });
    return run("dish-pick", pickModel, prompt, parse, NORMALIZE_ON_DEVICE_MS);
  },
};
