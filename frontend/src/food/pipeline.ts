/**
 * Luồng Scan Food: ảnh → AI (local/cloud) → chuẩn hóa (local khi được) → ghép USDA → người dùng xác nhận.
 * Tiến trình báo theo trạng thái thật của từng bước (S03), không giả lập.
 */
import { foodAI, type AnalyzeOpts } from "./ai/engine";
import { StepError } from "./ai/webHybridEngine";
import { friendlyAIError } from "./ai/errors";
import { searchFoods } from "./nutritionApi";
import { OfflineError } from "../api/client";
import { ft } from "../i18n/food";
import { canonicalDishName, uniqueDishNames } from "./dishName";
import { exactDish, loadRecipes, shortlist } from "./dishPick";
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

  // Tên món theo danh sách đã duyệt (dishPick.ts): chạy song song với chuẩn hóa + USDA, không làm chậm S03.
  const picked = pickFromList(ai, analysis.dishName, analysis.ingredients.filter((i) => i.visibleInImage).map((i) => i.displayName));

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
        return { ...base, candidates: [], matchError: e instanceof OfflineError ? ft.review.offlineMatch : e instanceof Error ? e.message : String(e) };
      }
    }),
  );

  const pick = await picked;
  steps.push(...pick.steps);
  onStage("done");
  // Mọi engine (web, Android, mock) đi qua đây: tên món theo một quy tắc (dishName.ts).
  const aiName = canonicalDishName(analysis.dishName);
  const dishName = pick.name ? canonicalDishName(pick.name) : aiName;
  // Tên AI đặt lúc đầu vẫn là lựa chọn đầu tiên ở S04 nếu đã đổi theo danh sách.
  const alternatives = uniqueDishNames([...(dishName !== aiName ? [aiName] : []), ...(analysis.alternatives ?? [])], [dishName]).slice(0, 3);
  return {
    draft: { scanId: crypto.randomUUID(), suggestedDishName: dishName, ingredients: rows.map(({ candidates: _c, fdc: _f, matchError: _m, include: _i, ...d }) => d), inferenceSteps: steps },
    rows,
    alternatives,
    needsConfirmation: analysis.needsConfirmation ?? false,
  };
}

/**
 * Tên AI có sẵn trong danh sách: dùng luôn, không gọi AI. Không thì code lọc món theo nguyên liệu nhìn thấy
 * và AI chọn 1 (chỉ chữ). Lỗi, hết giờ, hay AI trả 0: giữ tên của bước ảnh.
 */
async function pickFromList(ai: Awaited<ReturnType<typeof foodAI>>, aiName: string, visible: string[]): Promise<{ name: string | null; steps: InferenceStep[] }> {
  try {
    const all = await loadRecipes();
    const exact = exactDish(aiName, all);
    if (exact) return { name: exact, steps: [] };
    const candidates = shortlist(visible, all);
    if (!candidates.length) return { name: null, steps: [] };
    const r = await ai.pickDish({ ingredients: visible, aiName, candidates: candidates.map(({ name, ingredients }) => ({ name, ingredients })) });
    const n = r.value;
    return { name: Number.isInteger(n) && n >= 1 && n <= candidates.length ? candidates[n - 1].name : null, steps: [...(r.earlierSteps ?? []), r.step] };
  } catch (e) {
    const s = stepOf(e);
    return { name: null, steps: [...(e instanceof StepError ? e.earlierSteps : []), ...(s ? [s] : [])] };
  }
}

/** Một dòng thêm tay ở S04. */
export function manualRow(name: string): ReviewRow {
  return { id: `ing-m-${crypto.randomUUID().slice(0, 8)}`, displayName: name, searchName: name, estimatedGrams: 100, preparationState: "unknown",
    visibleInImage: false, needsConfirmation: false, candidates: [], include: true };
}
