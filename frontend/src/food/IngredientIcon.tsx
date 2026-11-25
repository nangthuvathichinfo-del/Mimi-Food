/**
 * Icon chung theo NHÓM nguyên liệu (rau, trái cây, thịt, gia cầm, hải sản, trứng, sữa, tinh bột, bột,
 * dầu mỡ, gia vị, đậu hạt, đồ uống, khác). Không cần ảnh riêng cho từng nguyên liệu: 10.000 nguyên liệu
 * vẫn chỉ dùng 14 icon. Nhóm được đoán từ tên (tiếng Anh + tiếng Việt), không gọi mạng, chạy offline.
 * Tên không khớp nhóm nào thì thử mô tả USDA, cuối cùng là nhóm "Khác".
 */
import type { ReactElement } from "react";
import { ft } from "../i18n/food";

export type IngredientGroup =
  | "veg" | "fruit" | "meat" | "poultry" | "seafood" | "egg" | "dairy"
  | "grain" | "flour" | "oil" | "spice" | "nuts" | "drink" | "other";

/** Thứ tự quan trọng: cụm cụ thể đứng trước (vd "peanut butter" là đậu hạt, "rice vinegar" là gia vị, "trứng gà" là trứng). */
const RULES: [IngredientGroup, string[]][] = [
  ["veg", ["bell pepper", "sweet pepper", "green bean", "đậu que", "đậu cô ve"]],
  ["fruit", ["avocado", "quả bơ", "trái bơ", "nước dừa"]],
  ["flour", ["flour", "cornstarch", "starch", "baking powder", "baking soda", "yeast", "bột mì", "bột năng", "bột gạo", "bột ngô", "bột chiên", "men nở"]],
  ["nuts", ["peanut butter", "bơ đậu phộng", "bơ lạc"]],
  ["spice", ["fish sauce", "soy sauce", "oyster sauce", "rice vinegar", "broth", "stock", "salt", "black pepper", "pepper", "sugar", "honey", "syrup",
    "sauce", "ketchup", "mustard", "vinegar", "spice", "seasoning", "cinnamon", "cumin", "paprika", "oregano", "basil", "cilantro", "parsley",
    "mint", "herb", "garlic", "ginger", "lemongrass", "chili", "msg", "curry",
    "nước mắm", "mắm", "xì dầu", "nước tương", "tương", "giấm", "muối", "tiêu", "đường", "mật ong", "ớt", "tỏi", "gừng", "sả", "hạt nêm",
    "bột ngọt", "mì chính", "ngò", "rau mùi", "húng", "quế", "hồi", "nghệ", "nước dùng", "cà ri"]],
  ["oil", ["olive oil", "oil", "butter", "lard", "margarine", "ghee", "mayonnaise", "dầu", "mỡ", "bơ"]],
  ["nuts", ["peanut", "almond", "walnut", "cashew", "pistachio", "nut", "bean", "lentil", "chickpea", "tofu", "seed", "sesame",
    "đậu phộng", "lạc", "hạt", "đậu hũ", "đậu phụ", "đậu", "mè", "vừng"]],
  ["grain", ["sweet potato", "rice", "bread", "toast", "pasta", "noodle", "spaghetti", "macaroni", "oat", "cereal", "tortilla", "bun",
    "bagel", "cracker", "granola", "potato", "quinoa", "couscous", "barley",
    "cơm", "gạo", "bánh mì", "bún", "phở", "mì", "miến", "hủ tiếu", "khoai", "xôi", "yến mạch", "bánh"]],
  ["egg", ["egg", "trứng"]],
  ["seafood", ["fish", "salmon", "tuna", "shrimp", "prawn", "crab", "squid", "clam", "mussel", "oyster", "cod", "tilapia", "anchovy",
    "sardine", "seafood", "lobster", "scallop", "cá", "tôm", "cua", "mực", "nghêu", "ngao", "sò", "hến", "ốc", "ghẹ"]],
  ["poultry", ["chicken", "turkey", "duck", "goose", "quail", "gà", "vịt", "ngan", "ngỗng", "chim cút"]],
  ["meat", ["beef", "pork", "bacon", "ham", "lamb", "steak", "sausage", "veal", "mutton", "meat",
    "bò", "heo", "lợn", "thịt", "giăm bông", "xúc xích", "chả", "giò", "lạp xưởng", "sườn", "ba chỉ", "dê", "cừu"]],
  ["dairy", ["milk", "cheese", "cheddar", "mozzarella", "parmesan", "yogurt", "yoghurt", "cream", "sữa", "phô mai", "sữa chua", "kem"]],
  ["fruit", ["fruit", "apple", "banana", "orange", "lemon", "lime", "berry", "berries", "strawberry", "strawberries", "blueberry", "blueberries", "raspberry", "raspberries", "cherries", "grape", "mango",
    "pineapple", "watermelon", "melon", "pear", "peach", "kiwi", "papaya", "coconut", "cherry", "raisin",
    "trái cây", "táo", "chuối", "cam", "chanh", "dâu", "nho", "xoài", "dứa", "thơm", "dưa hấu", "lê", "đào", "đu đủ", "dừa", "bưởi",
    "ổi", "thanh long", "sầu riêng", "mít", "vải", "nhãn"]],
  ["veg", ["vegetable", "lettuce", "tomato", "broccoli", "carrot", "onion", "shallot", "scallion", "spinach", "cabbage", "cucumber",
    "kale", "celery", "mushroom", "zucchini", "eggplant", "corn", "pea", "asparagus", "cauliflower", "salad", "greens", "pumpkin", "squash", "beet",
    "rau", "cải", "xà lách", "cà chua", "cà rốt", "hành", "bắp cải", "dưa chuột", "dưa leo", "nấm", "bí", "mướp", "cà tím", "ngô",
    "bắp", "giá", "súp lơ", "khổ qua", "mồng tơi", "củ"]],
  ["drink", ["water", "coffee", "tea", "juice", "soda", "beer", "wine", "nước", "cà phê", "trà", "nước ép", "bia", "rượu"]],
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Khớp nguyên từ (có dấu tiếng Việt), cho phép số nhiều tiếng Anh: egg/eggs, potato/potatoes, berry/berries.
const COMPILED: [IngredientGroup, RegExp][] = RULES.map(([g, keys]) => [
  g,
  new RegExp(`(?<!\\p{L})(?:${keys.map(esc).join("|")})(?:es|s)?(?!\\p{L})`, "u"),
]);

export function ingredientGroup(name: string, usdaDescription?: string): IngredientGroup {
  for (const text of [name, usdaDescription]) {
    if (!text) continue;
    const s = text.normalize("NFC").toLowerCase();
    for (const [g, re] of COMPILED) if (re.test(s)) return g;
  }
  return "other";
}

/** Màu nền + hình đơn giản cho mỗi nhóm (vẽ SVG, cùng phong cách hình ở Home). */
const ART: Record<IngredientGroup, { bg: string; draw: ReactElement }> = {
  veg: { bg: "#E3F5E8", draw: <><path d="M9 23C9 13 15 8 24 8c0 9-5 15-15 15z" fill="#3DB36A" /><path d="M9 23l9-9" stroke="#E3F5E8" strokeWidth="1.6" strokeLinecap="round" /></> },
  fruit: { bg: "#FFE8E3", draw: <><circle cx="16" cy="18" r="7.5" fill="#F05D4F" /><path d="M16 11c0-2 1-3.5 2.5-4" stroke="#7A4B2A" strokeWidth="1.6" fill="none" strokeLinecap="round" /><path d="M17 10c2-2 5-1.5 5.5 0-2 1.5-4 1.5-5.5 0z" fill="#3DB36A" /></> },
  meat: { bg: "#FFE6E1", draw: <><path d="M7 15c0-5 6-7 11-6s8 4 7 8-6 7-11 6-7-3-7-8z" fill="#D9534F" /><ellipse cx="19" cy="15" rx="3" ry="2.4" fill="#FFE0D8" /></> },
  poultry: { bg: "#FFF0DC", draw: <><path d="M11 9c4-3 11 0 10 6s-6 7-9 5c-3-1-5-7-1-11z" fill="#E39A4C" /><path d="M13 19l-4 5" stroke="#F3E3C8" strokeWidth="3" strokeLinecap="round" /><circle cx="8" cy="25" r="2" fill="#F3E3C8" /></> },
  seafood: { bg: "#E2F0FF", draw: <><path d="M6 16c4-5 11-6 16 0-5 6-12 5-16 0z" fill="#3B82F6" /><path d="M22 16l5-4v8z" fill="#3B82F6" /><circle cx="11" cy="15" r="1.2" fill="#fff" /></> },
  egg: { bg: "#FFF6D6", draw: <><ellipse cx="16" cy="17" rx="7" ry="8.5" fill="#fff" stroke="#EADBB4" /><circle cx="16" cy="18" r="3.4" fill="#FFB703" /></> },
  dairy: { bg: "#E8F1FF", draw: <><path d="M11 10h10l2 4v11H9V14z" fill="#fff" stroke="#9DB7E8" /><path d="M11 10l1-3h8l1 3" fill="#9DB7E8" /><rect x="11" y="16" width="10" height="5" rx="1" fill="#6E93FF" /></> },
  grain: { bg: "#FFF1DD", draw: <><path d="M7 15c0-4 4-6 9-6s9 2 9 6v9H7z" fill="#E0A458" /><path d="M9 15c0-3 3-4.5 7-4.5s7 1.5 7 4.5v7H9z" fill="#F6D9A4" /></> },
  flour: { bg: "#F4EFE6", draw: <><path d="M10 9h12l2 16H8z" fill="#fff" stroke="#CDBFA6" /><path d="M10 9c2-2 10-2 12 0" stroke="#CDBFA6" fill="none" /><path d="M14 17l2-3 2 3-2 3z" fill="#E0A458" /></> },
  oil: { bg: "#FFF8D6", draw: <><path d="M14 6h4v4l3 3v12a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2V13l3-3z" fill="#F7C948" /><rect x="14" y="5" width="4" height="3" rx="1" fill="#7A9A3A" /><path d="M13 17h6" stroke="#FFF1B8" strokeWidth="1.6" strokeLinecap="round" /></> },
  spice: { bg: "#FFE9E0", draw: <><rect x="11" y="12" width="10" height="13" rx="3" fill="#F27B4F" /><path d="M11 12c0-3 2-5 5-5s5 2 5 5z" fill="#C8C8D0" /><circle cx="14" cy="9.5" r=".8" fill="#6B7280" /><circle cx="16" cy="8.6" r=".8" fill="#6B7280" /><circle cx="18" cy="9.5" r=".8" fill="#6B7280" /></> },
  nuts: { bg: "#F7EDE2", draw: <><path d="M12 8c4-1 7 2 6 5 0 1.5 2 2.5 2 5 0 4-5 7-8 5s-3-5-1-7c-2-3-2-7 1-8z" fill="#C8955C" /><path d="M13 12h3M13 19h3" stroke="#A9753F" strokeWidth="1.2" strokeLinecap="round" /></> },
  drink: { bg: "#E6F6FB", draw: <><path d="M10 9h12l-1.5 15a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z" fill="#fff" stroke="#8CC8DD" /><path d="M11 15h10l-1 9a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 12 24z" fill="#5BB8D6" /></> },
  other: { bg: "#EEF0F6", draw: <><circle cx="16" cy="16" r="9" fill="#fff" stroke="#C7CCE0" /><circle cx="16" cy="16" r="5" fill="#F5F6FB" stroke="#DDE1EE" /></> },
};

export function IngredientIcon({ name, usda, size = 32 }: { name: string; usda?: string; size?: number }) {
  const g = ingredientGroup(name, usda);
  const a = ART[g];
  return (
    <svg className="ing-icon" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={ft.groups[g]}>
      <title>{ft.groups[g]}</title>
      <rect width="32" height="32" rx="10" fill={a.bg} />
      {a.draw}
    </svg>
  );
}
