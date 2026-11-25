/**
 * USDA GIẢ cho bản thử dữ liệu mẫu (VITE_API_MODE=mock). Số liệu là DỮ LIỆU MẪU, không phải USDA:
 * mô tả luôn bắt đầu bằng "[Demo]" và data_type là "Demo", để không ai nhầm với số liệu thật.
 */
type N = { kcal?: number; protein_g?: number; carbs_g?: number; fat_g?: number };
type Row = { id: number; words: string[]; description: string; per: N };

const ROWS: Row[] = [
  { id: 9000001, words: ["egg"], description: "[Demo] Egg, whole, cooked", per: { kcal: 150, protein_g: 13, carbs_g: 1, fat_g: 11 } },
  { id: 9000002, words: ["bacon"], description: "[Demo] Bacon, cooked", per: { kcal: 540, protein_g: 37, carbs_g: 1, fat_g: 42 } },
  { id: 9000003, words: ["bread", "toast"], description: "[Demo] Bread, white, toasted", per: { kcal: 290, protein_g: 9, carbs_g: 54, fat_g: 4 } },
  { id: 9000004, words: ["butter"], description: "[Demo] Butter, salted", per: { kcal: 720, protein_g: 1, fat_g: 81 } },
  { id: 9000005, words: ["chicken"], description: "[Demo] Chicken breast, cooked", per: { kcal: 165, protein_g: 31, carbs_g: 0, fat_g: 4 } },
  { id: 9000006, words: ["rice"], description: "[Demo] Rice, white, cooked", per: { kcal: 130, protein_g: 3, carbs_g: 28, fat_g: 0 } },
  { id: 9000007, words: ["broccoli"], description: "[Demo] Broccoli, cooked", per: { kcal: 35, protein_g: 2, carbs_g: 7, fat_g: 0 } },
];

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });

export function mockNutrition(method: string, url: URL, init: RequestInit): Response | null {
  const p = url.pathname;
  if (method === "GET" && p === "/nutrition/search") {
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const hits = ROWS.filter((r) => r.words.some((w) => q.includes(w)));
    return json({
      query: q, source: "Demo data (not USDA)",
      candidates: hits.map((r) => ({ fdc_id: r.id, description: r.description, data_type: "Demo", per_100g: r.per,
        missing: (["kcal", "protein_g", "carbs_g", "fat_g"] as const).filter((k) => r.per[k] === undefined), score: 50 })),
    });
  }
  if (method === "POST" && p === "/nutrition/calculate") {
    const body = JSON.parse(String(init.body ?? "{}")) as { servings?: number; lines: { name: string; grams: number; fdc_id?: number }[] };
    const servings = body.servings && body.servings > 0 ? body.servings : 1;
    const keys = ["kcal", "protein_g", "carbs_g", "fat_g"] as const;
    const totals: N = {};
    const incomplete = new Set<string>();
    const lines = body.lines.map((l) => {
      const row = ROWS.find((r) => r.id === l.fdc_id);
      const nutrients: N = {};
      const missing: string[] = [];
      for (const k of keys) {
        const v = row?.per[k];
        if (v === undefined) {
          missing.push(k);
          incomplete.add(k);
          continue;
        }
        nutrients[k] = Math.round((l.grams / 100) * v * 10) / 10;
        totals[k] = (totals[k] ?? 0) + (l.grams / 100) * v;
      }
      return { name: l.name, grams: l.grams, fdc_id: l.fdc_id, nutrients, missing, match_status: row ? "matched" : "unmatched" };
    });
    const per: N = {};
    for (const k of keys) if (totals[k] !== undefined) { per[k] = Math.round((totals[k]! / servings) * 10) / 10; totals[k] = Math.round(totals[k]! * 10) / 10; }
    return json({
      source: "Demo data (not USDA)",
      sources: lines.filter((l) => l.match_status === "matched").map((l) => ({ fdc_id: l.fdc_id, description: ROWS.find((r) => r.id === l.fdc_id)!.description, data_type: "Demo", retrieved_at: new Date().toISOString() })),
      result: { lines, servings, totals, per_serving: per, incomplete: keys.filter((k) => incomplete.has(k)),
        calculation_version: "nutrition-calc/1", disclaimer: "Demo data — not USDA values." },
    });
  }
  return null;
}

// Mimi Food: feedback và profile giữ trong bộ nhớ của bản dữ liệu mẫu.
let mockProfile = { goal: "", preferences: [] as string[], avoid: [] as string[] };
export function mockFood(method: string, url: URL, init: RequestInit): Response | null {
  const p = url.pathname;
  const body = () => JSON.parse(String(init.body ?? "{}"));
  if (method === "PUT" && p.startsWith("/food/feedback/")) return json({ ...body(), scan_id: decodeURIComponent(p.slice(15)), created_at: new Date().toISOString() });
  if (method === "GET" && p === "/food/profile") return json(mockProfile);
  if (method === "PUT" && p === "/food/profile") {
    const b = body();
    mockProfile = { goal: String(b.goal ?? ""), preferences: b.preferences ?? [], avoid: b.avoid ?? [] };
    return json({ ...mockProfile, updated_at: new Date().toISOString() });
  }
  return null;
}
