/**
 * Chọn tên món từ danh sách FNDDS đã duyệt (dishRecipes.json, 1.115 món) theo nguyên liệu nhìn thấy.
 * Quy tắc chốt 30/11: tên món chỉ cần TƯƠNG ĐỐI đúng. Code lọc 5–8 món trùng phần lớn nguyên liệu,
 * AI (chỉ gửi chữ, không gửi ảnh) chọn 1 món hoặc 0 = không món nào hợp. Dinh dưỡng vẫn tính từ USDA
 * theo từng nguyên liệu như cũ, không phụ thuộc bước này.
 * Android dùng đúng prompt này (android/.../ai/DishPick.kt): sửa ở đây thì sửa cả hai.
 */
import { canonicalDishName, dishKey } from "./dishName";

export const DISH_PICK_VERSION = "dish-pick-v1";
export const MAX_CANDIDATES = 8;

/** [tên, nguyên liệu 1, % khối lượng, nguyên liệu 2, %, ...] (chỉ nguyên liệu nhìn thấy). */
type Row = (string | number)[];
export type Recipe = { name: string; parts: { std: string; share: number }[] };
export type Candidate = { name: string; ingredients: string[]; score: number };

let recipes: Promise<Recipe[]> | null = null;
export function loadRecipes(): Promise<Recipe[]> {
  recipes ??= import("./dishRecipes.json").then((m) => toRecipes(m.default as Row[]), (e) => { recipes = null; throw e; });
  return recipes;
}
export function toRecipes(rows: Row[]): Recipe[] {
  return rows.map((r) => {
    const parts: Recipe["parts"] = [];
    for (let i = 1; i + 1 < r.length; i += 2) parts.push({ std: String(r[i]), share: Number(r[i + 1]) || 1 });
    return { name: String(r[0]), parts };
  });
}

/**
 * Tên nguyên liệu chuẩn (cột "Nguyên liệu chuẩn" của nguyen-lieu-chuan-fndds.xlsx, chỉ loại nhìn thấy được)
 * → các cách AI hay gọi. Khớp theo nguyên từ, cụm dài trước (vd. "cheese sauce" trước "cheese").
 */
