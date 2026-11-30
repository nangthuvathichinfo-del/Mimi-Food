/**
 * Lớp AI theo tác vụ của Mimi Food. Giao diện chỉ gọi các tác vụ dưới đây, không gọi thẳng model,
 * để sau này app iOS / Android cắm "engine" native (Apple Foundation Models, Gemini Nano Android)
 * qua cầu nối window.mimiNativeAI mà giữ nguyên giao diện.
 *
 * Mỗi tác vụ trả kèm InferenceStep ghi nơi chạy thật (local / cloud). Engine không được tự gán "local".
 */
import type { DraftIngredient, InferenceStep } from "../types";
import { API_MODE } from "../../lib/firebase";

export type MealAnalysis = {
  dishName: string;
  ingredients: Omit<DraftIngredient, "id">[];
  // FoodResult v1 (foodResult.ts): có khi engine dùng hợp đồng chung Nano/Cloud.
  alternatives?: string[];
  portionSize?: "small" | "medium" | "large";
  needsConfirmation?: boolean;
};
/** Bước chọn tên món (dishPick.ts): chỉ gửi chữ. choice = số thứ tự món trong candidates, 0 = không món nào hợp. */
export type DishPickInput = { ingredients: string[]; aiName: string; candidates: { name: string; ingredients: string[] }[] };
export type Normalized = { searchName: string; preparationState: DraftIngredient["preparationState"] }[];

/** `earlierSteps`: các lần gọi trước lần dùng kết quả (ví dụ Nano không chắc rồi Cloud), để S05 hiện đủ. */
export type StepResult<T> = { value: T; step: InferenceStep; earlierSteps?: InferenceStep[] };

export type AnalyzeOpts = { cloudOnly?: boolean; draft?: { dishName: string; ingredients: string[] } };

export interface FoodAIEngine {
  readonly name: string;
  /** Ảnh món ăn → tên món + nguyên liệu dự đoán (chưa phải số liệu dinh dưỡng). */
  /** opts.cloudOnly: người dùng bấm "Ask Cloud to double-check" ở S04; opts.draft: bản nháp của Nano để Cloud sửa. */
  analyzeMealImage(image: Blob, opts?: AnalyzeOpts): Promise<StepResult<MealAnalysis>>;
  /** Chuẩn hóa tên nguyên liệu để tra USDA (tên tiếng Anh ngắn + raw/cooked). */
  normalizeIngredients(names: string[], signal?: AbortSignal): Promise<StepResult<Normalized>>;
  /** Chọn 1 món trong danh sách lọc sẵn theo nguyên liệu (tác vụ chữ, cùng chỗ chạy với chuẩn hóa). */
  pickDish(input: DishPickInput): Promise<StepResult<number>>;
}

/** Cầu nối do app native (WebView) cài vào trang. Trả JSON chuỗi cùng dạng StepResult. */
type NativeBridge = { run(task: string, payload: string): Promise<string> };

let cached: Promise<FoodAIEngine> | null = null;

export function foodAI(): Promise<FoodAIEngine> {
  if (!cached) {
    cached = (async () => {
      const native = (globalThis as unknown as { mimiNativeAI?: NativeBridge }).mimiNativeAI;
      if (native) {
        // Cloud dự phòng khi lời gọi native lỗi (App Check debug trên máy chưa đăng ký token): Firebase AI Logic web.
        const fallback = API_MODE === "mock" ? async () => (await import("./mockEngine")).mockEngine : async () => (await import("./webHybridEngine")).webHybridEngine;
        return (await import("./nativeEngine")).nativeEngine(native, fallback);
      }
      if (API_MODE === "mock") return (await import("./mockEngine")).mockEngine;
      return (await import("./webHybridEngine")).webHybridEngine;
    })();
  }
  return cached;
}
