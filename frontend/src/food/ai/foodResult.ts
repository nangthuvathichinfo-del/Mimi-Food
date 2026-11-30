/**
 * FoodResult v1 + prompt food-v2 — hợp đồng CHUNG cho Gemini Nano và Gemini Cloud, trên web và Android
 * (roadmap 22/11, Stage 2). Bản Android: android/app/src/main/java/app/mimi/food/ai/{FoodResult,Prompts,WebContract}.kt.
 * Đổi ở đây thì đổi cả bên đó, và tăng FOOD_PROMPT_VERSION.
 *
 * Model chỉ nhìn ảnh: tên món, món thay thế, nguyên liệu nhìn thấy, khẩu phần, có cần xác nhận không.
 * Gram là ước tính của CODE từ portionSize (người dùng sửa ở S04); dinh dưỡng do USDA + code tính.
 */
import type { MealAnalysis } from "./engine";
import { canonicalDishName, uniqueDishNames } from "../dishName";

export type PortionSize = "small" | "medium" | "large";

export type FoodResult = {
  isFood: boolean;
  dishName: string; // "UNKNOWN" khi không nhận ra
  alternatives: string[];
  visibleIngredients: string[];
  portionSize: PortionSize;
  needsConfirmation: boolean;
};

export const UNKNOWN = "UNKNOWN";
export const FOOD_PROMPT_VERSION = "food-v4"; // v4 (30/11): cấm tên bữa chung (Breakfast, Lunch…); nhiều món riêng thì đặt theo 2–3 món chính. v3 (23/11): tên nguyên liệu cụ thể (rice noodles, basil…), cấm tên mơ hồ. v2: nguyên liệu nhìn thấy trước, cấm thêm nguyên liệu "thường có"

export const FOOD_PROMPT = [
  "Look at the photo and analyze the main food dish.",
  "Step 1: list only the ingredients you can actually SEE in the photo, as short specific English food names a nutrition database would use (for example 'rice noodles', 'beef brisket', 'red chili pepper', 'onion', 'basil'), never vague words like 'noodles', 'green leaves' or 'vegetable'.",
  "Do not add ingredients just because they are typical for a dish (for example sauces, spreads, pickles or meats you cannot see).",
  "Step 2: name the most likely dish from those visible ingredients, as a short common English name.",
  "Never use a meal time or a generic word as the dish name (not 'Breakfast', 'Lunch', 'Dinner', 'Snack', 'Meal' or 'Food').",
  "If the photo shows several separate foods (for example a lunchbox or a platter), name it after the 2 or 3 main foods, for example 'Boiled Eggs with Grapes & Broccoli', and set needsConfirmation to true.",
  "Give up to 3 plausible alternatives only if you are uncertain.",
  "Estimate the portion category for one serving: small, medium or large.",
  "If the image is not food, set isFood to false and dishName to UNKNOWN.",
  "If you cannot identify the dish, set dishName to UNKNOWN and needsConfirmation to true.",
  "If the photo is blurry, dark, shows several dishes, or you are not sure of the dish, set needsConfirmation to true.",
  "Do not estimate calories or nutrition.",
  "Return the provided structured schema only.",
].join("\n");

/**
 * Cloud kiểm tra bản nháp của Nano (yêu cầu 23/11): vẫn gửi ảnh (Cloud cần nhìn ảnh mới sửa được), kèm kết quả
 * Nano để Cloud sửa thay vì phân tích lại từ đầu. Cùng schema FoodResult v1.
 */
export function verifyPrompt(draft: { dishName: string; ingredients: string[] }): string {
  return [
    "An on-device model made this draft for the photo:",
    `- dish: ${draft.dishName.slice(0, 120) || UNKNOWN}`,
    `- visible ingredients: ${draft.ingredients.slice(0, 12).map((x) => x.slice(0, 60)).join(", ") || "(none)"}`,
    "Check the draft against the photo and correct it:",
    "- keep ingredients that are really visible;",
    "- remove ingredients that are not visible (do not keep ingredients just because they are typical for the dish);",
    "- add clearly visible ingredients that are missing;",
    "- replace vague names (noodles, green leaves, vegetable) with the specific food you see;",
    "- fix the dish name if needed (never a meal time or generic word such as Breakfast, Lunch or Meal).",
    "Then return the full result for the photo with the same rules:",
    FOOD_PROMPT,
  ].join("\n");
}

