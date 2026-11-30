/**
 * Gate 1 — verify that Gemini Nano REALLY runs on device (Chrome Desktop) through Firebase AI Logic.
 *
 * Standalone page: no Mimi sign-in, no calls to the Mimi backend. Every main test runs in
 * InferenceMode.ONLY_ON_DEVICE: if the device cannot run it, the SDK throws instead of silently using the cloud.
 * Results are collected into one JSON block that the tester can copy or download as evidence.
 */
import {
  CLOUD_CONFIGURED,
  CLOUD_MODEL,
  InferenceMode,
  createHybridModel,
  imagePart,
  languageModelApi,
  runHybrid,
  type HybridResult,
} from "./hybridModel";
import { SDK_VERSION } from "firebase/app";

type Row = { id: string; title: string; status: "pass" | "fail" | "skip" | "info"; detail: unknown; at: string };
const rows: Row[] = [];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function log(r: Omit<Row, "at">) {
  const row = { ...r, at: new Date().toISOString() };
  const i = rows.findIndex((x) => x.id === r.id);
  if (i >= 0) rows[i] = row;
  else rows.push(row);
  render();
}

/** Browser brand. Chromium (not Google Chrome) ships a fake Prompt API: it says "available" and only echoes the prompt. */
function brands(): string[] {
  const b = (navigator as unknown as { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  return b ? b.map((x) => x.brand) : [];
}
const isGoogleChrome = () => brands().includes("Google Chrome");
/** Chromium's fake answer, or an answer that only echoes the prompt: not a real model. */
function isEcho(output: string, prompt: string): boolean {
  return /just echoing back the input/i.test(output) || output.trim() === prompt.trim() || output.includes(prompt.slice(0, 60));
}

function chromeVersion(): number | null {
  const m = navigator.userAgent.match(/Chrome\/(\d+)/);
  return m ? Number(m[1]) : null;
}

function render() {
  $("results").innerHTML = rows
    .map(
      (r) => `<div class="row ${r.status}"><b>${r.status.toUpperCase()}</b> ${esc(r.title)}<pre>${esc(
        typeof r.detail === "string" ? r.detail : JSON.stringify(r.detail, null, 2),
      )}</pre></div>`,
    )
    .join("");
  $<HTMLTextAreaElement>("report").value = JSON.stringify(report(), null, 2);
  const pass = (id: string) => rows.some((r) => r.id === id && r.status === "pass");
  const ok = pass("env") && pass("text") && pass("json");
  $("verdict").textContent = ok
    ? pass("image")
      ? "GATE 1 PASSED · Plan A: Gemini Nano runs on device for both text and images (inferenceSource = ON_DEVICE)."
      : "GATE 1 PASSED · Plan B: Gemini Nano runs text on device (ON_DEVICE). Image not PASS yet: run test 5 or use the cloud for images."
    : "Gate 1 not passed: tests 1 (environment), 3 (text) and 4 (JSON) must all PASS on Google Chrome.";
  $("verdict").className = ok ? "verdict pass" : "verdict";
}

function report() {
  return {
    gate: "BuildHybridAI-Gate1-OnDevice",
    page_version: "1",
    generated_at: new Date().toISOString(),
    user_agent: navigator.userAgent,
    chrome_major: chromeVersion(),
    firebase_js_sdk: SDK_VERSION,
    secure_context: window.isSecureContext,
    origin: location.origin,
    cloud_configured: CLOUD_CONFIGURED,
    cloud_model: CLOUD_MODEL,
    results: rows,
  };
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
const errText = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));

function check(id: string, title: string, r: HybridResult, prompt: string, extra: Record<string, unknown> = {}) {
  const echo = isEcho(r.text, prompt);
  const chrome = isGoogleChrome();
  log({
    id,
    title,
    status: r.source === "ON_DEVICE" && !echo && chrome && r.text.trim().length > 0 ? "pass" : "fail",
    detail: { inferenceSource: r.source, google_chrome: chrome, echo_stub: echo, latency_ms: r.ms, navigator_onLine: r.online, ...extra, output: r.text },
  });
}

// ---------- 1. Environment ----------
async function env() {
  const v = chromeVersion();
  const lm = languageModelApi();
  const detail: Record<string, unknown> = {
    chrome_major: v,
    chrome_ok: v !== null && v >= 139,
    brands: brands(),
    google_chrome: isGoogleChrome(),
    secure_context: window.isSecureContext,
    LanguageModel_in_window: Boolean(lm),
  };
  if (lm) {
    const probe = async (o: object) => {
      try {
        return await lm.availability(o);
      } catch (e) {
        return "error: " + errText(e);
      }
    };
    detail.availability_text_en = await probe({ expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: ["en"] }] });
    detail.availability_text_vi = await probe({ expectedInputs: [{ type: "text", languages: ["vi"] }], expectedOutputs: [{ type: "text", languages: ["vi"] }] });
    detail.availability_image_en = await probe({ expectedInputs: [{ type: "text", languages: ["en"] }, { type: "image" }], expectedOutputs: [{ type: "text", languages: ["en"] }] });
    try {
      detail.params = lm.params ? await lm.params() : "n/a";
    } catch (e) {
      detail.params = "error: " + errText(e);
    }
  }
  const ok = Boolean(lm) && detail.chrome_ok === true && window.isSecureContext && isGoogleChrome();
  log({ id: "env", title: "1. Chrome environment and Prompt API", status: ok ? "pass" : "fail", detail });
  if (!lm) {
    log({
      id: "env-help",
      title: "How to enable Gemini Nano",
      status: "info",
      detail:
        "Chrome Desktop 139+ → chrome://flags/#prompt-api-for-gemini-nano-multimodal-input = Enabled → restart Chrome → reopen this page over https or http://localhost.",
    });
  }
}

