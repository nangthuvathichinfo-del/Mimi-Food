/**
 * Chuẩn hoá tên món ăn (27/11). Một quy tắc cho mọi nguồn tên món: AI quét ảnh (Nano/Cloud, web và Android),
 * AI gợi ý "What should I eat today?", người dùng tự gõ, và Food History đã lưu.
 *
 * Quy tắc (bản thi chạy en-US):
 * 1. Bỏ khoảng trắng thừa, dấu ngoặc kép, dấu chấm cuối; đưa về dạng NFC.
 * 2. Bỏ phần mở đầu thừa: "a", "an", "the", "a plate/bowl/serving of", "homemade".
 * 3. Hai thành phần chính nối bằng "&"; món ăn kèm đứng sau "with"; món đặt trên dùng "on".
 *    ("Chicken and Rice" → "Chicken & Rice", "Eggs on Toast", "Oatmeal with Banana").
 * 4. Viết hoa chữ đầu mỗi từ (Title Case), trừ từ nối nhỏ (with, on, of, in, and, or, a, the…) không đứng đầu.
 *    Giữ nguyên từ viết hoa sẵn (BLT, BBQ) và từ có chữ hoa ở giữa (McDonald's).
 * 5. Tên có chữ tiếng Việt có dấu thì chỉ viết hoa chữ đầu (cách viết tiếng Việt): "phở bò" → "Phở bò".
 * 6. Biến thể quen của 5 món chọn sẵn quy về đúng tên chọn sẵn ("eggs and toast" → "Eggs on Toast").
 * Code tự làm, không gọi AI; không đổi nghĩa tên món.
 */

const SMALL = new Set(["a", "an", "and", "as", "at", "by", "for", "from", "in", "into", "n", "of", "on", "or", "over", "the", "to", "with"]);
const LEAD = /^(?:(?:a|an|the|some)\s+)?(?:(?:plate|bowl|dish|serving|portion|cup|slice|piece)s?\s+of\s+)?(?:homemade\s+)?/i;
const VI = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

/** Khoá so sánh: chữ thường, bỏ dấu, "&"/"and" như nhau, bỏ ký tự lạ. Dùng để gộp trùng. */
export function dishKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Biến thể (theo dishKey) → tên chuẩn của 5 món chọn sẵn (curated.ts) và bộ test Scan. */
const ALIASES: Record<string, string> = Object.fromEntries(
  (
    [
      ["Eggs on Toast", ["egg on toast", "eggs and toast", "egg and toast", "egg toast", "eggs toast", "eggs with toast", "toast with eggs", "toast with egg"]],
      ["Chicken & Rice with Broccoli", ["chicken rice and broccoli", "chicken and rice and broccoli", "chicken with rice and broccoli", "chicken broccoli and rice", "chicken broccoli rice", "chicken and broccoli with rice"]],
      ["Turkey Sandwich", ["sandwich with turkey", "turkey sandwhich", "sliced turkey sandwich"]],
      ["Salmon with Potatoes", ["salmon and potatoes", "salmon with potato", "salmon and potato", "salmon potatoes"]],
      ["Oatmeal with Banana", ["oatmeal with bananas", "oatmeal and banana", "oatmeal and bananas", "banana oatmeal", "oats with banana", "banana oats"]],
      ["Chicken & Rice", ["chicken with rice", "rice with chicken", "chicken rice"]],
    ] as const
  ).flatMap(([canon, vs]) => [[dishKey(canon), canon], ...vs.map((v) => [dishKey(v), canon])]),
);

function titleWord(w: string, first: boolean): string {
  if (!w) return w;
  // Giữ nguyên từ người/AI đã viết hoa có chủ ý: BLT, BBQ, McDonald's, PB&J.
  if (/[A-Z]/.test(w.slice(1))) return w;
  const lower = w.toLowerCase();
  if (!first && SMALL.has(lower)) return lower;
  // Từ có gạch nối: "stir-fry" → "Stir-Fry".
  return lower.split("-").map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p)).join("-");
}

/** Tên món theo quy tắc trên. Rỗng thì trả rỗng (nơi gọi tự chọn tên mặc định). */
export function canonicalDishName(raw: string): string {
  let s = (raw ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  s = s.replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, "").replace(/[.!。]+$/, "").trim();
  if (!s) return "";
  const stripped = s.replace(LEAD, "").trim();
  if (stripped) s = stripped;
  const alias = ALIASES[dishKey(s)];
  if (alias) return alias;
  if (VI.test(s)) return s[0].toLocaleUpperCase("vi") + s.slice(1);
  // AI đôi khi trả cả tên viết HOA: hạ về thường, chừa từ viết tắt ngắn (BLT, BBQ).
  if (!/[a-z]/.test(s)) s = s.split(" ").map((w) => (w.length > 3 ? w.toLowerCase() : w)).join(" ");
  s = s.replace(/\s+(?:and|'n'|n'|n)\s+/gi, " & ").replace(/\s*&\s*/g, " & ").replace(/\s*,\s*/g, ", ");
  return s
    .split(" ")
    .map((w, i) => titleWord(w, i === 0))
    .join(" ");
}

/** Chuẩn hoá + bỏ trùng (theo dishKey) + bỏ tên trùng với các tên trong `exclude`. Giữ thứ tự. */
export function uniqueDishNames(names: string[], exclude: string[] = []): string[] {
  const seen = new Set(exclude.map((x) => dishKey(canonicalDishName(x))));
  const out: string[] = [];
  for (const n of names) {
    const c = canonicalDishName(n);
    const k = dishKey(c);
    if (!c || !k || seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}
