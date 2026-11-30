/**
 * #BuildHybridAI 2026 — hợp đồng dữ liệu Scan Food (bản thiết kế mục 7).
 * Tên field theo brief; FoodHistoryRecord lưu ở Firestore riêng (foodScans), không đụng dữ liệu cũ.
 */

/** Nơi một bước suy luận thật sự chạy. "mock" chỉ có ở bản thử dữ liệu mẫu, không bao giờ hiện là local. */
export type Execution = "local" | "cloud" | "mock" | "unknown"; // unknown: bước lỗi trước khi SDK báo nguồn

export type InferenceStep = {
  task: "image-analysis" | "ingredient-normalization" | "dish-pick" | "meal-suggestion";
  provider: string; // ví dụ "Firebase AI Logic · Chrome Prompt API (Gemini Nano)"
  model: string;
  execution: Execution;
  durationMs: number;
  status: "ok" | "error" | "skipped";
  error?: string;
  at: string;
};

export type PreparationState = "raw" | "cooked" | "unknown";

export type DraftIngredient = {
  id: string;
  displayName: string;
  searchName: string; // tên tiếng Anh để tra USDA
  estimatedGrams: number;
  preparationState: PreparationState;
  visibleInImage: boolean;
  needsConfirmation: boolean; // dầu, sốt, gia vị không nhìn thấy: "Please confirm"
  confidence?: number;
};

export type FoodAnalysisDraft = {
  scanId: string;
  suggestedDishName: string;
  ingredients: DraftIngredient[];
  inferenceSteps: InferenceStep[];
};

export type Nutrients = { kcal?: number; protein_g?: number; carbs_g?: number; fat_g?: number };
export type NutrientKey = keyof Nutrients;
export const NUTRIENT_KEYS: NutrientKey[] = ["kcal", "protein_g", "carbs_g", "fat_g"];

export type FdcCandidate = {
  fdc_id: number;
  description: string;
  data_type: string;
  brand?: string;
  per_100g: Nutrients;
  missing: NutrientKey[];
  score: number;
  saved_at?: string; // bản sao USDA đã lưu, dùng khi USDA lỗi tạm thời
};

export type CalcLineResult = {
  name: string;
  grams: number;
  fdc_id?: number;
  nutrients: Nutrients;
  missing: NutrientKey[];
  match_status: "matched" | "unmatched";
};

export type NutritionResult = {
  lines: CalcLineResult[];
  servings: number;
  totals: Nutrients;
  per_serving: Nutrients;
  incomplete: NutrientKey[];
  calculation_version: string;
  disclaimer: string;
};

export type NutritionSource = { fdc_id: number; description: string; data_type: string; retrieved_at: string; saved?: boolean };
