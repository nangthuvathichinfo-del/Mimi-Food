/**
 * Engine GIẢ cho bản thử dữ liệu mẫu (VITE_API_MODE=mock) và test giao diện.
 * Mọi bước ghi execution "mock"; giao diện hiện "Demo data", không bao giờ hiện On-device.
 */
import type { InferenceStep } from "../types";
import type { FoodAIEngine } from "./engine";

const mockStep = (task: InferenceStep["task"]): InferenceStep => ({
  task, provider: "Demo (no AI)", model: "sample data", execution: "mock", durationMs: 0, status: "ok", at: new Date().toISOString(),
});

export const mockEngine: FoodAIEngine = {
  name: "mock",
  async analyzeMealImage() {
    await new Promise((r) => setTimeout(r, 400));
    return {
      value: {
        dishName: "American Breakfast",
        ingredients: [
          { displayName: "Eggs", searchName: "egg whole cooked fried", estimatedGrams: 100, preparationState: "cooked", visibleInImage: true, needsConfirmation: false, confidence: 0.9 },
          { displayName: "Bacon", searchName: "bacon cooked", estimatedGrams: 30, preparationState: "cooked", visibleInImage: true, needsConfirmation: false, confidence: 0.8 },
          { displayName: "Toast", searchName: "bread white toasted", estimatedGrams: 60, preparationState: "cooked", visibleInImage: true, needsConfirmation: false, confidence: 0.8 },
          { displayName: "Butter", searchName: "butter salted", estimatedGrams: 5, preparationState: "raw", visibleInImage: false, needsConfirmation: true, confidence: 0.4 },
        ],
      },
      step: mockStep("image-analysis"),
    };
  },
  async normalizeIngredients(names) {
    return { value: names.map((n) => ({ searchName: n.toLowerCase(), preparationState: "unknown" as const })), step: mockStep("ingredient-normalization") };
  },
  async pickDish() {
    // Bản demo không có AI: giữ tên của bước ảnh.
    return { value: 0, step: mockStep("dish-pick") };
  },
};
