/**
 * Engine cho app native (Android: Gemini Nano qua Firebase AI Logic; iOS sau này: Apple Foundation Models).
 * App native cài window.mimiNativeAI.run(task, payloadJson) và trả về JSON StepResult. Phần native tự ghi
 * execution theo nguồn SDK báo (response.inferenceSource).
 *
 * Cloud dự phòng qua web (30/11): APK bản thi dùng App Check debug provider, nên trên máy chưa đăng ký debug
 * token (điện thoại giám khảo) mọi lời gọi Gemini Cloud phía native bị Firebase từ chối. Khi lời gọi native lỗi
 * mà đang có mạng, engine gọi Gemini Cloud bằng Firebase AI Logic web của chính trang (App Check reCAPTCHA
 * Enterprise, như bản web). Nano trên máy vẫn chạy native như cũ; App Check vẫn bắt buộc, không có token chung.
 * Mọi lần gọi đều ghi vào S05 (earlierSteps) để thấy rõ đường đi.
 */
import type { InferenceStep } from "../types";
import type { FoodAIEngine, MealAnalysis, Normalized, StepResult } from "./engine";
import { StepError } from "./webHybridEngine";

async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

type Bridge = { run(task: string, payload: string): Promise<string>; nanoStatus?: () => Promise<string> };

/**
 * Giới hạn chờ phía web cho mỗi lời gọi native (30/11: tắt mạng trên Samsung, màn phân tích quay 4 phút).
 * App có giới hạn 45 giây mỗi lần gọi, nhưng một lời gọi SDK không có mạng có thể treo mà không hủy được.
 * Ảnh: Nano (45 s) + Cloud (45 s) trong app, cộng thêm chút dư.
 */
export const NATIVE_TIMEOUT_MS: Record<InferenceStep["task"], number> = {
  "image-analysis": 95_000, "ingredient-normalization": 50_000, "dish-pick": 25_000, "meal-suggestion": 50_000,
};
/** Mất mạng mà máy không có Gemini Nano sẵn sàng: báo ngay, không gọi app. */
export const OFFLINE_NO_NANO = "You're offline, and this phone can't analyze the photo on its own (Gemini Nano isn't ready). Connect to the internet and try again.";

function timeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`The app's AI took too long to answer (over ${Math.round(ms / 1000)} s).`)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
/** Engine Cloud dự phòng (bản live: webHybridEngine; bản thử: mockEngine). */
export type CloudFallback = () => Promise<FoodAIEngine>;

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

/** Lỗi do App Check (APK cài ngoài Google Play, debug token của máy chưa đăng ký) chứ không phải do ảnh hay model. */
export function isAppCheckError(msg: string): boolean {
  const m = msg.toLowerCase();
  return /app.?check|attestation|unauthenticated|permission_denied|\b40[13]\b/.test(m);
}

/** Trang (S03) nghe sự kiện này để báo ngay cho người dùng rằng đây là chuyện bình thường, không phải lỗi. */
export const APP_CHECK_FALLBACK_EVENT = "mimi:appcheck-fallback";
/** Bước S05 ghi lại lần chuyển sang Cloud web vì App Check (S04 hiện một dòng giải thích). */
export const isAppCheckFallbackStep = (s: InferenceStep) => s.status === "skipped" && s.provider === APP_PROVIDER;
const APP_PROVIDER = "Firebase AI Logic · Android app";

/** Đã biết là App Check: ghi "skipped" kèm một dòng giải thích ngắn cho người xem S05, không ghi như lỗi. */
function nativeFailed(task: InferenceStep["task"], ms: number, e: unknown): InferenceStep {
  const raw = e instanceof Error ? e.message : String(e);
  const appCheck = isAppCheckError(raw);
  if (appCheck && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(APP_CHECK_FALLBACK_EVENT));
  return {
    task,
    provider: APP_PROVIDER,
    model: "Gemini Cloud from the Android app",
    execution: "unknown",
    durationMs: ms,
    status: appCheck ? "skipped" : "error",
    error: appCheck
      ? "This APK is installed outside Google Play, so App Check can't verify the app's own Cloud call on this phone. Mimi asked Gemini Cloud through the web app instead (reCAPTCHA App Check)."
      : `${raw}. Mimi asked Gemini Cloud through the web app instead.`,
    at: new Date().toISOString(),
  };
}

