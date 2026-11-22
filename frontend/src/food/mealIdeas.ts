/** What Should I Eat Today? — gọi AI gợi ý món, rồi (khi người dùng muốn) ước tính dinh dưỡng bằng USDA. */
import { API_MODE } from "../lib/firebase";
import type { StepResult } from "./ai/engine";
import { estimateGrams } from "./ai/foodResult";
import { suggestPrompt, type MealSuggestion, type SuggestContext } from "./ai/suggest";
import { calculateNutrition, searchFoods, type CalcOut } from "./nutritionApi";
import type { InferenceStep } from "./types";

const DEMO: MealSuggestion[] = [
  { name: "Chicken & Rice with Broccoli", why: "Demo data: a simple high-protein plate.", ingredients: ["chicken", "rice", "broccoli"] },
  { name: "Eggs on Toast", why: "Demo data: quick and filling.", ingredients: ["egg", "toast"] },
];

export async function suggestMeals(c: SuggestContext): Promise<StepResult<MealSuggestion[]>> {
  if (API_MODE === "mock") {
    await new Promise((r) => setTimeout(r, 300));
    const step: InferenceStep = { task: "meal-suggestion", provider: "Demo (no AI)", model: "sample data", execution: "mock", durationMs: 0, status: "ok", at: new Date().toISOString() };
    return { value: DEMO, step };
  }
  const { suggestMealsHybrid } = await import("./ai/webHybridEngine");
  return suggestMealsHybrid(suggestPrompt(c), c.avoid);
}

/** Ước tính dinh dưỡng một suất vừa: gram theo bảng điển hình, số liệu từ USDA (bản ghi xếp hạng đầu). */
export async function estimateSuggestion(s: MealSuggestion): Promise<{ calc: CalcOut; unmatched: string[] }> {
  const grams = estimateGrams(s.ingredients, "medium");
  const hits = await Promise.all(s.ingredients.map((name) => searchFoods(name).then((o) => o.candidates[0]).catch(() => undefined)));
  const lines = s.ingredients.map((name, i) => ({ name, grams: grams[i], ...(hits[i] ? { fdc_id: hits[i]!.fdc_id } : {}) }));
  const calc = await calculateNutrition(lines, 1);
  return { calc, unmatched: s.ingredients.filter((_, i) => !hits[i]) };
}
