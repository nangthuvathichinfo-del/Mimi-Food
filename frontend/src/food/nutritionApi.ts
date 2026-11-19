/** Gọi proxy USDA của Mimi (backend). Khóa USDA không bao giờ nằm ở trình duyệt. */
import { apiGet, apiSend } from "../api/client";
import type { FdcCandidate, NutritionResult, NutritionSource } from "./types";

export type SearchOut = { query: string; prep?: string; candidates: FdcCandidate[]; source: string };
export type CalcOut = { result: NutritionResult; sources: NutritionSource[]; source: string };

export function searchFoods(q: string, prep?: string): Promise<SearchOut> {
  const p = new URLSearchParams({ q });
  if (prep === "raw" || prep === "cooked") p.set("prep", prep);
  return apiGet<SearchOut>(`/nutrition/search?${p}`);
}

export function calculateNutrition(lines: { name: string; grams: number; fdc_id?: number }[], servings = 1): Promise<CalcOut> {
  return apiSend<CalcOut>("POST", "/nutrition/calculate", { servings, lines });
}
