/**
 * What Should I Eat Today? (roadmap Stage 10) — thay màn "Coming soon".
 * Profile (mục tiêu, sở thích, món tránh) lưu trên máy chủ; bữa gần đây lấy từ Food History trên máy.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Sparkles } from "lucide-react";
import { MainFrame, TopBar } from "../components/AppShell";
import { ft } from "../i18n/food";
import { useAuth } from "../lib/auth";
import { getProfile, putProfile, type FoodProfile } from "../food/foodApi";
import { listMeals } from "../food/history";
import { estimateSuggestion, suggestMeals } from "../food/mealIdeas";
import { DishArt, IdeaArt } from "../food/DishArt";
import { IngredientIcon } from "../food/IngredientIcon";
import { CURATED, curatedNutrition, type CuratedDish } from "../food/curated";
import type { MealSuggestion } from "../food/ai/suggest";
import type { CalcOut } from "../food/nutritionApi";
import { NUTRIENT_KEYS, type InferenceStep } from "../food/types";
import { StepList } from "./FoodScan";
import "../styles/food.css";

const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
type Est = { calc?: CalcOut; unmatched?: string[]; error?: string; busy?: boolean };
const LABEL = { kcal: "kcal", protein_g: "protein", carbs_g: "carbs", fat_g: "fat" } as const;

function Nutrition({ e }: { e: Est }) {
  if (!e.calc) return null;
  return (
    <p className="food__idea-n">
      {NUTRIENT_KEYS.map((k) => {
        const v = e.calc!.result.per_serving[k];
        return <span key={k}>{ft.result[LABEL[k]]}: {v === undefined ? "—" : k === "kcal" ? Math.round(v) : v.toFixed(1)}{k === "kcal" ? "" : " g"}</span>;
      })}
      <small>{ft.ideas.estNote(e.calc.source)}{e.unmatched?.length ? ` ${ft.ideas.unmatched(e.unmatched.join(", "))}` : ""}</small>
    </p>
  );
}

/** Một món chọn sẵn: nguyên liệu + gram, các bước, và dinh dưỡng USDA khi người dùng bấm xem. */
function CuratedCard({ d }: { d: CuratedDish }) {
  const m = ft.ideas;
  const [e, setE] = useState<Est>({});
  async function load() {
    setE({ busy: true });
    try { setE(await curatedNutrition(d)); } catch (x) { setE({ error: x instanceof Error ? x.message : String(x) }); }
  }
  const fdc = new Map((e.calc?.result.lines ?? []).map((l) => [l.name, l.fdc_id]));
  return (
    <li className="food__row food__pick">
      <div className="food__pick-head">
        <DishArt id={d.id} />
        <div><b>{d.name}</b><small>{m.serving} · {m.minutes(d.minutes)}</small></div>
      </div>
      <details>
        <summary>{m.recipe}</summary>
        <ul className="food__pick-ing">
          {d.ingredients.map((i) => {
            const id = fdc.get(i.name);
            return <li key={i.name}><span className="food__ing-name"><IngredientIcon name={i.name} size={24} />{i.name}</span><span>{i.grams} g{id ? ` · ${m.fdc(id)}` : ""}</span></li>;
          })}
        </ul>
        <ol className="food__pick-steps">{d.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <small>{m.assumed}</small>
      </details>
      {e.calc ? <Nutrition e={e} /> : e.error ? <p className="food__warn">{e.error}</p> : (
        <button type="button" className="link15" disabled={e.busy} onClick={load}>{e.busy ? m.estimating : m.nutrition}</button>
      )}
    </li>
  );
}

export function MealIdeas() {
  const { session } = useAuth();
  const m = ft.ideas;
  const [profile, setProfile] = useState<FoodProfile>({ goal: "", preferences: [], avoid: [] });
  const [prefs, setPrefs] = useState("");
  const [avoid, setAvoid] = useState("");
  const [question, setQuestion] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ list: MealSuggestion[]; steps: InferenceStep[] } | null>(null);
  const [est, setEst] = useState<Record<string, Est>>({});

  useEffect(() => {
    getProfile().then((p) => { setProfile(p); setPrefs(p.preferences.join(", ")); setAvoid(p.avoid.join(", ")); }).catch(() => undefined);
    if (session) listMeals(session.uid).then((ms) => setRecent(ms.slice(0, 5).map((x) => x.dishName))).catch(() => undefined);
  }, [session]);

  async function ask() {
    setBusy(true);
    setError(null);
    setEst({});
    const p: FoodProfile = { goal: profile.goal.trim(), preferences: list(prefs), avoid: list(avoid) };
    putProfile(p).catch(() => undefined); // nhớ cho lần sau; lỗi lưu không chặn gợi ý
    try {
      const r = await suggestMeals({ question, goal: p.goal, preferences: p.preferences, avoid: p.avoid, recentMeals: recent });
      setOut({ list: r.value, steps: [...(r.earlierSteps ?? []), r.step] });
    } catch (e) {
      setOut(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function estimate(s: MealSuggestion) {
    setEst((x) => ({ ...x, [s.name]: { busy: true } }));
    try {
      const r = await estimateSuggestion(s);
      setEst((x) => ({ ...x, [s.name]: r }));
    } catch (e) {
      setEst((x) => ({ ...x, [s.name]: { error: e instanceof Error ? e.message : String(e) } }));
    }
  }

  return (
    <MainFrame nav={false}>
      <TopBar title={m.title} variant="sub" />
      <div className="food page">
        <p className="food__sub">{m.sub}</p>
        <h3 className="food__sec">{m.picks}</h3>
        <ul className="food__ideas">{CURATED.map((d) => <CuratedCard key={d.id} d={d} />)}</ul>
        <h3 className="food__sec">{m.more}</h3>
        <p className="food__tip">{m.moreSub}</p>
        <label className="food__field"><span>{m.goal}</span>
          <input value={profile.goal} onChange={(e) => setProfile({ ...profile, goal: e.target.value })} placeholder={m.goalPh} maxLength={80} /></label>
        <label className="food__field"><span>{m.prefs}</span>
          <input value={prefs} onChange={(e) => setPrefs(e.target.value)} placeholder={m.prefsPh} /></label>
        <label className="food__field"><span>{m.avoid}</span>
          <input value={avoid} onChange={(e) => setAvoid(e.target.value)} placeholder={m.avoidPh} /></label>
        <label className="food__field"><span>{m.question}</span>
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={m.questionPh} maxLength={200} /></label>
        <p className="food__tip">{recent.length ? m.recent(recent.join(", ")) : m.noRecent}</p>
        <button type="button" className="btn btn--primary btn--block btn--lg" disabled={busy} onClick={ask}>
          {busy ? <Loader2 size={20} className="spin" aria-hidden /> : <Sparkles size={20} aria-hidden />} {m.ask}
        </button>
        {error && <p className="food__notice" role="alert">{error}</p>}
        {out && (
          <>
            <ul className="food__ideas">
              {out.list.map((s) => {
                const e = est[s.name];
                return (
                  <li key={s.name} className="food__row">
                    <div className="food__pick-head">
                      <IdeaArt />
                      <div><b>{s.name}</b>{s.why && <span>{s.why}</span>}</div>
                    </div>
                    <ul className="food__ing-chips">
                      {s.ingredients.map((g) => <li key={g}><IngredientIcon name={g} size={20} />{g}</li>)}
                    </ul>
                    {e?.calc ? (
                      <Nutrition e={e} />
                    ) : e?.error ? (
                      <p className="food__warn">{e.error}</p>
                    ) : (
                      <button type="button" className="link15" disabled={e?.busy} onClick={() => estimate(s)}>{e?.busy ? m.estimating : m.estimate}</button>
                    )}
                  </li>
                );
              })}
            </ul>
            <section className="food__how"><h3>{ft.result.how}</h3><StepList steps={out.steps} /></section>
          </>
        )}
        <Link className="btn btn--quiet btn--block" to="/food/scan">{m.scan}</Link>
      </div>
    </MainFrame>
  );
}
