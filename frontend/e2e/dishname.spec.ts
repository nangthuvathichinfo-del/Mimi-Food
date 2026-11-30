/** Chuẩn hoá tên món ăn (src/food/dishName.ts) — test thuần, không mở trình duyệt. */
import { expect, test } from "@playwright/test";
import { canonicalDishName, dishKey, uniqueDishNames } from "../src/food/dishName";
import { isGenericDishName, parseFoodResult } from "../src/food/ai/foodResult";
import { parseSuggestions } from "../src/food/ai/suggest";

test("title case, & cho hai thành phần chính, từ nối viết thường", () => {
  expect(canonicalDishName("  grilled chicken and rice ")).toBe("Grilled Chicken & Rice");
  expect(canonicalDishName("salmon & roasted vegetables")).toBe("Salmon & Roasted Vegetables");
  expect(canonicalDishName("CHEESEBURGER WITH FRIES")).toBe("Cheeseburger with Fries");
  expect(canonicalDishName("BBQ RIBS")).toBe("BBQ Ribs");
  expect(canonicalDishName("cheeseburger")).toBe("Cheeseburger");
  expect(canonicalDishName("spaghetti with meatballs")).toBe("Spaghetti with Meatballs");
  expect(canonicalDishName("beef stir-fry")).toBe("Beef Stir-Fry");
  expect(canonicalDishName("BLT sandwich")).toBe("BLT Sandwich");
  expect(canonicalDishName("mac n cheese")).toBe("Mac & Cheese");
});

test("bỏ phần mở đầu thừa, ngoặc kép và dấu chấm cuối", () => {
  expect(canonicalDishName("A plate of pancakes.")).toBe("Pancakes");
  expect(canonicalDishName('"a bowl of chicken noodle soup"')).toBe("Chicken Noodle Soup");
  expect(canonicalDishName("homemade pizza")).toBe("Pizza");
  expect(canonicalDishName("   ")).toBe("");
});

test("tên tiếng Việt chỉ viết hoa chữ đầu", () => {
  expect(canonicalDishName("phở bò")).toBe("Phở bò");
  expect(canonicalDishName("bánh mì thịt")).toBe("Bánh mì thịt");
});

test("biến thể quy về đúng tên 5 món chọn sẵn", () => {
  expect(canonicalDishName("eggs and toast")).toBe("Eggs on Toast");
  expect(canonicalDishName("Chicken, rice and broccoli")).toBe("Chicken & Rice with Broccoli");
  expect(canonicalDishName("banana oatmeal")).toBe("Oatmeal with Banana");
  expect(canonicalDishName("salmon and potatoes")).toBe("Salmon with Potatoes");
  // 5 tên chọn sẵn (curated.ts) đã đúng chuẩn
  for (const n of ["Eggs on Toast", "Chicken & Rice with Broccoli", "Turkey Sandwich", "Salmon with Potatoes", "Oatmeal with Banana"]) expect(canonicalDishName(n)).toBe(n);
});

test("khoá so sánh và bỏ trùng", () => {
  expect(dishKey("Chicken & Rice")).toBe(dishKey("chicken and rice"));
  expect(dishKey("Phở Bò")).toBe(dishKey("pho bo"));
  expect(uniqueDishNames(["chicken and rice", "Chicken & Rice", "Pasta"], ["chicken with rice"])).toEqual(["Pasta"]);
});

test("kết quả quét ảnh và gợi ý AI dùng tên chuẩn", () => {
  const r = parseFoodResult({ isFood: true, dishName: "turkey sandwhich", alternatives: ["Turkey Sandwich", "club sandwich", "Club Sandwich", "UNKNOWN"], visibleIngredients: ["bread"], portionSize: "medium", needsConfirmation: false });
  expect(r.dishName).toBe("Turkey Sandwich");
  expect(r.alternatives).toEqual(["Club Sandwich"]);
  expect(parseFoodResult({ dishName: "unknown" }).dishName).toBe("UNKNOWN");
  const s = parseSuggestions({ suggestions: [
    { name: "grilled salmon with quinoa", why: "", ingredients: ["salmon"] },
    { name: "Grilled Salmon With Quinoa", why: "", ingredients: ["salmon"] },
  ] }, []);
  expect(s.map((x) => x.name)).toEqual(["Grilled Salmon with Quinoa"]);
});

