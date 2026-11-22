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
import type { MealSuggestion } from "../food/ai/suggest";
import type { CalcOut } from "../food/nutritionApi";
import { NUTRIENT_KEYS, type InferenceStep } from "../food/types";
import { StepList } from "./FoodScan";
import "../styles/food.css";

const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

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
  const [est, setEst] = useState<Record<string, { calc?: CalcOut; unmatched?: string[]; error?: string; busy?: boolean }>>({});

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
                    <b>{s.name}</b>
                    {s.why && <span>{s.why}</span>}
                    <small>{s.ingredients.join(", ")}</small>
                    {e?.calc ? (
                      <p className="food__idea-n">
                        {NUTRIENT_KEYS.map((k) => {
                          const v = e.calc!.result.per_serving[k];
                          return <span key={k}>{ft.result[k === "kcal" ? "kcal" : k === "protein_g" ? "protein" : k === "carbs_g" ? "carbs" : "fat"]}: {v === undefined ? "—" : k === "kcal" ? Math.round(v) : v.toFixed(1)}{k === "kcal" ? "" : " g"}</span>;
                        })}
                        <small>{m.estNote(e.calc.source)}{e.unmatched?.length ? ` ${m.unmatched(e.unmatched.join(", "))}` : ""}</small>
                      </p>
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
