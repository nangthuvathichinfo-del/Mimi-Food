/**
 * Luồng Scan Food: ảnh → AI (local/cloud) → chuẩn hóa (local khi được) → ghép USDA → người dùng xác nhận.
 * Tiến trình báo theo trạng thái thật của từng bước (S03), không giả lập.
 */
import { foodAI, type AnalyzeOpts } from "./ai/engine";
import { StepError } from "./ai/webHybridEngine";
import { friendlyAIError } from "./ai/errors";
import { searchFoods } from "./nutritionApi";
import { canonicalDishName, uniqueDishNames } from "./dishName";
import type { DraftIngredient, FdcCandidate, FoodAnalysisDraft, InferenceStep } from "./types";

export type Stage = "preparing" | "analyzing" | "normalizing" | "matching" | "done";

export type ReviewRow = DraftIngredient & {
  candidates: FdcCandidate[];
  fdc?: FdcCandidate; // bản ghi USDA đang chọn
  matchError?: string;
  include: boolean; // nguyên liệu "Please confirm" mặc định chưa tính, người dùng bật
};

export type Analysis = {
  draft: FoodAnalysisDraft;
  rows: ReviewRow[];
  // FoodResult v1: S04 cho người dùng chọn món thay thế / xác nhận khi AI chưa chắc.
  alternatives: string[];
  needsConfirmation: boolean;
};

export class AnalysisError extends Error {
  constructor(message: string, public steps: InferenceStep[]) {
    super(message);
  }
}

const stepOf = (e: unknown): InferenceStep | null => (e instanceof StepError ? e.step : null);

export async function analyzeMeal(image: Blob, onStage: (s: Stage) => void, opts?: AnalyzeOpts): Promise<Analysis> {
  const steps: InferenceStep[] = [];
  onStage("preparing");
  const ai = await foodAI();

  onStage("analyzing");
  let analysis;
  try {
    const r = await ai.analyzeMealImage(image, opts);
    steps.push(...(r.earlierSteps ?? []), r.step);
    analysis = r.value;
  } catch (e) {
    const s = stepOf(e);
    if (e instanceof StepError) steps.push(...e.earlierSteps);
    if (s) steps.push(s);
    throw new AnalysisError(e instanceof StepError ? e.message : friendlyAIError(e), steps);
  }

  // Chuẩn hóa tên cho USDA: tác vụ chữ, chạy trên máy khi có Gemini Nano. Lỗi thì giữ tên từ bước ảnh.
  onStage("normalizing");
  let ingredients = analysis.ingredients;
  try {
    const r = await ai.normalizeIngredients(ingredients.map((i) => `${i.displayName} (${i.searchName}, ${i.preparationState})`));
    steps.push(...(r.earlierSteps ?? []), r.step);
    ingredients = ingredients.map((i, k) => ({
      ...i,
      searchName: r.value[k].searchName || i.searchName,
      preparationState: r.value[k].preparationState !== "unknown" ? r.value[k].preparationState : i.preparationState,
    }));
  } catch (e) {
    if (e instanceof StepError) steps.push(...e.earlierSteps);
    const s = stepOf(e);
    if (s) steps.push(s);
  }

  onStage("matching");
  const rows: ReviewRow[] = await Promise.all(
    ingredients.map(async (i, k): Promise<ReviewRow> => {
      const base = { ...i, id: `ing-${k}-${crypto.randomUUID().slice(0, 8)}`, include: !i.needsConfirmation };
      try {
        const out = await searchFoods(i.searchName, i.preparationState);
        return { ...base, candidates: out.candidates, fdc: out.candidates[0] };
      } catch (e) {
        return { ...base, candidates: [], matchError: e instanceof Error ? e.message : String(e) };
      }
    }),
  );

  onStage("done");
  // Mọi engine (web, Android, mock) đi qua đây: tên món theo một quy tắc (dishName.ts).
  const dishName = canonicalDishName(analysis.dishName);
  return {
    draft: { scanId: crypto.randomUUID(), suggestedDishName: dishName, ingredients: rows.map(({ candidates: _c, fdc: _f, matchError: _m, include: _i, ...d }) => d), inferenceSteps: steps },
    rows,
    alternatives: uniqueDishNames(analysis.alternatives ?? [], [dishName]).slice(0, 3),
    needsConfirmation: analysis.needsConfirmation ?? false,
  };
}

/** Một dòng thêm tay ở S04. */
export function manualRow(name: string): ReviewRow {
  return { id: `ing-m-${crypto.randomUUID().slice(0, 8)}`, displayName: name, searchName: name, estimatedGrams: 100, preparationState: "unknown",
    visibleInImage: false, needsConfirmation: false, candidates: [], include: true };
}
