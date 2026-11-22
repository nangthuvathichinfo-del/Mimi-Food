/** Mimi Food trên máy chủ: feedback xác nhận/sửa (Stage 9) và profile gợi ý bữa ăn (Stage 10). */
import { apiGet, apiSend } from "../api/client";

export type FoodDish = { name: string; ingredients: string[] };
export type FoodFeedback = {
  verdict: "correct" | "edited";
  prediction: FoodDish;
  correction: FoodDish;
  alternatives: string[];
  inference_source: "local" | "cloud" | "unknown";
  model: string;
  prompt_version: string;
  platform: "web" | "android";
};
export type FoodProfile = { goal: string; preferences: string[]; avoid: string[]; updated_at?: string };

export const putFeedback = (scanId: string, f: FoodFeedback) => apiSend<FoodFeedback>("PUT", `/food/feedback/${encodeURIComponent(scanId)}`, f);
export const getProfile = () => apiGet<FoodProfile>("/food/profile");
export const putProfile = (p: FoodProfile) => apiSend<FoodProfile>("PUT", "/food/profile", p);
