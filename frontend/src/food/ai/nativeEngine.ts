/**
 * Engine cho app native tương lai (iOS: Apple Foundation Models; Android: Gemini Nano), cùng qua
 * Firebase AI Logic phía native. App native cài window.mimiNativeAI.run(task, payloadJson) và trả về
 * JSON StepResult. Phần native tự ghi execution theo nguồn SDK báo (iOS: rawResponse.modelVersion).
 */
import type { FoodAIEngine, MealAnalysis, Normalized, StepResult } from "./engine";

async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

export function nativeEngine(bridge: { run(task: string, payload: string): Promise<string> }): FoodAIEngine {
  const call = async <T>(task: string, payload: unknown): Promise<StepResult<T>> => JSON.parse(await bridge.run(task, JSON.stringify(payload)));
  return {
    name: "native",
    analyzeMealImage: async (image, opts) => call<MealAnalysis>("image-analysis", { mimeType: image.type || "image/jpeg", data: await blobToBase64(image), ...(opts?.cloudOnly ? { cloud: true } : {}), ...(opts?.draft ? { draft: opts.draft } : {}) }),
    normalizeIngredients: (names) => call<Normalized>("ingredient-normalization", { names }),
    // App Android dựng cùng prompt dish-pick-v1 (DishPick.kt) và trả {value: số món}.
    pickDish: (input) => call<number>("dish-pick", input),
  };
}
