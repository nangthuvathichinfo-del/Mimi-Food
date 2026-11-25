/**
 * #BuildHybridAI 2026 — lớp Hybrid AI dùng chung cho Mimi Food Intelligence.
 *
 * Gọi Gemini Nano trên máy (Chrome Prompt API) qua Firebase AI Logic, và Gemini trên cloud khi
 * máy không chạy được. Mỗi kết quả trả kèm `source` lấy từ `response.inferenceSource` của SDK,
 * không tự đoán: ON_DEVICE chỉ hiện khi SDK thật sự chạy trên máy.
 *
 * Không đụng đến luồng AI cũ của Mimi (đọc hóa đơn, giá online, Ask Mimi vẫn đi qua backend Go).
 */
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  AgentPlatformBackend,
  InferenceSource,
  type GenerativeModel,
  type ModelParams,
  type Part,
} from "firebase/ai";
import { API_MODE, firebase } from "../lib/firebase";

export { InferenceMode, InferenceSource };
export type Source = "ON_DEVICE" | "IN_CLOUD" | "UNKNOWN";

const env = import.meta.env;
const APP_NAME = "mimi-hybrid";

/** Có cấu hình Firebase thật (project bật Firebase AI Logic) thì mới gọi được cloud. */
export const CLOUD_CONFIGURED = API_MODE === "live";

/**
 * App Firebase cho Hybrid AI.
 * - Bản live: dùng chính app Firebase của Mimi (đã có App Check, AI Logic bắt buộc App Check cho cloud).
 * - Bản mock / trang kiểm chứng: app riêng tên "mimi-hybrid" với giá trị giữ chỗ. Chỉ ONLY_ON_DEVICE chạy
 *   được khi đó và mọi lệnh gọi cloud sẽ hỏng, nên một kết quả thành công chắc chắn đến từ máy.
 */
function hybridApp(): FirebaseApp {
  const fb = firebase();
  if (fb) return fb.app;
  if (getApps().some((a) => a.name === APP_NAME)) return getApp(APP_NAME);
  return initializeApp({ apiKey: "on-device-only", projectId: "on-device-only", appId: "on-device-only" }, APP_NAME);
}

/** Model cloud mặc định cho phần fallback; đổi bằng VITE_HYBRID_CLOUD_MODEL. */
export const CLOUD_MODEL: string = env.VITE_HYBRID_CLOUD_MODEL || "gemini-3.5-flash-lite";

/**
 * Nhà cung cấp Gemini Cloud: "googleai" (Gemini Developer API, mặc định) hoặc "vertex" (Vertex AI Gemini API,
 * tính vào Google Cloud billing). Đặt bằng VITE_AI_BACKEND (deploy: AI_BACKEND=vertex). Nano trên máy không đổi.
 */
export const AI_BACKEND: "googleai" | "vertex" = env.VITE_AI_BACKEND === "vertex" ? "vertex" : "googleai";
const MAX_OUTPUT_TOKENS = 2048;
const backend = () => (AI_BACKEND === "vertex" ? new AgentPlatformBackend(env.VITE_AI_LOCATION || "global") : new GoogleAIBackend());

export type HybridOptions = {
  mode: InferenceMode;
  system?: string;
  /** Ngôn ngữ chữ vào/ra trên máy. Gemini Nano chỉ nhận một số ngôn ngữ; mặc định tiếng Anh. */
  languages?: string[];
  /** Có gửi ảnh cho model trên máy không. */
  image?: boolean;
  /** JSON Schema ràng buộc câu trả lời trên máy (Prompt API responseConstraint). */
  jsonSchema?: { [key: string]: unknown };
  inCloud?: Partial<ModelParams>;
};

export function createHybridModel(o: HybridOptions): GenerativeModel {
  const languages = o.languages ?? ["en"];
  const ai = getAI(hybridApp(), { backend: backend() });
  return getGenerativeModel(ai, {
    mode: o.mode,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: "text", languages }, ...(o.image ? [{ type: "image" as const }] : [])],
        expectedOutputs: [{ type: "text", languages }],
        ...(o.system ? { initialPrompts: [{ role: "system" as const, content: [{ type: "text" as const, value: o.system }] }] } : {}),
      },
      ...(o.jsonSchema ? { promptOptions: { responseConstraint: o.jsonSchema } } : {}),
    },
    inCloudParams: {
      model: CLOUD_MODEL,
      ...(o.system ? { systemInstruction: o.system } : {}),
      // Giới hạn token trả về: chặn chi phí chạy quá (checklist bảo mật mục 10). FoodResult cần < 1.000 token.
      generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, ...(o.jsonSchema ? { responseMimeType: "application/json", responseJsonSchema: o.jsonSchema } : {}) },
      ...o.inCloud,
    },
  });
}

export type HybridResult = { text: string; source: Source; ms: number; online: boolean };

export function toSource(s: unknown): Source {
  if (s === InferenceSource.ON_DEVICE) return "ON_DEVICE";
  if (s === InferenceSource.IN_CLOUD) return "IN_CLOUD";
  return "UNKNOWN";
}

export async function runHybrid(model: GenerativeModel, parts: string | Array<string | Part>): Promise<HybridResult> {
  const online = typeof navigator !== "undefined" ? navigator.onLine : true;
  const t0 = performance.now();
  const r = await model.generateContent(parts);
  const ms = Math.round(performance.now() - t0);
  return { text: r.response.text(), source: toSource(r.response.inferenceSource), ms, online };
}

/** Ảnh → Part inlineData JPEG (máy chỉ nhận JPEG/PNG; ảnh lớn được thu nhỏ). */
export async function imagePart(blob: Blob, maxSide = 1024): Promise<Part> {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const data = c.toDataURL("image/jpeg", 0.85).split(",")[1];
  return { type: "inlineData", inlineData: { mimeType: "image/jpeg", data } };
}

// ---------------- Chrome Prompt API thô (để chẩn đoán, không qua SDK) ----------------

type LM = {
  availability(o?: object): Promise<string>;
  params?(): Promise<Record<string, unknown>>;
};
export function languageModelApi(): LM | undefined {
  return (globalThis as unknown as { LanguageModel?: LM }).LanguageModel;
}
