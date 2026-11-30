/**
 * #BuildHybridAI 2026 — shared Hybrid AI layer for Mimi AI.
 *
 * Calls Gemini Nano on device (Chrome Prompt API) through Firebase AI Logic, and Gemini in the cloud when
 * the device cannot run it. Every result carries `source` taken from the SDK's `response.inferenceSource`,
 * never guessed: ON_DEVICE is shown only when the SDK really ran on the device.
 *
 * Does not touch Mimi's older AI flows (receipt reading, online prices, Ask Mimi still go through the Go backend).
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

/** The cloud can only be called with a real Firebase config (project with Firebase AI Logic enabled). */
export const CLOUD_CONFIGURED = API_MODE === "live";

/**
 * App Firebase cho Hybrid AI.
 * - Live build: uses Mimi's own Firebase app (App Check already set up; AI Logic requires App Check for the cloud).
 * - Mock build / check page: a separate app named "mimi-hybrid" with placeholder values. Only ONLY_ON_DEVICE can run
 *   then and every cloud call fails, so a successful result is guaranteed to come from the device.
 */
function hybridApp(): FirebaseApp {
  const fb = firebase();
  if (fb) return fb.app;
  if (getApps().some((a) => a.name === APP_NAME)) return getApp(APP_NAME);
  return initializeApp({ apiKey: "on-device-only", projectId: "on-device-only", appId: "on-device-only" }, APP_NAME);
}

/** Default cloud model for the fallback; override with VITE_HYBRID_CLOUD_MODEL. */
export const CLOUD_MODEL: string = env.VITE_HYBRID_CLOUD_MODEL || "gemini-3.5-flash-lite";

/**
 * Gemini Cloud provider: "googleai" (Gemini Developer API, default) or "vertex" (Vertex AI Gemini API,
 * billed to Google Cloud). Set with VITE_AI_BACKEND (deploy: AI_BACKEND=vertex). On-device Nano is unchanged.
 */
export const AI_BACKEND: "googleai" | "vertex" = env.VITE_AI_BACKEND === "vertex" ? "vertex" : "googleai";
const MAX_OUTPUT_TOKENS = 2048;
const backend = () => (AI_BACKEND === "vertex" ? new AgentPlatformBackend(env.VITE_AI_LOCATION || "global") : new GoogleAIBackend());

export type HybridOptions = {
  mode: InferenceMode;
  system?: string;
  /** Text input/output language on device. Gemini Nano accepts only some languages; English by default. */
  languages?: string[];
  /** Whether images are sent to the on-device model. */
  image?: boolean;
  /** JSON Schema that constrains the on-device answer (Prompt API responseConstraint). */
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
      // Output token cap: stops runaway cost (security checklist item 10). FoodResult needs < 1,000 tokens.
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

/** Image → JPEG inlineData Part (the device accepts only JPEG/PNG; large images are downscaled). */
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

// ---------------- Raw Chrome Prompt API (for diagnostics, not through the SDK) ----------------

type LM = {
  availability(o?: object): Promise<string>;
  params?(): Promise<Record<string, unknown>>;
};
export function languageModelApi(): LM | undefined {
  return (globalThis as unknown as { LanguageModel?: LM }).LanguageModel;
}