const ALIASES: Record<string, string[]> = {
  onion: ["onion", "onions", "shallot", "shallots", "leek", "leeks", "onion rings"],
  beef: ["beef", "steak", "ground beef", "beef patty", "hamburger patty", "burger patty", "patty", "brisket", "roast beef", "meatball", "meatballs", "beef mince"],
  chicken: ["chicken", "chicken breast", "chicken thigh", "chicken wings", "wings", "drumstick", "drumsticks", "poultry", "chicken nuggets", "nuggets"],
  cheese: ["cheese", "cheddar", "mozzarella", "parmesan", "feta", "swiss cheese", "american cheese", "provolone", "monterey jack", "cream cheese", "ricotta"],
  egg: ["egg", "eggs", "boiled egg", "boiled eggs", "fried egg", "scrambled eggs", "omelet", "omelette", "egg yolk", "egg white"],
  bread: ["bread", "toast", "white bread", "whole wheat bread", "sandwich bread", "baguette", "sourdough", "slice of bread"],
  "tomato sauce": ["tomato sauce", "marinara", "marinara sauce", "pasta sauce", "pizza sauce", "spaghetti sauce", "meat sauce", "bolognese"],
  fish: ["fish", "white fish", "cod", "tilapia", "catfish", "pollock", "haddock", "fish fillet", "fish sticks"],
  pork: ["pork", "pork chop", "pulled pork", "pork belly", "pork loin", "spare ribs", "pork ribs"],
  "pasta or noodles": ["pasta", "noodle", "noodles", "spaghetti", "macaroni", "penne", "lasagna", "lasagne", "fettuccine", "linguine", "ramen", "egg noodles", "ravioli", "tortellini"],
  tomato: ["tomato", "tomatoes", "cherry tomato", "cherry tomatoes"],
  "white rice": ["white rice", "rice", "steamed rice", "fried rice", "jasmine rice"],
  potato: ["potato", "potatoes", "mashed potato", "mashed potatoes", "hash brown", "hash browns", "baked potato", "roasted potatoes"],
  "chili pepper": ["chili", "chilli", "chile", "chili pepper", "jalapeno", "jalapeño", "jalapenos"],
  "broth or soup": ["broth", "soup", "stock", "consomme"],
  beans: ["beans", "bean", "black beans", "kidney beans", "pinto beans", "chickpea", "chickpeas", "lentils", "lentil", "baked beans"],
  "dressing or mayo": ["dressing", "salad dressing", "mayo", "mayonnaise", "ranch", "aioli", "vinaigrette"],
  "cucumber or pickle": ["cucumber", "cucumbers", "pickle", "pickles"],
  celery: ["celery"],
  corn: ["corn", "sweet corn", "corn kernels", "corn on the cob"],
  tortilla: ["tortilla", "tortillas", "taco shell", "taco shells", "wrap", "flour tortilla", "corn tortilla"],
  carrots: ["carrot", "carrots", "baby carrots"],
  shrimp: ["shrimp", "prawn", "prawns"],
  mushroom: ["mushroom", "mushrooms"],
  "green beans": ["green beans", "green bean", "string beans"],
  "green onion": ["green onion", "green onions", "scallion", "scallions", "spring onion", "spring onions", "chives"],
  sausage: ["sausage", "sausages", "chorizo", "bratwurst", "kielbasa"],
  "lettuce or salad greens": ["lettuce", "salad greens", "romaine", "mixed greens", "arugula", "iceberg lettuce", "salad"],
  "leafy greens": ["spinach", "kale", "collard greens", "bok choy", "greens", "chard"],
  gravy: ["gravy"],
  turkey: ["turkey"],
  "burger bun": ["bun", "buns", "burger bun", "hamburger bun", "sesame bun", "brioche bun"],
  "green peas": ["peas", "green peas", "pea"],
  ham: ["ham"],
  "mixed vegetables": ["bean sprouts", "bean sprout", "mixed vegetables", "vegetables", "veggies", "stir-fried vegetables", "roasted vegetables"],
  olives: ["olive", "olives"],
  cabbage: ["cabbage", "coleslaw", "slaw", "kimchi"],
  tuna: ["tuna"],
  "bell pepper": ["bell pepper", "bell peppers", "red pepper", "green pepper", "yellow pepper", "capsicum", "peppers"],
  pastry: ["pastry", "pie crust", "puff pastry", "crust"],
  squash: ["squash", "zucchini", "pumpkin", "butternut squash"],
  crab: ["crab", "crab meat", "imitation crab"],
  shellfish: ["shellfish", "clam", "clams", "mussel", "mussels", "oyster", "oysters", "scallop", "scallops", "squid", "calamari", "octopus"],
  broccoli: ["broccoli"],
  "barbecue sauce": ["barbecue sauce", "bbq sauce", "barbecue", "bbq"],
  "cheese sauce": ["cheese sauce", "queso", "nacho cheese"],
  salmon: ["salmon", "smoked salmon"],
  "nuts or seeds": ["nuts", "nut", "peanut", "peanuts", "almond", "almonds", "cashew", "cashews", "walnut", "walnuts", "pecans", "seeds", "sesame seeds"],
  "deli meat": ["deli meat", "salami", "bologna", "cold cuts", "lunch meat", "luncheon meat", "pastrami", "corned beef"],
  "pancake or waffle": ["pancake", "pancakes", "waffle", "waffles", "crepe", "crepes"],
  "cereal or granola": ["cereal", "granola", "oatmeal", "oats", "porridge"],
  "rice noodles": ["rice noodles", "rice noodle", "vermicelli", "pho noodles", "rice vermicelli"],
  "tofu or soy": ["tofu", "tempeh", "edamame", "soybeans"],
  avocado: ["avocado", "avocados", "guacamole"],
  lamb: ["lamb", "mutton", "lamb chop"],
  "pizza crust": ["pizza crust", "pizza dough", "pizza base", "flatbread"],
  cauliflower: ["cauliflower"],
  fruit: ["fruit", "fruits", "mixed fruit", "fruit salad", "grape", "grapes", "kiwi", "mango", "pineapple", "peach", "pear"],
  "hot dog sausage": ["hot dog", "hot dogs", "frankfurter", "wiener"],
  pepperoni: ["pepperoni"],
  "nut butter": ["peanut butter", "almond butter", "nut butter"],
  lobster: ["lobster"],
  "refried beans": ["refried beans"],
  "game meat": ["venison", "bison", "rabbit", "duck", "goose", "elk"],
  cornmeal: ["cornmeal", "cornbread", "grits", "polenta", "hush puppies"],
  "brown rice": ["brown rice"],
  biscuit: ["biscuit", "biscuits"],
  yogurt: ["yogurt", "yoghurt", "greek yogurt"],
  "chips or snacks": ["chips", "tortilla chips", "potato chips", "crisps", "nachos"],
  okra: ["okra"],
  jam: ["jam", "jelly", "preserves"],
  crackers: ["crackers", "cracker"],
  "bamboo shoots": ["bamboo shoots", "bamboo shoot"],
  "dumpling or egg roll": ["dumpling", "dumplings", "egg roll", "egg rolls", "spring roll", "spring rolls", "wonton", "wontons", "potsticker", "potstickers"],
  muffin: ["muffin", "muffins", "english muffin"],
  berries: ["berries", "strawberry", "strawberries", "blueberry", "blueberries", "raspberry", "raspberries", "blackberries"],
  "french fries": ["french fries", "fries"],
  taro: ["taro"],
  grains: ["quinoa", "barley", "couscous", "bulgur", "farro"],
  banana: ["banana", "bananas"],
  "grape leaves": ["grape leaves", "vine leaves"],
  "chocolate or candy": ["chocolate", "candy", "chocolate chips"],
  seaweed: ["seaweed", "nori"],
  "burdock root": ["burdock", "burdock root"],
  "citrus fruit": ["orange", "oranges", "lemon", "lime", "grapefruit", "mandarin", "clementine"],
  apple: ["apple", "apples"],
  "sweet potato": ["sweet potato", "sweet potatoes", "yam"],
  "cottage cheese": ["cottage cheese"],
  bacon: ["bacon"],
  bagel: ["bagel", "bagels"],
  croissant: ["croissant", "croissants"],
  salsa: ["salsa", "pico de gallo"],
  "bread roll": ["roll", "rolls", "dinner roll", "bread roll", "hoagie roll", "sub roll"],
  radishes: ["radish", "radishes"],
  pate: ["pate", "pâté", "liver pate"],
  puddings: ["pudding", "custard"],
  "wild rice": ["wild rice"],
  beets: ["beet", "beets", "beetroot"],
  melon: ["melon", "watermelon", "cantaloupe", "honeydew"],
  artichokes: ["artichoke", "artichokes"],
};
/**
 * Gia vị, dầu mỡ, rau thơm: không có trong công thức "nhìn thấy" của danh sách, nên không tính là
 * nguyên liệu lạ (không kéo điểm món xuống).
 */