// ---------- 2. Download the model ----------
async function download() {
  const model = createHybridModel({ mode: InferenceMode.ONLY_ON_DEVICE, image: true });
  const bar = $<HTMLProgressElement>("dl");
  try {
    log({ id: "download", title: "2. Download Gemini Nano to the device", status: "info", detail: "Downloading or starting the model…" });
    await model.initializeDeviceModel((p) => (bar.value = p));
    const a = await languageModelApi()?.availability({ expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: ["en"] }] });
    log({ id: "download", title: "2. Download Gemini Nano to the device", status: a === "available" ? "pass" : "info", detail: { availability_after: a } });
  } catch (e) {
    log({ id: "download", title: "2. Download Gemini Nano to the device", status: "fail", detail: errText(e) });
  }
}

// ---------- 3. Text test ----------
async function text() {
  const model = createHybridModel({ mode: InferenceMode.ONLY_ON_DEVICE, system: "You are Mimi, a concise food and nutrition assistant." });
  try {
    const prompt = "In one sentence, suggest a healthy breakfast that uses eggs and rice.";
    const r = await runHybrid(model, prompt);
    check("text", "3. Text answer on device (ONLY_ON_DEVICE)", r, prompt);
  } catch (e) {
    log({ id: "text", title: "3. Text answer on device (ONLY_ON_DEVICE)", status: "fail", detail: errText(e) });
  }
}

// ---------- 4. Constrained JSON test (basis for Scan Your Meal / What Should I Eat Today?) ----------
const MEAL_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          usda_query: { type: "string" },
          grams: { type: "number" },
          preparation_state: { type: "string", enum: ["raw", "cooked", "unknown"] },
        },
        required: ["name", "usda_query", "grams", "preparation_state"],
      },
    },
  },
  required: ["items"],
};

async function json() {
  const model = createHybridModel({ mode: InferenceMode.ONLY_ON_DEVICE, jsonSchema: MEAL_SCHEMA });
  const title = "4. Ingredient normalization → JSON on device (plan B local task)";
  try {
    const prompt =
      "Normalize these meal ingredients for a USDA FoodData Central lookup. For each, give the English name, a short USDA search query, the weight in grams, and whether it is raw or cooked: 2 fried eggs, 2 slices bacon, 1 slice whole wheat toast, a little butter.";
    const r = await runHybrid(model, prompt);
    let parsed: unknown = null;
    let validJson = false;
    try {
      parsed = JSON.parse(r.text);
      validJson = Array.isArray((parsed as { items?: unknown }).items);
    } catch {
      /* leave validJson = false */
    }
    log({
      id: "json",
      title,
      status: r.source === "ON_DEVICE" && validJson && isGoogleChrome() && !isEcho(r.text, prompt) ? "pass" : "fail",
      detail: { inferenceSource: r.source, google_chrome: isGoogleChrome(), latency_ms: r.ms, valid_json: validJson, navigator_onLine: r.online, parsed: parsed ?? r.text },
    });
  } catch (e) {
    log({ id: "json", title, status: "fail", detail: errText(e) });
  }
}

// ---------- 5. Image test ----------
async function image() {
  const f = $<HTMLInputElement>("photo").files?.[0];
  const title = "5. Meal photo recognition on device (multimodal)";
  if (!f) {
    log({ id: "image", title, status: "skip", detail: "Choose a meal photo (JPEG/PNG) and run again." });
    return;
  }
  const model = createHybridModel({ mode: InferenceMode.ONLY_ON_DEVICE, image: true, jsonSchema: MEAL_SCHEMA });
  try {
    const prompt = "List the foods visible in this photo, each with an estimated weight in grams, a short USDA FoodData Central search query, and whether it is raw or cooked.";
    const r = await runHybrid(model, [prompt, await imagePart(f)]);
    check("image", title, r, prompt, { file_type: f.type, file_kb: Math.round(f.size / 1024) });
  } catch (e) {
    log({ id: "image", title, status: "fail", detail: errText(e) });
  }
}

// ---------- 6. Cloud fallback (optional, needs a real Firebase config) ----------
async function cloud() {
  const title = "6. Cloud fallback (ONLY_IN_CLOUD, for comparison)";
  if (!CLOUD_CONFIGURED) {
    log({ id: "cloud", title, status: "skip", detail: "This build has no real Firebase config, so the cloud is not called. Checked in Gate 2." });
    return;
  }
  try {
    const r = await runHybrid(createHybridModel({ mode: InferenceMode.ONLY_IN_CLOUD }), "Say hello in five words.");
    log({ id: "cloud", title, status: r.source === "IN_CLOUD" ? "pass" : "fail", detail: { inferenceSource: r.source, latency_ms: r.ms, output: r.text } });
  } catch (e) {
    log({ id: "cloud", title, status: "fail", detail: errText(e) });
  }
}

const bind = (id: string, fn: () => Promise<void>) =>
  $(id).addEventListener("click", async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    try {
      await fn();
    } finally {
      b.disabled = false;
    }
  });

bind("btn-env", env);
bind("btn-dl", download);
bind("btn-text", text);
bind("btn-json", json);
bind("btn-image", image);
bind("btn-cloud", cloud);
$("btn-copy").addEventListener("click", () => void navigator.clipboard.writeText($<HTMLTextAreaElement>("report").value));
$("btn-save").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([$<HTMLTextAreaElement>("report").value], { type: "application/json" }));
  a.download = `mimi-gate1-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  a.click();
});
void env();