/** JSON Schema dùng cho cả Prompt API (responseConstraint) và Gemini Cloud (responseJsonSchema). */
export const FOOD_RESULT_SCHEMA = {
  type: "object",
  properties: {
    isFood: { type: "boolean", description: "True if the main subject of the photo is food or a drink" },
    // Nguyên liệu đứng trước tên món: model tạo JSON theo thứ tự, nên nhìn ảnh trước rồi mới đặt tên (v2).
    visibleIngredients: { type: "array", items: { type: "string" }, maxItems: 8, description: "Only ingredients you can actually see in the photo, short specific English food names" },
    dishName: { type: "string", description: "Most likely dish name in short common English, or UNKNOWN" },
    alternatives: { type: "array", items: { type: "string" }, maxItems: 3, description: "Other plausible dish names when uncertain" },
    portionSize: { type: "string", enum: ["small", "medium", "large"], description: "Estimated portion for one serving" },
    needsConfirmation: { type: "boolean", description: "True if the user should confirm or correct the dish" },
  },
  required: ["isFood", "dishName", "alternatives", "visibleIngredients", "portionSize", "needsConfirmation"],
};

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/**
 * Tên bữa chung không phải tên món (30/11): "Breakfast", "Kids Lunch", "Healthy Meal"… Model đôi khi trả về
 * khi ảnh có nhiều món để riêng (hộp cơm). Không chặn tên món thật như "American Breakfast", "Breakfast Burrito".
 */
const GENERIC_DISH = /^(?:(?:a|an|the)\s+)?(?:(?:healthy|kids?|kid's|children's|toddler|baby|school|light|simple|mixed|balanced|quick|morning|packed)\s+)?(?:breakfast|brunch|lunch|dinner|supper|snacks?|meals?|food|foods|dish|plate|lunch\s*box|lunchbox|bento(?:\s+box)?)$/i;
export function isGenericDishName(name: string): boolean {
  return GENERIC_DISH.test(name.trim().replace(/[.!]+$/, ""));
}

/** Tên ghép từ 2–3 nguyên liệu nhìn thấy: ["eggs","grapes","broccoli"] → "Eggs with Grapes & Broccoli". */
export function nameFromIngredients(items: string[]): string {
  const xs = items.slice(0, 3);
  if (!xs.length) return "";
  const raw = xs.length === 1 ? xs[0] : `${xs[0]} with ${xs.slice(1).join(" and ")}`;
  return canonicalDishName(raw);
}

/** Đọc + làm sạch JSON của model (giống FoodResult.sanitized() bên Android). */
export function parseFoodResult(j: unknown): FoodResult {
  const o = (j ?? {}) as Record<string, unknown>;
  const visibleIngredients = [...new Set(strings(o.visibleIngredients).map((i) => clean(i, 40).toLowerCase()).filter(Boolean))].slice(0, 8);
  const rawAlts = strings(o.alternatives).map((a) => clean(a, 80)).filter((a) => a && a.toUpperCase() !== UNKNOWN && !isGenericDishName(a));
  let name = clean(o.dishName, 80) || UNKNOWN;
  // Tên bữa chung → lấy món thay thế đầu tiên, không có thì ghép từ nguyên liệu; luôn hỏi người dùng xác nhận.
  const generic = isGenericDishName(name);
  if (generic) name = rawAlts.shift() || nameFromIngredients(visibleIngredients) || UNKNOWN;
  const isUnknown = name.toUpperCase() === UNKNOWN;
  const dishName = isUnknown ? UNKNOWN : canonicalDishName(name) || UNKNOWN;
  // Tên món chuẩn hoá (dishName.ts); món thay thế bỏ trùng theo khoá chuẩn, không trùng tên chính.
  const alternatives = uniqueDishNames(rawAlts, [dishName]).slice(0, 3);
  const portionSize: PortionSize = o.portionSize === "small" || o.portionSize === "large" ? o.portionSize : "medium";
  return {
    isFood: o.isFood !== false,
    dishName,
    alternatives,
    visibleIngredients,
    portionSize,
    needsConfirmation: o.needsConfirmation === true || isUnknown || generic,
  };
}

export type QualityReason = "NOT_FOOD" | "UNKNOWN_DISH" | "NEEDS_CONFIRMATION";