const IGNORE = /\b(bean sprouts?|soy sauce|fish sauce|hot sauce|ketchup|mustard|butter|oil|olive oil|salt|black pepper|pepper flakes|sugar|honey|syrup|garlic|ginger|herbs?|basil|cilantro|coriander|parsley|mint|dill|thyme|rosemary|oregano|lemon wedge|lime wedge|sesame|spices?|seasoning|garnish|ice|water)\b/i;

/** "rice" chung chung khớp cả món ghi "white rice" lẫn "rice". */
const ALSO: Record<string, string[]> = { "white rice": ["rice"] };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PHRASES: { re: RegExp; std: string }[] = Object.entries(ALIASES)
  .flatMap(([std, list]) => list.map((a) => ({ a, std })))
  .sort((x, y) => y.a.length - x.a.length)
  .map(({ a, std }) => ({ re: new RegExp(`(^|[^a-zà-ỹ])${esc(a)}(?![a-zà-ỹ])`, "gi"), std }));

/** Tên nguyên liệu AI ghi (tự do) → các tên chuẩn. Cụm dài khớp trước rồi bị xoá để cụm ngắn không khớp lại. */
export function toStandard(text: string): string[] {
  let s = ` ${text.toLowerCase()} `;
  const out = new Set<string>();
  for (const { re, std } of PHRASES) {
    s = s.replace(re, (m, pre: string) => {
      out.add(std);
      for (const x of ALSO[std] ?? []) out.add(x);
      return pre + " ".repeat(m.length - pre.length);
    });
  }
  return [...out];
}