/** Thêm các bước trước vào đầu earlierSteps của kết quả / lỗi Cloud. */
function prepend<T>(r: StepResult<T>, before: InferenceStep[]): StepResult<T> {
  return { ...r, earlierSteps: [...before, ...(r.earlierSteps ?? [])] };
}

async function cloudWithSteps<T>(cloud: () => Promise<StepResult<T>>, before: InferenceStep[]): Promise<StepResult<T>> {
  try {
    return prepend(await cloud(), before);
  } catch (e) {
    if (e instanceof StepError) e.earlierSteps.unshift(...before);
    throw e;
  }
}

/** Gọi native; lỗi (thường là Cloud bị App Check chặn) mà có mạng thì hỏi Cloud qua web. */
async function nativeThenCloud<T>(task: InferenceStep["task"], native: () => Promise<StepResult<T>>, cloud: (() => Promise<StepResult<T>>) | null): Promise<StepResult<T>> {
  const t0 = performance.now();
  try {
    return await native();
  } catch (e) {
    if (!cloud || !online()) throw e;
    return cloudWithSteps(cloud, [nativeFailed(task, Math.round(performance.now() - t0), e)]);
  }
}

export function nativeEngine(bridge: Bridge, fallback?: CloudFallback): FoodAIEngine {
  // Trạng thái Nano: nhớ khi đã AVAILABLE; chưa có (đang tải...) thì lần sau hỏi lại. Lỗi hay quá 3 giây thì coi như chưa có.
  let nano: Promise<boolean> | null = null;
  const nanoReady = () => (nano ??= bridge.nanoStatus ? timeout(bridge.nanoStatus(), 3_000).then((s) => { if (s !== "AVAILABLE") nano = null; return s === "AVAILABLE"; }, () => { nano = null; return false; }) : Promise.resolve(true));
  const call = async <T>(task: InferenceStep["task"], payload: unknown): Promise<StepResult<T>> => {
    if (!online() && !(await nanoReady())) throw new Error(OFFLINE_NO_NANO);
    return JSON.parse(await timeout(bridge.run(task, JSON.stringify(payload)), NATIVE_TIMEOUT_MS[task]));
  };
  const cloud = <T>(f: (e: FoodAIEngine) => Promise<StepResult<T>>) => (fallback ? async () => f(await fallback()) : null);
  return {
    name: "native",
    async analyzeMealImage(image, opts) {
      const draftOf = (m: MealAnalysis) => ({ dishName: m.dishName, ingredients: m.ingredients.filter((i) => i.visibleInImage).map((i) => i.displayName) });
      const r = await nativeThenCloud(
        "image-analysis",
        async () => call<MealAnalysis>("image-analysis", { mimeType: image.type || "image/jpeg", data: await blobToBase64(image), ...(opts?.cloudOnly ? { cloud: true } : {}), ...(opts?.draft ? { draft: opts.draft } : {}) }),
        cloud((e) => e.analyzeMealImage(image, { cloudOnly: true, draft: opts?.draft })),
      );
      // Nano chưa chắc chắn và Cloud phía native lỗi: app trả bản của Nano. Có mạng thì nhờ Cloud web sửa bản nháp đó.
      const nanoKeptAfterCloudError = r.step.execution === "local" && (r.earlierSteps ?? []).some((s) => s.status === "error");
      const check = cloud((e) => e.analyzeMealImage(image, { cloudOnly: true, draft: draftOf(r.value) }));
      if (!nanoKeptAfterCloudError || !check || !online()) return r;
      try {
        return prepend(await check(), [...(r.earlierSteps ?? []), { ...r.step, provider: r.step.provider + " · on-device unsure, asking Cloud from the web app" }]);
      } catch {
        return r; // Cloud web cũng lỗi: giữ kết quả Nano (S04 vẫn hỏi người dùng xác nhận).
      }
    },
    normalizeIngredients: (names) => nativeThenCloud("ingredient-normalization", () => call<Normalized>("ingredient-normalization", { names }), cloud((e) => e.normalizeIngredients(names))),
    // App Android dựng cùng prompt dish-pick-v1 (DishPick.kt) và trả {value: số món}.
    pickDish: (input) => nativeThenCloud("dish-pick", () => call<number>("dish-pick", input), cloud((e) => e.pickDish(input))),
  };
}