/** Mimi Quality Fallback (Stage 7): kết quả on-device chưa đủ tốt thì hỏi Cloud. Không dùng "confidence" tự sinh. */
export function qualityReason(r: FoodResult): QualityReason | null {
  if (!r.isFood) return "NOT_FOOD";
  if (r.dishName === UNKNOWN) return "UNKNOWN_DISH";
  if (r.needsConfirmation) return "NEEDS_CONFIRMATION";
  return null;
}

export const PORTION_GRAMS: Record<PortionSize, number> = { small: 250, medium: 400, large: 600 };

/**
 * Gram một suất VỪA (medium) của nguyên liệu hay gặp; small ×0.7, large ×1.4. Chỉ là điểm khởi đầu
 * để người dùng sửa ở S04 — tốt hơn chia đều (rau xà lách không nặng bằng cơm). Không khớp thì chia phần còn lại.
 */
const TYPICAL_GRAMS: [RegExp, number][] = [
  // Gia vị, rau thơm: vài gram. Đứng đầu để "green onion", "black pepper" không rơi vào nhóm rau 60 g.
  [/\b(garlic|ginger|herb|parsley|cilantro|basil|oregano|thyme|rosemary|dill|mint|chive|scallion|green onion|spring onion|spice|black pepper|chili flake|salt|seasoning|sesame|seeds?)/, 5],
  [/\b(chili|chile|jalape)/, 10],
  [/\b(broth|stock|soup)/, 250],
  [/\b(rice|pasta|spaghetti|noodle|quinoa|mashed potato|fries|french fries|potato)/, 150],
  [/\b(chicken|beef|steak|pork|turkey|salmon|fish|tuna|shrimp|tofu|lamb|meatball|patty|sausage)/, 120],
  [/\b(bacon|ham)/, 30],
  [/\b(egg)/, 50],
  [/\b(bread|toast|bun|tortilla|bagel|pancake|waffle|biscuit|muffin)/, 60],
  [/\b(cheese)/, 30],
  [/\b(lettuce|spinach|arugula|greens|kale|cabbage)/, 30],
  [/\b(tomato|cucumber|onion|pepper|carrot|broccoli|corn|peas|beans|mushroom|zucchini|avocado|vegetable)/, 60],
  [/\b(sauce|dressing|gravy|ketchup|mayo|mayonnaise|salsa|syrup|butter|oil)/, 15],
  [/\b(fruit|apple|banana|berries|strawberr|blueberr|orange|grape)/, 80],
];
const SCALE: Record<PortionSize, number> = { small: 0.7, medium: 1, large: 1.4 };

export function estimateGrams(ingredients: string[], portion: PortionSize): number[] {
  const known = ingredients.map((n) => TYPICAL_GRAMS.find(([re]) => re.test(n.toLowerCase()))?.[1]);
  const knownTotal = known.reduce<number>((a, g) => a + (g ?? 0), 0) * SCALE[portion];
  const unknown = known.filter((g) => g === undefined).length;
  const rest = Math.max(unknown * 40, PORTION_GRAMS[portion] - knownTotal);
  return known.map((g) => Math.round(Math.min(400, Math.max(10, g !== undefined ? g * SCALE[portion] : rest / unknown))));
}

/** FoodResult → MealAnalysis của luồng S03–S05. null = không dùng được (không phải đồ ăn / UNKNOWN / không có nguyên liệu). */
export function toMealAnalysis(r: FoodResult): MealAnalysis | null {
  if (!r.isFood || r.dishName === UNKNOWN || r.visibleIngredients.length === 0) return null;
  const grams = estimateGrams(r.visibleIngredients, r.portionSize);
  return {
    dishName: r.dishName,
    ingredients: r.visibleIngredients.map((name, i) => ({
      displayName: name, searchName: name, estimatedGrams: grams[i], preparationState: "unknown" as const, visibleInImage: true, needsConfirmation: false,
    })),
    alternatives: r.alternatives,
    portionSize: r.portionSize,
    needsConfirmation: r.needsConfirmation,
  };
}

export function failureMessage(r: FoodResult): string {
  if (!r.isFood) return "This doesn't look like a meal. Try another photo or enter the food manually.";
  if (r.dishName === UNKNOWN)
    return "We couldn't confidently identify this meal." + (r.alternatives.length ? ` It might be: ${r.alternatives.join(", ")}.` : "");
  return "No ingredients recognized in this photo.";
}
