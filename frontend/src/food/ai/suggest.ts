/**
 * What Should I Eat Today? (roadmap Stage 10). Light context: question + profile (goals, preferences, foods to avoid)
 * + a few recent meals → Firebase AI Logic (Nano when available, else Cloud) → up to 3 suggestions.
 * AI only suggests dishes and main ingredients; nutrition (if the user wants it) is still computed by USDA + code.
 */
import { canonicalDishName, dishKey } from "../dishName";

export type MealSuggestion = { name: string; why: string; ingredients: string[] };

export const SUGGEST_PROMPT_VERSION = "suggest-v1";

export const SUGGEST_SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      maxItems: 3,
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Short common English dish name" },
          why: { type: "string", description: "One short sentence on why it fits the user's goal and preferences" },
          ingredients: { type: "array", maxItems: 6, items: { type: "string" }, description: "Main ingredients, short generic English names" },
        },
        required: ["name", "why", "ingredients"],
      },
    },
  },
  required: ["suggestions"],
};

export type SuggestContext = {
  question: string;
  goal: string;
  preferences: string[];
  avoid: string[];
  recentMeals: string[]; // recent dish names, newest first
};

export function suggestPrompt(c: SuggestContext): string {
  const line = (label: string, v: string | string[]) => {
    const s = Array.isArray(v) ? v.filter(Boolean).join(", ") : v.trim();
    return s ? `${label}: ${s}` : `${label}: not set`;
  };
  return [
    "Suggest up to 3 meals the user could eat today.",
    "Use simple home or restaurant dishes that are common in the United States.",
    "Never suggest a dish that contains anything in the avoid list.",
    "Prefer variety: do not repeat the recent meals.",
    "Do not give calories or nutrition numbers.",
    "",
    line("User question", c.question || "What should I eat today?"),
    line("Goal", c.goal),
    line("Preferences", c.preferences),
    line("Avoid", c.avoid),
    line("Recent meals", c.recentMeals.slice(0, 5)),
  ].join("\n");
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Parse + clean; drop suggestions containing foods to avoid (re-checked in code, the model is not fully trusted). */
export function parseSuggestions(j: unknown, avoid: string[]): MealSuggestion[] {
  const list = Array.isArray((j as { suggestions?: unknown })?.suggestions) ? (j as { suggestions: unknown[] }).suggestions : [];
  const bad = avoid.map((a) => a.trim().toLowerCase()).filter(Boolean);
  const hit = (s: string) => bad.some((b) => s.toLowerCase().includes(b));
  const seen = new Set<string>();
  const out: MealSuggestion[] = [];
  for (const x of list) {
    const o = (x ?? {}) as Record<string, unknown>;
    const name = canonicalDishName(str(o.name, 80));
    const ingredients = (Array.isArray(o.ingredients) ? o.ingredients : []).map((i) => str(i, 40).toLowerCase()).filter(Boolean).slice(0, 6);
    if (!name || seen.has(dishKey(name)) || hit(name) || ingredients.some(hit)) continue;
    seen.add(dishKey(name));
    out.push({ name, why: str(o.why, 200), ingredients });
    if (out.length === 3) break;
  }
  return out;
}
