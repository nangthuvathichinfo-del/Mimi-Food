/**
 * Gate 1 — kiểm chứng Gemini Nano chạy THẬT trên máy (Chrome Desktop) qua Firebase AI Logic.
 *
 * Trang độc lập, không cần đăng nhập Mimi, không gọi backend Mimi. Mọi bài thử chính chạy ở
 * InferenceMode.ONLY_ON_DEVICE: nếu máy không chạy được, SDK báo lỗi chứ không lặng lẽ sang cloud.
 * Kết quả gom thành một khối JSON để người thử sao chép hoặc tải về làm bằng chứng.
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

/** Thương hiệu trình duyệt. Chromium (không phải Google Chrome) có Prompt API giả: trả lời "available" rồi chỉ lặp lại câu hỏi. */
function brands(): string[] {
  const b = (navigator as unknown as { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  return b ? b.map((x) => x.brand) : [];
}
const isGoogleChrome = () => brands().includes("Google Chrome");
/** Câu trả lời giả của Chromium, hoặc câu trả lời chỉ lặp lại lời nhắc: không phải model thật. */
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
      ? "GATE 1 ĐẠT · Phương án A: Gemini Nano chạy trên máy cả chữ lẫn ảnh (inferenceSource = ON_DEVICE)."
      : "GATE 1 ĐẠT · Phương án B: Gemini Nano chạy chữ trên máy (ON_DEVICE). Ảnh chưa PASS: chạy bài 5 hoặc dùng cloud cho ảnh."
    : "Gate 1 chưa đạt: cần bài 1 (môi trường), 3 (chữ) và 4 (JSON) cùng PASS trên Google Chrome.";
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

// ---------- 1. Môi trường ----------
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
  log({ id: "env", title: "1. Môi trường Chrome và Prompt API", status: ok ? "pass" : "fail", detail });
  if (!lm) {
    log({
      id: "env-help",
      title: "Cách bật Gemini Nano",
      status: "info",
      detail:
        "Chrome Desktop 139+ → chrome://flags/#prompt-api-for-gemini-nano-multimodal-input = Enabled → khởi động lại Chrome → mở lại trang này qua https hoặc http://localhost.",
    });
  }
}

// ---------- 2. Tải model ----------
async function download() {
  const model = createHybridModel({ mode: InferenceMode.ONLY_ON_DEVICE, image: true });
  const bar = $<HTMLProgressElement>("dl");
  try {
    log({ id: "download", title: "2. Tải Gemini Nano về máy", status: "info", detail: "Đang tải hoặc khởi động model…" });
    await model.initializeDeviceModel((p) => (bar.value = p));
    const a = await languageModelApi()?.availability({ expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: ["en"] }] });
    log({ id: "download", title: "2. Tải Gemini Nano về máy", status: a === "available" ? "pass" : "info", detail: { availability_after: a } });
  } catch (e) {
    log({ id: "download", title: "2. Tải Gemini Nano về máy", status: "fail", detail: errText(e) });
  }
}

// ---------- 3. Bài thử chữ ----------
async function text() {
  const model = createHybridModel({ mode: InferenceMode.ONLY_ON_DEVICE, system: "You are Mimi, a concise food and nutrition assistant." });
  try {
    const prompt = "In one sentence, suggest a healthy breakfast that uses eggs and rice.";
    const r = await runHybrid(model, prompt);
    check("text", "3. Trả lời chữ trên máy (ONLY_ON_DEVICE)", r, prompt);
  } catch (e) {
    log({ id: "text", title: "3. Trả lời chữ trên máy (ONLY_ON_DEVICE)", status: "fail", detail: errText(e) });
  }
}

// ---------- 4. Bài thử JSON có ràng buộc (nền cho Scan Your Meal / What Should I Eat Today?) ----------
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
  const title = "4. Chuẩn hóa nguyên liệu → JSON trên máy (tác vụ local của phương án B)";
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
      /* để validJson = false */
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

// ---------- 5. Bài thử ảnh ----------
async function image() {
  const f = $<HTMLInputElement>("photo").files?.[0];
  const title = "5. Nhận diện ảnh bữa ăn trên máy (multimodal)";
  if (!f) {
    log({ id: "image", title, status: "skip", detail: "Chọn một ảnh bữa ăn (JPEG/PNG) rồi bấm lại." });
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

// ---------- 6. Cloud fallback (tùy chọn, cần cấu hình Firebase thật) ----------
async function cloud() {
  const title = "6. Cloud fallback (ONLY_IN_CLOUD, để so sánh)";
  if (!CLOUD_CONFIGURED) {
    log({ id: "cloud", title, status: "skip", detail: "Bản này build không có cấu hình Firebase thật, nên không gọi cloud. Sẽ kiểm ở Gate 2." });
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
