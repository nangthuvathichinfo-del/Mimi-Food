/**
 * App Android: kiểm tra Gemini Nano ngay khi mở app và yêu cầu Android tải luôn (người dùng muốn 30/11),
 * thay vì chờ tới màn Scan Food. Một trạng thái dùng chung cho cả app: màn Scan Food chỉ hiển thị tiến độ.
 * Trình duyệt thường (không có cầu nối native) thì không làm gì.
 */
type NanoBridge = { nanoStatus?: () => Promise<string>; nanoDownload?: (onProgress: (pct: number) => void) => Promise<string> };
export type NanoState = "checking" | "AVAILABLE" | "DOWNLOADABLE" | "DOWNLOADING" | "UNAVAILABLE" | "FAILED" | "OTHER";

let state: { st: NanoState; pct: number } = { st: "checking", pct: -1 };
const subs = new Set<() => void>();
const set = (st: NanoState, pct = state.pct) => { state = { st, pct }; subs.forEach((f) => f()); };
const bridge = () => (globalThis as unknown as { mimiNativeAI?: NanoBridge }).mimiNativeAI;

export const nanoState = () => state;
export function subscribeNano(f: () => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}

let downloading: Promise<void> | null = null;
/** Yêu cầu Android tải Nano (một lần cho cả app; gọi lại khi đang tải thì chỉ chờ tiếp). */
export function downloadNano(): Promise<void> {
  const b = bridge();
  if (!b?.nanoDownload) return Promise.resolve();
  set("DOWNLOADING", -1);
  downloading ??= b.nanoDownload((p) => set("DOWNLOADING", p))
    .then(() => set("AVAILABLE", 100), () => set("FAILED"))
    .finally(() => { downloading = null; });
  return downloading;
}

let started = false;
/** Gọi một lần lúc mở app: hỏi trạng thái Nano; có thể tải thì yêu cầu tải ngay. */
export async function startNanoEarly(): Promise<void> {
  const b = bridge();
  if (started || !b?.nanoStatus) {
    if (!b?.nanoStatus) set("OTHER");
    return;
  }
  started = true;
  try {
    const s = await b.nanoStatus();
    const st = (["AVAILABLE", "DOWNLOADABLE", "DOWNLOADING", "UNAVAILABLE"].includes(s) ? s : "OTHER") as NanoState;
    // DOWNLOADING: Android đã tải sẵn; gọi download để nhận phần trăm. DOWNLOADABLE: yêu cầu tải luôn.
    if (st === "DOWNLOADABLE" || st === "DOWNLOADING") return void downloadNano();
    set(st);
  } catch {
    set("OTHER");
  }
}
