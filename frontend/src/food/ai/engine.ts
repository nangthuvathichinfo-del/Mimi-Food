/**
 * Task-based AI layer of Mimi AI. The UI only calls the tasks below, never a model directly,
 * so native iOS / Android apps can plug in a native "engine" (Apple Foundation Models, Gemini Nano on Android)
 * through the window.mimiNativeAI bridge while the UI stays the same.
 *
 * Every task returns an InferenceStep recording where it really ran (local / cloud). An engine must never label itself "local".
 */
import type { DraftIngredient, InferenceStep } from "../types";
import { API_MODE } from "../../lib/firebase";

export type MealAnalysis = {
  dishName: string;
  ingredients: Omit<DraftIngredient, "id">[];
  // FoodResult v1 (foodResult.ts): present when the engine uses the shared Nano/Cloud contract.
  alternatives?: string[];
  portionSize?: "small" | "medium" | "large";
  needsConfirmation?: boolean;
};
/** Dish-name step (dishPick.ts): sends text only. choice = index of the dish in candidates, 0 = none fits. */
export type DishPickInput = { ingredients: string[]; aiName: string; candidates: { name: string; ingredients: string[] }[] };
export type Normalized = { searchName: string; preparationState: DraftIngredient["preparationState"] }[];

/** `earlierSteps`: calls made before the one whose result is used (e.g. Nano unsure, then Cloud), so S05 shows all of them. */
export type StepResult<T> = { value: T; step: InferenceStep; earlierSteps?: InferenceStep[] };

export type AnalyzeOpts = { cloudOnly?: boolean; draft?: { dishName: string; ingredients: string[] } };

export interface FoodAIEngine {
  readonly name: string;
  /** Meal photo → dish name + predicted ingredients (not nutrition numbers yet). */
  /** opts.cloudOnly: the user tapped "Ask Cloud to double-check" on S04; opts.draft: Nano's draft for the Cloud to correct. */
  analyzeMealImage(image: Blob, opts?: AnalyzeOpts): Promise<StepResult<MealAnalysis>>;
  /** Normalize ingredient names for USDA lookup (short English name + raw/cooked). */
  normalizeIngredients(names: string[], signal?: AbortSignal): Promise<StepResult<Normalized>>;
  /** Pick 1 dish from a list pre-filtered by ingredients (text task, runs where normalization runs). */
  pickDish(input: DishPickInput): Promise<StepResult<number>>;
}

/** Bridge installed into the page by the native app (WebView). Returns a JSON string shaped like StepResult. */
type NativeBridge = { run(task: string, payload: string): Promise<string> };

let cached: Promise<FoodAIEngine> | null = null;

export function foodAI(): Promise<FoodAIEngine> {
  if (!cached) {
    cached = (async () => {
      const native = (globalThis as unknown as { mimiNativeAI?: NativeBridge }).mimiNativeAI;
      if (native) {
        // Cloud fallback when the native call fails (App Check debug token not registered on this device): Firebase AI Logic for web.
        const fallback = API_MODE === "mock" ? async () => (await import("./mockEngine")).mockEngine : async () => (await import("./webHybridEngine")).webHybridEngine;
        return (await import("./nativeEngine")).nativeEngine(native, fallback);
      }
      if (API_MODE === "mock") return (await import("./mockEngine")).mockEngine;
      return (await import("./webHybridEngine")).webHybridEngine;
    })();
  }
  return cached;
}