/**
 * Lọc món: điểm = (tỷ lệ khối lượng của món mà ảnh có) × (tỷ lệ nguyên liệu trong ảnh mà món có).
 * Một món chỉ vào danh sách khi phủ ít nhất nửa khối lượng nguyên liệu nhìn thấy của món.
 */
export function shortlist(photoIngredients: string[], all: Recipe[], max = MAX_CANDIDATES): Candidate[] {
  const perItem = photoIngredients.map((t) => ({ t, std: toStandard(t) })).filter((x) => x.std.length || !IGNORE.test(x.t)).map((x) => x.std);
  const photo = new Set(perItem.flat());
  const unmapped = perItem.filter((x) => !x.length).length;
  if (!photo.size) return [];
  const out: Candidate[] = [];
  for (const r of all) {
    const total = r.parts.reduce((a, p) => a + p.share, 0);
    const hit = r.parts.filter((p) => photo.has(p.std));
    if (!hit.length) continue;
    const coverage = hit.reduce((a, p) => a + p.share, 0) / total;
    if (coverage < 0.5) continue;
    // Mỗi nguyên liệu trong ảnh được tính một lần dù khớp nhiều tên chuẩn ("rice" → white rice, rice).
    const matchedItems = perItem.filter((x) => x.some((s) => hit.some((p) => p.std === s))).length;
    const precision = matchedItems / (perItem.length - unmapped + unmapped * 0.5);
    const score = coverage * precision;
    if (score < 0.25) continue;
    out.push({ name: r.name, ingredients: r.parts.map((p) => p.std), score: Math.round(score * 100) / 100 });
  }
  // Điểm bằng nhau: tên ngắn (món chung hơn) trước.
  out.sort((a, b) => b.score - a.score || a.name.length - b.name.length);
  const seen = new Set<string>();
  return out.filter((c) => !seen.has(dishKey(c.name)) && seen.add(dishKey(c.name))).slice(0, max);
}

/** Tên AI đặt đã có nguyên văn trong danh sách thì dùng luôn, không cần gọi AI. */
export function exactDish(name: string, all: Recipe[]): string | null {
  const k = dishKey(canonicalDishName(name));
  if (!k) return null;
  const r = all.find((x) => dishKey(canonicalDishName(x.name)) === k);
  return r ? r.name : null;
}

/** Prompt chỉ có chữ: nguyên liệu nhìn thấy + tên AI đặt + danh sách món đánh số. Trả {choice: số}. */
export function dishPickPrompt(ingredients: string[], aiName: string, candidates: { name: string; ingredients: string[] }[]): string {
  return (
    "A food photo shows these ingredients: " + ingredients.map((x) => x.slice(0, 60)).join(", ") + ".\n" +
    `It was first named "${aiName.slice(0, 80)}".\n` +
    "Which dish below is the closest match? Judge by the main ingredients. " +
    "Answer with its number in 'choice', or 0 if none of them fits.\n" +
    candidates.map((c, i) => `${i + 1}. ${c.name} (main ingredients: ${c.ingredients.slice(0, 5).join(", ")})`).join("\n")
  );
}

export const DISH_PICK_SCHEMA = {
  type: "object",
  properties: { choice: { type: "integer", description: "Number of the chosen dish, or 0 if none fits" } },
  required: ["choice"],
};
