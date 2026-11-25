/**
 * Hồ sơ thiết bị cho Gemini Nano (yêu cầu 23/11): mỗi máy nhớ nó có chạy được Nano không và Nano chạy
 * nhanh hay chậm. Máy mới, trình duyệt đã xóa dữ liệu / cài lại, hoặc Chrome lên bản mới thì kiểm tra lại.
 * Lưu trên máy (localStorage) và đồng bộ lên tài khoản (users/{uid}/food_devices/{id}).
 *
 * Hồ sơ chỉ để hiển thị và chọn cách chạy; nhãn "On-device" của mỗi lần quét vẫn lấy từ SDK (inferenceSource).
 */
import { apiGet, apiSend } from "../api/client";
import { API_MODE } from "../lib/firebase";
import { isGoogleChrome } from "./ai/webHybridEngine";

export type NanoStatus = "available" | "downloadable" | "downloading" | "unavailable" | "unsupported" | "unknown";
export type FoodDevice = {
  id: string;
  label: string;
  platform: "web" | "android";
  browser: string;
  browser_version: string;
  nano: NanoStatus;
  on_device_ms: number[];
  checked_at: string;
  updated_at?: string;
};

const ID_KEY = "mimi.device.id";
const PROFILE_KEY = "mimi.device.nano";
/** Nano chưa sẵn sàng (đang tải, có thể tải) thì kiểm tra lại sau chừng này; đã sẵn sàng hay không hỗ trợ thì giữ lâu hơn. */
const RECHECK_PENDING_MS = 10 * 60_000;
const RECHECK_STABLE_MS = 7 * 24 * 3600_000;

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* chế độ riêng tư: bỏ qua */ } };

function deviceId(): string {
  let id = read(ID_KEY);
  if (!id) {
    id = `web-${crypto.randomUUID()}`;
    write(ID_KEY, id);
  }
  return id;
}

function browserInfo(): { browser: string; version: string; label: string } {
  const brands = (navigator as unknown as { userAgentData?: { brands?: { brand: string; version: string }[]; platform?: string } }).userAgentData;
  const b = brands?.brands?.find((x) => !/Not.?A.?Brand|Chromium/i.test(x.brand)) ?? brands?.brands?.[0];
  const browser = b?.brand ?? (/Safari/i.test(navigator.userAgent) && !/Chrome/i.test(navigator.userAgent) ? "Safari" : "Browser");
  const version = b?.version ?? "";
  const os = brands?.platform || (/Windows/i.test(navigator.userAgent) ? "Windows" : /Mac/i.test(navigator.userAgent) ? "macOS" : /Android/i.test(navigator.userAgent) ? "Android" : /iPhone|iPad/i.test(navigator.userAgent) ? "iOS" : "");
  return { browser, version, label: [browser + (version ? ` ${version}` : ""), os].filter(Boolean).join(" · ") };
}

export function loadDevice(): FoodDevice | null {
  const raw = read(PROFILE_KEY);
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as FoodDevice;
    return d.id === deviceId() ? d : null;
  } catch {
    return null;
  }
}

function save(d: FoodDevice) {
  write(PROFILE_KEY, JSON.stringify(d));
  if (API_MODE === "live") apiSend<FoodDevice>("PUT", `/food/devices/${encodeURIComponent(d.id)}`, d).catch(() => undefined);
}

/** Cần kiểm tra lại: chưa có hồ sơ (máy mới / cài lại), Chrome đổi bản, hoặc hồ sơ đã cũ. */
export function needsCheck(d: FoodDevice | null): boolean {
  if (!d) return true;
  if (d.browser_version !== browserInfo().version) return true;
  const age = Date.now() - Date.parse(d.checked_at);
  const pending = d.nano === "downloadable" || d.nano === "downloading" || d.nano === "unknown";
  return !(age >= 0 && age < (pending ? RECHECK_PENDING_MS : RECHECK_STABLE_MS));
}

type LM = { availability(o?: unknown): Promise<string> };

async function nanoStatus(): Promise<NanoStatus> {
  if (API_MODE === "mock" || !isGoogleChrome()) return "unsupported";
  const lm = (globalThis as unknown as { LanguageModel?: LM }).LanguageModel;
  if (!lm) return "unsupported";
  try {
    // Mimi gửi ảnh cho Nano, nên hỏi đúng khả năng nhận ảnh; bản Chrome chưa hiểu tham số thì hỏi không tham số.
    const s = await lm.availability({ expectedInputs: [{ type: "image" }] }).catch(() => lm.availability());
    return (["available", "downloadable", "downloading", "unavailable"] as const).find((x) => x === s) ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** Kiểm tra máy này (nhanh, dưới 1 giây) và lưu hồ sơ; giữ lại thời gian chạy Nano đã đo. */
export async function checkDevice(): Promise<FoodDevice> {
  const prev = loadDevice();
  const info = browserInfo();
  const d: FoodDevice = {
    id: deviceId(), label: info.label, platform: "web", browser: info.browser, browser_version: info.version,
    nano: await nanoStatus(),
    on_device_ms: prev && prev.browser_version === info.version ? prev.on_device_ms : [],
    checked_at: new Date().toISOString(),
  };
  save(d);
  return d;
}

/** Hồ sơ hiện tại; kiểm tra lại khi cần. */
export async function currentDevice(): Promise<FoodDevice> {
  const d = loadDevice();
  return needsCheck(d) ? checkDevice() : d!;
}

/** Sau mỗi lần SDK báo phân tích ảnh chạy ON_DEVICE: ghi thời gian (giữ 5 lần gần nhất). */
export function recordOnDevice(ms: number): FoodDevice | null {
  const d = loadDevice();
  if (!d || !(ms > 0)) return d;
  const next = { ...d, nano: "available" as const, on_device_ms: [...d.on_device_ms, Math.round(ms)].slice(-5) };
  save(next);
  return next;
}

export const typicalSeconds = (d: FoodDevice) => {
  const xs = [...d.on_device_ms].sort((a, b) => a - b);
  return xs.length ? Math.round(xs[Math.floor(xs.length / 2)] / 1000) : null;
};

export const listDevices = () => apiGet<{ devices: FoodDevice[] }>("/food/devices");
