/**
 * What Should I Eat Today? — 5 món Mỹ chọn lọc theo tài liệu yêu cầu sản phẩm (17/11, mục 3B)
 * và bộ test 5 món trong bản bàn giao (18/11, mục 8).
 * Khẩu phần là GIẢ ĐỊNH để minh họa; số dinh dưỡng luôn tính từ USDA FoodData Central qua backend, không viết sẵn ở đây.
 */
import { calculateNutrition, searchFoods, type CalcOut } from "./nutritionApi";

export type CuratedIngredient = { name: string; query: string; prep?: "raw" | "cooked"; grams: number };
export type CuratedDish = { id: string; name: string; servings: number; minutes: number; ingredients: CuratedIngredient[]; steps: string[] };

export const CURATED: CuratedDish[] = [
  {
    id: "eggs-toast", name: "Eggs on Toast", servings: 1, minutes: 10,
    ingredients: [
      { name: "Eggs", query: "egg whole cooked scrambled", prep: "cooked", grams: 100 },
      { name: "Whole wheat toast", query: "bread whole wheat toasted", grams: 60 },
      { name: "Butter", query: "butter salted", grams: 5 },
    ],
    steps: ["Toast the bread.", "Melt the butter in a pan over medium heat.", "Scramble or fry the eggs until set.", "Serve the eggs on the toast."],
  },
  {
    id: "chicken-rice", name: "Chicken & Rice with Broccoli", servings: 1, minutes: 25,
    ingredients: [
      { name: "Chicken breast", query: "chicken breast meat only cooked roasted", prep: "cooked", grams: 150 },
      { name: "White rice", query: "rice white long-grain cooked", prep: "cooked", grams: 150 },
      { name: "Broccoli", query: "broccoli cooked boiled", prep: "cooked", grams: 100 },
      { name: "Olive oil", query: "olive oil", grams: 10 },
    ],
    steps: ["Cook the rice.", "Season the chicken and grill or pan-sear it in olive oil until cooked through.", "Steam the broccoli for 4–5 minutes.", "Slice the chicken and serve with the rice and broccoli."],
  },
  {
    id: "turkey-sandwich", name: "Turkey Sandwich", servings: 1, minutes: 5,
    ingredients: [
      { name: "Whole wheat bread", query: "bread whole wheat", grams: 70 },
      { name: "Sliced turkey", query: "turkey breast sliced deli", grams: 80 },
      { name: "Cheddar cheese", query: "cheese cheddar", grams: 20 },
      { name: "Tomato", query: "tomatoes red raw", prep: "raw", grams: 30 },
      { name: "Lettuce", query: "lettuce green leaf raw", prep: "raw", grams: 20 },
    ],
    steps: ["Lay out two slices of bread.", "Layer the turkey, cheddar, tomato and lettuce.", "Close the sandwich and cut in half."],
  },
  {
    id: "salmon-potatoes", name: "Salmon with Potatoes", servings: 1, minutes: 30,
    ingredients: [
      { name: "Salmon", query: "salmon atlantic cooked", prep: "cooked", grams: 150 },
      { name: "Potatoes", query: "potatoes baked flesh and skin", prep: "cooked", grams: 120 },
      { name: "Carrots", query: "carrots cooked boiled", prep: "cooked", grams: 80 },
      { name: "Broccoli", query: "broccoli cooked boiled", prep: "cooked", grams: 80 },
      { name: "Olive oil", query: "olive oil", grams: 10 },
    ],
    steps: ["Heat the oven to 200 °C (400 °F).", "Toss the potatoes, carrots and broccoli with olive oil and roast for 20 minutes.", "Add the salmon to the tray and roast 10–12 minutes more.", "Serve together."],
  },
  {
    id: "oatmeal-banana", name: "Oatmeal with Banana", servings: 1, minutes: 8,
    ingredients: [
      { name: "Rolled oats (dry)", query: "oats rolled dry", prep: "raw", grams: 40 },
      { name: "Milk (2%)", query: "milk reduced fat 2%", grams: 200 },
      { name: "Banana", query: "bananas raw", prep: "raw", grams: 100 },
    ],
    steps: ["Bring the milk to a simmer.", "Stir in the oats and cook 4–5 minutes, stirring.", "Slice the banana on top."],
  },
];

/** Tra USDA từng nguyên liệu (bản ghi xếp hạng đầu, có xét raw/cooked) rồi tính dinh dưỡng một suất. */
export async function curatedNutrition(d: CuratedDish): Promise<{ calc: CalcOut; unmatched: string[] }> {
  const hits = await Promise.all(d.ingredients.map((i) => searchFoods(i.query, i.prep).then((o) => o.candidates[0]).catch(() => undefined)));
  const lines = d.ingredients.map((i, k) => ({ name: i.name, grams: i.grams, ...(hits[k] ? { fdc_id: hits[k]!.fdc_id } : {}) }));
  const calc = await calculateNutrition(lines, d.servings);
  return { calc, unmatched: d.ingredients.filter((_, k) => !hits[k]).map((i) => i.name) };
}