test("dishNames.json: tên đã chuẩn hoá, không trùng, không tên thương hiệu", async () => {
  const names = (await import("../src/food/dishNames.json", { with: { type: "json" } })).default as string[];
  expect(names.length).toBeGreaterThan(1000);
  expect(new Set(names.map(dishKey)).size).toBe(names.length);
  for (const n of ["Eggs on Toast", "Chicken & Rice with Broccoli", "Turkey Sandwich", "Salmon with Potatoes", "Oatmeal with Banana"]) expect(names).toContain(n);
  expect(names.some((n) => /big mac|whopper|mcdonald|burger king/i.test(n))).toBe(false);
});

test("tên bữa chung (Breakfast, Lunch…) không dùng làm tên món", () => {
  for (const g of ["Breakfast", "lunch", "Kids Lunch", "Healthy Meal", "Snack", "Lunchbox", "Bento Box"]) expect(isGenericDishName(g)).toBe(true);
  for (const d of ["American Breakfast", "Breakfast Burrito", "Breakfast Sandwich", "Eggs on Toast"]) expect(isGenericDishName(d)).toBe(false);
  const base = { isFood: true, visibleIngredients: ["eggs", "grapes", "broccoli", "carrot sticks"], portionSize: "small", needsConfirmation: false };
  const a = parseFoodResult({ ...base, dishName: "Breakfast", alternatives: [] });
  expect(a.dishName).toBe("Eggs with Grapes & Broccoli");
  expect(a.needsConfirmation).toBe(true);
  const b = parseFoodResult({ ...base, dishName: "Lunch", alternatives: ["Snack", "kids bento with eggs and veggies"] });
  expect(b.dishName).toBe("Kids Bento with Eggs & Veggies");
  expect(b.alternatives).not.toContain("Snack");
  const c = parseFoodResult({ ...base, dishName: "American Breakfast", alternatives: [] });
  expect(c.dishName).toBe("American Breakfast");
  expect(c.needsConfirmation).toBe(false);
});

test("nguyên liệu AI ghi → tên nguyên liệu chuẩn, cụm dài khớp trước", async () => {
  const { toStandard } = await import("../src/food/dishPick");
  expect(toStandard("Beef patty")).toEqual(["beef"]);
  expect(toStandard("cheese sauce")).toEqual(["cheese sauce"]);
  expect(toStandard("Steamed rice").sort()).toEqual(["rice", "white rice"]);
  expect(toStandard("brown rice")).toEqual(["brown rice"]);
  expect(toStandard("rice noodles")).toEqual(["rice noodles"]);
  expect(toStandard("egg roll")).toEqual(["dumpling or egg roll"]);
  expect(toStandard("grapes")).toEqual(["fruit"]);
  expect(toStandard("soy sauce")).toEqual([]);
});

test("lọc món theo nguyên liệu nhìn thấy: món đúng nằm trong danh sách gửi AI", async () => {
  const { exactDish, toRecipes, shortlist, dishPickPrompt, MAX_CANDIDATES } = await import("../src/food/dishPick");
  const rows = (await import("../src/food/dishRecipes.json", { with: { type: "json" } })).default as (string | number)[][];
  const all = toRecipes(rows);
  const names = (x: string[]) => shortlist(x, all).map((c) => c.name);
  expect(names(["pizza crust", "mozzarella", "tomato sauce", "pepperoni"])[0]).toBe("Pepperoni Pizza");
  expect(names(["beef patty", "burger bun", "cheese", "pickles"])).toContain("Cheeseburger");
  expect(names(["white rice", "egg", "mixed vegetables", "soy sauce"])).toContain("Fried Rice");
  expect(names(["grilled chicken", "rice"])).toContain("Chicken or Turkey and Rice");
  expect(names(["beef patty", "burger bun", "cheese"]).length).toBeLessThanOrEqual(MAX_CANDIDATES);
  // Không còn tên thương hiệu trong danh sách
  expect(all.some((r) => /Big Mac|Whopper|McDouble/.test(r.name))).toBe(false);
  expect(names(["water"])).toEqual([]);
  expect(exactDish("cheeseburger", all)).toBe("Cheeseburger");
  expect(exactDish("a plate of chicken and rice", all)).toBe(null);
  const p = dishPickPrompt(["egg", "bacon"], "Breakfast", [{ name: "Bacon and Egg Sandwich", ingredients: ["bread", "egg", "bacon"] }]);
  // Câu y hệt app Android (DishPickTest.kt).
  expect(p).toBe(
    "A food photo shows these ingredients: egg, bacon.\n" +
      'It was first named "Breakfast".\n' +
      "Which dish below is the closest match? Judge by the main ingredients. " +
      "Answer with its number in 'choice', or 0 if none of them fits.\n" +
      "1. Bacon and Egg Sandwich (main ingredients: bread, egg, bacon)",
  );
});
