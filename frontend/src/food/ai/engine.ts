/**
 * Lớp AI theo tác vụ của Mimi Food. Giao diện chỉ gọi các tác vụ dưới đây, không gọi thẳng model,
 * để sau này app iOS / Android cắm "engine" native (Apple Foundation Models, Gemini Nano Android)
 * qua cầu nối window.mimiNativeAI mà giữ nguyên giao diện.
 *
 * Mỗi tác vụ trả kèm InferenceStep ghi nơi chạy thật (local / cloud). Engine không được tự gán "local".
 */
import type { DraftIngredient, InferenceStep } from "../types";
import { API_MODE } from "../../lib/firebase";

export type MealAnalysis = { dishName: string; ingredients: Omit<DraftIngredient, "id">[] };
export type Normalized = { searchName: string; preparationState: DraftIngredient["preparationState"] }[];

export type StepResult<T> = { value: T; step: InferenceStep };

export interface FoodAIEngine {
  readonly name: string;
  /** Ảnh món ăn → tên món + nguyên liệu dự đoán (chưa phải số liệu dinh dưỡng). */
  analyzeMealImage(image: Blob, signal?: AbortSignal): Promise<StepResult<MealAnalysis>>;
  /** Chuẩn hóa tên nguyên liệu để tra USDA (tên tiếng Anh ngắn + raw/cooked). */
  normalizeIngredients(names: string[], signal?: AbortSignal): Promise<StepResult<Normalized>>;
}

/** Cầu nối do app native (WebView) cài vào trang. Trả JSON chuỗi cùng dạng StepResult. */
type NativeBridge = { run(task: string, payload: string): Promise<string> };

let cached: Promise<FoodAIEngine> | null = null;

export function foodAI(): Promise<FoodAIEngine> {
  if (!cached) {
    cached = (async () => {
      const native = (globalThis as unknown as { mimiNativeAI?: NativeBridge }).mimiNativeAI;
      if (native) return (await import("./nativeEngine")).nativeEngine(native);
      if (API_MODE === "mock") return (await import("./mockEngine")).mockEngine;
      return (await import("./webHybridEngine")).webHybridEngine;
    })();
  }
  return cached;
}
