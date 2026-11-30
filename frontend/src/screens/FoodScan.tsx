/**
 * #BuildHybridAI 2026 — Mimi AI Scan (S01) và Scan Food (S02–S05), theo bản thiết kế bàn giao 17/11.
 * Scan Receipt giữ nguyên luồng cũ (/scan). Scan Food không tạo giao dịch, không trừ kho.
 */
import { IngredientIcon } from "../food/IngredientIcon";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { Camera, Check, ChevronRight, ChevronUp, Cpu, Cloud, History, ImagePlus, Loader2, Pencil, Plus, Receipt, Trash2, Utensils, X } from "lucide-react";
import { MainFrame, TopBar } from "../components/AppShell";
import { ft } from "../i18n/food";
import { OfflineError } from "../api/client";
import { downloadNano, nanoState, startNanoEarly, subscribeNano } from "../food/nanoEarly";
import { APP_CHECK_FALLBACK_EVENT, isAppCheckFallbackStep } from "../food/ai/nativeEngine";
import { compressReceiptImage, grabFrame } from "../lib/image";
import { SYSTEM_CAMERA, useCamera } from "../lib/camera";
import { useAuth } from "../lib/auth";
import { analyzeMeal, AnalysisError, manualRow, type ReviewRow, type Stage } from "../food/pipeline";
import { prepareOnDevice } from "../food/ai/webHybridEngine";
import type { AnalyzeOpts } from "../food/ai/engine";
import { checkDevice, currentDevice, recordOnDevice, typicalSeconds, type FoodDevice } from "../food/device";
import { calculateNutrition, searchFoods, type CalcOut } from "../food/nutritionApi";
import { saveMeal, thumbnail } from "../food/history";
import { canonicalDishName, dishKey } from "../food/dishName";
import { putFeedback } from "../food/foodApi";
import { FOOD_PROMPT_VERSION } from "../food/ai/foodResult";
import { NUTRIENT_KEYS, type InferenceStep, type NutrientKey, type Nutrients } from "../food/types";
import "../styles/food.css";

// ---------------- S01 · Mimi AI Scan ----------------

export function ScanChooser() {
  const nav = useNavigate();
  return (
    <MainFrame nav={false}>
      <div className="food food--sheet" role="dialog" aria-labelledby="scan-chooser-title">
        <div className="food__sheet-head">
          <h1 id="scan-chooser-title">{ft.chooser.title}</h1>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => (history.length > 1 ? nav(-1) : nav("/"))}>
            <X size={24} aria-hidden />
          </button>
        </div>
        <Link to="/scan" className="food__choice">
          <span className="food__choice-icon food__choice-icon--blue"><Receipt size={28} aria-hidden /></span>
          <span><b>{ft.chooser.receipt}</b><small>{ft.chooser.receiptSub}</small></span>
          <ChevronRight size={22} aria-hidden />
        </Link>
        <Link to="/food/scan" className="food__choice">
          <span className="food__choice-icon food__choice-icon--orange"><Utensils size={28} aria-hidden /></span>
          <span><b>{ft.chooser.food}</b><small>{ft.chooser.foodSub}</small></span>
          <ChevronRight size={22} aria-hidden />
        </Link>
        <Link to="/food/history" className="food__link"><History size={18} aria-hidden /> {ft.chooser.history}</Link>
      </div>
    </MainFrame>
  );
}

// ---------------- S02–S05 · Scan Food ----------------

const MAX_BYTES = 15 * 1024 * 1024;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
/** Kiểm 12 byte đầu (magic bytes): JPEG, PNG, WebP, HEIC/HEIF. Loại file đổi đuôi hoặc khai sai MIME. */
async function looksLikeImage(f: Blob): Promise<boolean> {
  const b = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  const s = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  return (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) || (b[0] === 0x89 && s(1, 4) === "PNG") ||
    (s(0, 4) === "RIFF" && s(8, 12) === "WEBP") || s(4, 8) === "ftyp";
}

type Phase =
  | { k: "pick" }
  | { k: "analyzing"; stage: Stage; error?: string; steps?: InferenceStep[] }
  | { k: "review" }
  | { k: "result"; calc: CalcOut; at: string };

export function FoodScan() {
  const nav = useNavigate();
  const { session } = useAuth();
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ k: "pick" });
  const [dish, setDish] = useState("");
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [steps, setSteps] = useState<InferenceStep[]>([]);
  const [alts, setAlts] = useState<{ list: string[]; confirm: boolean }>({ list: [], confirm: false });
  // Stage 9: kết quả AI ban đầu, để biết người dùng xác nhận hay sửa (chỉ để đánh giá, không huấn luyện).
  const [pred, setPred] = useState<{ scanId: string; name: string; ingredients: string[]; sent: boolean } | null>(null);
  const [servings, setServings] = useState(1);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [waitOnline, setWaitOnline] = useState(false); // bấm Tính lúc mất mạng: có mạng lại thì tự tính
  const run = useRef(0); // phiên phân tích; Hủy làm phiên cũ bị bỏ qua

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  // Nạp sẵn Gemini Nano khi mở S02 (model đã tải thì Chrome nạp vào RAM trong lúc người dùng chọn ảnh),
  // để bấm Phân tích là chạy ngay. Không chờ; không có Nano thì không làm gì.
  useEffect(() => { void prepareOnDevice(undefined, 0); }, []);
  // Hồ sơ thiết bị: máy mới / cài lại / Chrome đổi bản thì kiểm tra lại khả năng chạy Gemini Nano.
  const native = Boolean((globalThis as unknown as { mimiNativeAI?: unknown }).mimiNativeAI);
  const [device, setDevice] = useState<FoodDevice | null | "checking">(native ? null : "checking");
  useEffect(() => { if (!native) currentDevice().then(setDevice, () => setDevice(null)); }, [native]);
  const recheck = () => { setDevice("checking"); checkDevice().then(setDevice, () => setDevice(null)); };

  async function onFile(f: File | undefined) {
    setNotice(null);
    if (!f) return;
    if (f.type && !OK_TYPES.includes(f.type)) return setNotice(ft.pick.badType);
    if (f.size > MAX_BYTES) return setNotice(ft.pick.tooBig);
    if (!(await looksLikeImage(f))) return setNotice(ft.pick.badType); // chặn file đổi đuôi trước khi tới AI
    void prepareOnDevice(undefined, 0); // cử chỉ người dùng: Chrome được phép tải Nano nếu chưa có
    try {
      const blob = await compressReceiptImage(f); // thu nhỏ, bỏ EXIF (vị trí GPS) ngay trên máy
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setNotice(ft.pick.readFail);
    }
  }

  async function analyze(opts?: AnalyzeOpts) {
    // Nhờ Cloud kiểm tra: giữ lại lần Nano trước đó để S05 hiện đủ đường đi (Nano → Cloud).
    const prior = opts?.cloudOnly ? steps.filter((x) => x.task === "image-analysis") : [];
    if (!photo) return;
    const id = ++run.current;
    setSaved(false);
    setPhase({ k: "analyzing", stage: "preparing" });
    await prepareOnDevice(); // cử chỉ người dùng: Chrome nạp Gemini Nano nếu có
    try {
      const a = await analyzeMeal(photo.blob, (stage) => id === run.current && setPhase({ k: "analyzing", stage }), opts);
      if (id !== run.current) return;
      setDish(a.draft.suggestedDishName);
      setRows(a.rows);
      setSteps([...prior.map((x) => ({ ...x, provider: x.provider + " · draft sent to Cloud" })), ...a.draft.inferenceSteps]);
      setAlts({ list: a.alternatives, confirm: a.needsConfirmation });
      const img = [...a.draft.inferenceSteps].reverse().find((x) => x.task === "image-analysis");
      if (!native && img?.execution === "local") setDevice(recordOnDevice(img.durationMs));
      setPred({ scanId: a.draft.scanId, name: a.draft.suggestedDishName, ingredients: a.rows.map((r) => r.displayName), sent: false });
      setPhase({ k: "review" });
    } catch (e) {
      if (id !== run.current) return;
      setPhase({ k: "analyzing", stage: "analyzing", error: e instanceof Error ? e.message : String(e), steps: e instanceof AnalysisError ? e.steps : [] });
    }
  }

  async function calculate(n = servings, list = rows) {
    setBusy(true);
    setNotice(null);
    setWaitOnline(false);
    try {
      const lines = list.filter((r) => r.include).map((r) => ({ name: r.displayName, grams: r.estimatedGrams, ...(r.fdc ? { fdc_id: r.fdc.fdc_id } : {}) }));
      if (!lines.length) return setNotice(ft.review.noneIncluded);
      const calc = await calculateNutrition(lines, n);
      setPhase({ k: "result", calc, at: new Date().toISOString() });
      sendFeedback();
    } catch (e) {
      if (e instanceof OfflineError) setWaitOnline(true);
      setNotice(e instanceof OfflineError ? ft.review.offlineCalc : e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Mất mạng ở màn xem lại (30/11): kết quả quét vẫn giữ trên màn hình. Có mạng lại thì tự ghép USDA cho các dòng
   * bị lỗi mất mạng, và nếu người dùng đã bấm Tính dinh dưỡng lúc mất mạng thì tự tính luôn.
   */
  async function resumeOnline() {
    const next = await Promise.all(rows.map(async (r) => {
      if (r.matchError !== ft.review.offlineMatch) return r;
      try {
        const out = await searchFoods(r.searchName || r.displayName, r.preparationState);
        return { ...r, candidates: out.candidates, fdc: out.candidates[0], matchError: out.candidates.length ? undefined : ft.review.noMatch };
      } catch {
        return r;
      }
    }));
    setRows(next);
    if (waitOnline) await calculate(servings, next);
  }
  useEffect(() => {
    if (phase.k !== "review") return;
    const h = () => void resumeOnline();
    window.addEventListener("online", h);
    return () => window.removeEventListener("online", h);
  });

  /** Ghi một lần mỗi lần quét: người dùng giữ nguyên (correct) hay sửa (edited) kết quả AI. Lỗi thì bỏ qua. */
  function sendFeedback() {
    if (!pred || pred.sent) return;
    const finalIngredients = rows.filter((r) => r.include).map((r) => r.displayName.trim());
    const norm = (xs: string[]) => xs.map((x) => x.toLowerCase()).sort().join("|");
    const same = dishKey(dish) === dishKey(pred.name) && norm(finalIngredients) === norm(pred.ingredients);
    const img = [...steps].reverse().find((s) => s.task === "image-analysis" && s.status === "ok");
    setPred({ ...pred, sent: true });
    void putFeedback(pred.scanId, {
      verdict: same ? "correct" : "edited",
      prediction: { name: pred.name, ingredients: pred.ingredients },
      correction: { name: canonicalDishName(dish) || pred.name, ingredients: finalIngredients },
      alternatives: alts.list,
      inference_source: img?.execution === "local" || img?.execution === "cloud" ? img.execution : "unknown",
      model: img?.model ?? "",
      prompt_version: FOOD_PROMPT_VERSION,
      platform: "mimiNativeAI" in window ? "android" : "web",
    }).catch(() => undefined);
  }

  async function save() {
    if (phase.k !== "result" || !session) return;
    const r = phase.calc;
    await saveMeal(session.uid, {
      id: crypto.randomUUID(),
      dishName: canonicalDishName(dish) || "Meal",
      thumb: photo ? await thumbnail(photo.blob) : undefined,
      confirmedIngredients: rows.filter((x) => x.include).map((x) => ({ name: x.displayName, grams: x.estimatedGrams, fdcId: x.fdc?.fdc_id, usdaDescription: x.fdc?.description })),
      nutritionResult: r.result,
      sources: r.sources,
      aiProvenance: steps,
      nutritionSource: r.source,
      createdAt: phase.at,
    });
    setSaved(true);
    // Hiện "Đã lưu" một chút rồi về Trang chủ (người dùng xem lại ở Food History).
    setTimeout(() => nav("/", { replace: true }), 1200);
  }

  /** Stage 13: AI không nhận ra thì người dùng tự nhập món và nguyên liệu (vẫn tra USDA). */
  const manual = () => {
    run.current++;
    setDish("");
    setRows([]);
    setSteps(phase.k === "analyzing" ? phase.steps ?? [] : []);
    setAlts({ list: [], confirm: false });
    setPred(null);
    setPhase({ k: "review" });
  };

  const reset = () => {
    run.current++;
    setPhase({ k: "pick" });
  };

  return (
    <MainFrame nav={false}>
      <TopBar title={phase.k === "review" ? ft.review.title : phase.k === "result" ? ft.result.title : ft.pick.title} variant="sub" />
      <div className="food page">
        {phase.k === "pick" && <Pick photo={photo?.url} notice={notice} onFile={onFile} onAnalyze={() => analyze()} device={device} onRecheck={recheck} />}
        {phase.k === "analyzing" && <Analyzing photo={photo?.url} phase={phase} onCancel={reset} onRetry={() => analyze()} onManual={manual} />}
        {phase.k === "review" && (
          <Review detected={pred?.name ?? dish} dish={dish} setDish={setDish} alts={alts} rows={rows} setRows={setRows} steps={steps} busy={busy} notice={notice} onCalc={() => calculate()} onCloud={() => analyze({ cloudOnly: true, draft: pred ? { dishName: pred.name, ingredients: pred.ingredients } : undefined })} />
        )}
        {phase.k === "result" && (
          <Result
            photo={photo?.url} dish={dish} calc={phase.calc} at={phase.at} rows={rows} steps={steps} servings={servings} busy={busy} saved={saved}
            onServings={(n) => { setServings(n); void calculate(n); }}
            onEdit={() => setPhase({ k: "review" })} onSave={save}
          />
        )}
      </div>
    </MainFrame>
  );
}

function DeviceLine({ device, onRecheck }: { device: FoodDevice | null | "checking"; onRecheck: () => void }) {
  if (device === null) return null;
  const d = ft.device;
  if (device === "checking") return <p className="food__device" role="status"><Loader2 size={14} className="spin" aria-hidden /> {d.checking}</p>;
  const text = device.nano === "available" ? d.available(typicalSeconds(device)) : d[device.nano];
  return (
    <p className={`food__device food__device--${device.nano}`} role="status">
      {device.nano === "available" ? <Cpu size={14} aria-hidden /> : <Cloud size={14} aria-hidden />}
      <span>{text}</span>
      <button type="button" className="link15" onClick={onRecheck}>{d.recheck}</button>
    </p>
  );
}

const LATER_KEY = "mimi.nano.later";

/**
 * App Android: Gemini Nano do Android (AICore) quản lý. App đã kiểm tra và yêu cầu tải ngay lúc mở
 * (food/nanoEarly.ts); màn này hiện trạng thái / tiến độ chung đó. Chưa có Nano thì ảnh vẫn đi Cloud.
 */
function NativeNano() {
  const { st, pct } = useSyncExternalStore(subscribeNano, nanoState);
  const [later, setLater] = useState(() => { try { return sessionStorage.getItem(LATER_KEY) === "1"; } catch { return false; } });
  useEffect(() => { void startNanoEarly(); }, []);
  const n = ft.nano;
  const start = () => void downloadNano();
  if (st === "checking" || st === "OTHER") return null;
  if (st === "AVAILABLE") return <p className="food__device food__device--available" role="status"><Cpu size={14} aria-hidden /><span>{n.readyApp}</span></p>;
  if (st === "UNAVAILABLE") return <p className="food__device" role="status"><Cloud size={14} aria-hidden /><span>{n.unavailableApp}</span></p>;
  if (st === "DOWNLOADING") return (
    <div className="food__nano" role="status">
      <p><Loader2 size={14} className="spin" aria-hidden /> {pct >= 0 ? n.downloading(pct) : n.busy}</p>
      {pct >= 0 && <div className="food__nanobar"><span style={{ width: `${pct}%` }} /></div>}
    </div>
  );
  if (st === "FAILED") return (
    <div className="food__nano" role="alert">
      <p>{n.failed}</p>
      <button type="button" className="btn btn--outline btn--block" onClick={start}>{n.retry}</button>
    </div>
  );
  if (later) return <p className="food__device" role="status"><Cloud size={14} aria-hidden /><span>{n.offerTitle}</span><button type="button" className="link15" onClick={() => setLater(false)}>{n.download}</button></p>;
  return (
    <div className="food__nano">
      <p className="food__nano-title"><Cpu size={16} aria-hidden /> {n.offerTitle}</p>
      <p>{n.offerBody}</p>
      <div className="food__nano-actions">
        <button type="button" className="btn btn--primary" onClick={start}>{n.download}</button>
        <button type="button" className="btn btn--quiet" onClick={() => { setLater(true); try { sessionStorage.setItem(LATER_KEY, "1"); } catch { /* bỏ qua */ } }}>{n.later}</button>
      </div>
    </div>
  );
}

function Pick({ photo, notice, onFile, onAnalyze, device, onRecheck }: {
  photo?: string; notice: string | null; onFile: (f?: File) => void; onAnalyze: () => void; device: FoodDevice | null | "checking"; onRecheck: () => void;
}) {
  const cam = useRef<HTMLInputElement>(null);
  const lib = useRef<HTMLInputElement>(null);
  const nav = useNavigate();
  // Giống Mimi Scan Receipt: vào màn là mở camera ngay trong app (getUserMedia), không qua bước bấm "Take Photo".
  // iPhone dùng camera của máy (cần người dùng bấm), nên ở đó vẫn hiện màn chọn ảnh.
  const [shooting, setShooting] = useState(() => !photo && !SYSTEM_CAMERA);
  useEffect(() => { if (photo) setShooting(false); }, [photo]); // có ảnh (chụp hoặc thư viện): về màn xem trước
  const take = () => (SYSTEM_CAMERA ? cam.current?.click() : setShooting(true));
  return (
    <>
      {shooting && (
        <FoodCamera
          onShot={(f) => { setShooting(false); onFile(f); }}
          onClose={() => { setShooting(false); if (!photo) (history.length > 1 ? nav(-1) : nav("/")); }}
          onLibrary={() => { setShooting(false); lib.current?.click(); }}
          onSystem={() => { setShooting(false); cam.current?.click(); }}
        />
      )}
      <h2 className="food__h">{ft.pick.heading}</h2>
      <p className="food__sub">{ft.pick.sub}</p>
      <div className="food__preview">{photo ? <img src={photo} alt="" /> : <Camera size={48} aria-hidden />}</div>
      {notice && <p className="food__notice" role="alert">{notice}</p>}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={lib} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      {photo ? (
        <div className="food__actions">
          <button type="button" className="btn btn--primary btn--block btn--lg" onClick={onAnalyze}>{ft.pick.analyze}</button>
          <button type="button" className="btn btn--quiet btn--block" onClick={() => lib.current?.click()}>{ft.pick.change}</button>
        </div>
      ) : (
        <div className="food__actions">
          <button type="button" className="btn btn--primary btn--block btn--lg" onClick={take}><Camera size={20} aria-hidden /> {ft.pick.take}</button>
          <button type="button" className="btn btn--outline btn--block btn--lg" onClick={() => lib.current?.click()}><ImagePlus size={20} aria-hidden /> {ft.pick.gallery}</button>
        </div>
      )}
      <p className="food__tip">{ft.pick.tip}</p>
      {"mimiNativeAI" in window ? <NativeNano /> : <DeviceLine device={device} onRecheck={onRecheck} />}
      <p className="food__privacy">{"mimiNativeAI" in window ? ft.pick.privacyApp : ft.pick.privacy}</p>
    </>
  );
}

/**
 * Camera trong app cho Mimi Scan Food, cùng kiểu màn quét của Mimi Scan Receipt (nền tối, nút chụp tròn).
 * Luồng camera mở khi vào màn này và tắt khi chụp xong hoặc đóng. Ảnh chụp đi qua onFile như ảnh thư viện
 * (kiểm tra loại tệp, nén, bỏ EXIF ngay trên máy). Không mở được camera thì cho chọn thư viện hoặc camera của máy.
 */
function FoodCamera({ onShot, onClose, onLibrary, onSystem }: { onShot: (f: File) => void; onClose: () => void; onLibrary: () => void; onSystem: () => void }) {
  const { stream, failed } = useCamera();
  const video = useRef<HTMLVideoElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const v = video.current;
    if (v && stream && v.srcObject !== stream) {
      v.srcObject = stream;
      v.play().catch(() => {});
    }
  });
  async function shoot() {
    if (busy) return;
    if (!video.current || !stream || !video.current.videoWidth) return;
    setBusy(true);
    try {
      const blob = await grabFrame(video.current);
      onShot(new File([blob], "meal.jpg", { type: blob.type || "image/jpeg" }));
    } catch {
      setBusy(false);
    }
  }
  // Gắn thẳng vào <body> và nằm trên cùng: khung xem trước (position: relative) của màn món ăn không được đè lên camera.
  return createPortal(
    <main className="scan food__camera" role="dialog" aria-modal="true" aria-label={ft.pick.title}>
      <div className="scan__top">
        <button type="button" className="icon-btn" aria-label={ft.pick.camClose} onClick={onClose}><X size={26} aria-hidden /></button>
      </div>
      <div className="scan__view">
        {!failed ? (
          <video ref={video} autoPlay playsInline muted aria-label={ft.pick.title} />
        ) : (
          <div className="scan__fallback">
            <p>{ft.pick.camFailed}</p>
            <button type="button" className="btn btn--primary" onClick={onLibrary}><ImagePlus size={20} aria-hidden /> {ft.pick.gallery}</button>
            <button type="button" className="btn btn--quiet" onClick={onSystem}><Camera size={20} aria-hidden /> {ft.pick.camSystem}</button>
          </div>
        )}
      </div>
      <p className="scan__hint">{busy ? <Loader2 size={14} className="spin" aria-hidden /> : null} {ft.pick.camHint}</p>
      <div className="scan__controls">
        <button type="button" className="btn btn--quiet scan__lib" onClick={onLibrary}><ImagePlus size={20} aria-hidden /> {ft.pick.library}</button>
        <button type="button" className="shutter" aria-label={ft.pick.shutter} onClick={failed ? onSystem : shoot} disabled={busy || (!failed && !stream)} />
        <span />
      </div>
    </main>,
    document.body,
  );
}

const STAGES: Stage[] = ["preparing", "analyzing", "normalizing", "matching"];

function Analyzing({ photo, phase, onCancel, onRetry, onManual }: { photo?: string; phase: Extract<Phase, { k: "analyzing" }>; onCancel: () => void; onRetry: () => void; onManual: () => void }) {
  const at = STAGES.indexOf(phase.stage);
  // App Android cài ngoài Google Play: Cloud của app bị App Check chặn, Mimi chuyển sang Cloud web. Báo ngay để không tưởng là lỗi.
  const [appCheck, setAppCheck] = useState(false);
  useEffect(() => {
    const on = () => setAppCheck(true);
    window.addEventListener(APP_CHECK_FALLBACK_EVENT, on);
    return () => window.removeEventListener(APP_CHECK_FALLBACK_EVENT, on);
  }, []);
  return (
    <>
      <div className="food__preview food__preview--small">{photo && <img src={photo} alt="" />}</div>
      <ol className="food__stages" aria-live="polite">
        {STAGES.map((s, i) => (
          <li key={s} className={i < at ? "done" : i === at ? (phase.error ? "error" : "now") : ""}>
            {i < at ? <Check size={18} aria-hidden /> : i === at && !phase.error ? <Loader2 size={18} className="spin" aria-hidden /> : <span className="dot" aria-hidden />}
            {ft.stages[s]}
          </li>
        ))}
      </ol>
      {appCheck && <p className="food__tip" role="status">{ft.analyzing.appCheck}</p>}
      {phase.error && (
        <div className="food__notice" role="alert">
          <b>{ft.analyzing.failed}</b> {phase.error}
          {phase.steps && phase.steps.length > 0 && <StepList steps={phase.steps} />}
        </div>
      )}
      <div className="food__actions">
        {phase.error ? (
          <>
            <button type="button" className="btn btn--primary btn--block" onClick={onCancel}>{ft.analyzing.another}</button>
            <button type="button" className="btn btn--outline btn--block" onClick={onManual}>{ft.analyzing.manual}</button>
            <button type="button" className="btn btn--quiet btn--block" onClick={onRetry}>{ft.analyzing.retry}</button>
          </>
        ) : (
          <button type="button" className="btn btn--quiet btn--block" onClick={onCancel}>{ft.analyzing.cancel}</button>
        )}
      </div>
    </>
  );
}

function Review({ detected, dish, setDish, alts, rows, setRows, steps, busy, notice, onCalc, onCloud }: {
  detected: string; dish: string; setDish: (s: string) => void; alts: { list: string[]; confirm: boolean }; rows: ReviewRow[]; setRows: (f: (r: ReviewRow[]) => ReviewRow[]) => void;
  steps: InferenceStep[]; busy: boolean; notice: string | null; onCalc: () => void; onCloud: () => void;
}) {
  // Kết quả ảnh do Gemini Nano tạo ra: cho người dùng nhờ Cloud phân tích lại (Nano là model nhỏ, có thể đoán theo công thức).
  const fromNano = [...steps].reverse().find((s) => s.task === "image-analysis")?.execution === "local";
  const [add, setAdd] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  // Stage 9: "Mimi detected: … [✓ Correct] [Edit]". AI chưa chắc thì mở sẵn phần sửa.
  const [dishMode, setDishMode] = useState<"ask" | "correct" | "edit">(alts.confirm || !detected ? "edit" : "ask");
  // Gợi ý tên món khi gõ (29/11): ~1.100 tên món FNDDS đã duyệt, chỉ là gợi ý, người dùng tự chọn. Tải lười khi mở ô sửa.
  const [dishOptions, setDishOptions] = useState<string[]>([]);
  useEffect(() => {
    if (dishMode !== "edit" || dishOptions.length) return;
    let live = true;
    void import("../food/dishNames.json").then((m) => { if (live) setDishOptions(m.default as string[]); }).catch(() => {});
    return () => { live = false; };
  }, [dishMode, dishOptions.length]);
  const patch = (id: string, p: Partial<ReviewRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  async function research(r: ReviewRow) {
    patch(r.id, { matchError: undefined });
    try {
      const out = await searchFoods(r.searchName || r.displayName, r.preparationState);
      patch(r.id, { candidates: out.candidates, fdc: out.candidates[0], matchError: out.candidates.length ? undefined : ft.review.noMatch });
    } catch (e) {
      patch(r.id, { candidates: [], fdc: undefined, matchError: e instanceof OfflineError ? ft.review.offlineMatch : e instanceof Error ? e.message : String(e) });
    }
  }
  return (
    <>
      <StepBadges steps={steps} />
      {detected && (
        <div className="food__detected">
          <span>{ft.review.detected}</span>
          <b>{dishMode === "edit" ? dish || detected : dish}</b>
          {dishMode !== "edit" && (
            <div className="food__detected-actions">
              <button type="button" className={dishMode === "correct" ? "btn btn--primary" : "btn btn--outline"} aria-pressed={dishMode === "correct"}
                onClick={() => { setDish(detected); setDishMode("correct"); }}>
                <Check size={18} aria-hidden /> {dishMode === "correct" ? ft.review.confirmed : ft.review.correct}
              </button>
              <button type="button" className="btn btn--quiet" onClick={() => setDishMode("edit")}>{ft.review.editDish}</button>
            </div>
          )}
        </div>
      )}
      {fromNano && (
        <button type="button" className="link15 food__cloud-check" onClick={onCloud}>
          <Cloud size={16} aria-hidden /> {ft.review.cloudCheck}
        </button>
      )}
      {alts.confirm && <p className="food__warn" role="status">{ft.review.confirmDish}</p>}
      {steps.length > 0 && !steps.some((x) => x.task === "ingredient-normalization" && x.status === "ok") && (
        <p className="food__warn" role="status">{ft.review.normalizeFailed}</p>
      )}
      {dishMode === "edit" && (
        <label className="food__field">
          <span>{ft.review.dish}</span>
          <input value={dish} onChange={(e) => setDish(e.target.value)} onBlur={() => setDish(canonicalDishName(dish))} maxLength={120} autoFocus={!alts.confirm}
            list="dish-names" autoComplete="off" />
          <datalist id="dish-names">{dishOptions.map((n) => <option key={n} value={n} />)}</datalist>
        </label>
      )}
      {dishMode === "edit" && alts.list.length > 0 && (
        <div className="food__alts" role="group" aria-label={ft.review.alternatives}>
          <span>{ft.review.alternatives}</span>
          {alts.list.map((a) => (
            <button key={a} type="button" className={a === dish ? "chip chip--on" : "chip"} aria-pressed={a === dish} onClick={() => setDish(a)}>{a}</button>
          ))}
        </div>
      )}
      {steps.some(isAppCheckFallbackStep) && <p className="food__tip">{ft.analyzing.appCheck}</p>}
      <p className="food__tip">{ft.review.aiHint}</p>
      <ul className="food__rows">
        {rows.map((r) => {
          // S04 wireframe: [tên | USDA match | gram | sửa] một dòng; bấm Sửa mới mở phần chỉnh tên / bản ghi USDA.
          const isOpen = open.has(r.id) || !r.fdc;
          return (
          <li key={r.id} className={(r.include ? "food__row" : "food__row food__row--off") + " food__row--line"}>
            <div className="food__line">
              {r.needsConfirmation && (
                <input type="checkbox" aria-label={`${ft.review.include}: ${r.displayName}`} checked={r.include} onChange={(e) => patch(r.id, { include: e.target.checked })} />
              )}
              <IngredientIcon name={r.displayName} usda={r.fdc?.description} />
              <div className="food__line-main">
                <b>{r.displayName || "—"}</b>
                <small className={r.fdc ? "" : "food__line-warn"}>
                  {r.fdc ? `${short(r.fdc.description)} · FDC ${r.fdc.fdc_id}` : (r.matchError ?? ft.review.noMatchShort)}
                  {r.needsConfirmation ? ` · ${ft.review.pleaseConfirm}` : ""}
                </small>
              </div>
              <label className="food__grams">
                <input type="number" inputMode="decimal" min={0} max={5000} value={r.estimatedGrams} aria-label={`${ft.review.grams}: ${r.displayName}`}
                  onChange={(e) => patch(r.id, { estimatedGrams: Math.max(0, Math.min(5000, Number(e.target.value) || 0)) })} />
                <span>{ft.review.grams}</span>
              </label>
              <button type="button" className="icon-btn" aria-expanded={isOpen} aria-label={`${ft.review.editRow}: ${r.displayName}`} onClick={() => toggle(r.id)}>
                {isOpen ? <ChevronUp size={18} aria-hidden /> : <Pencil size={18} aria-hidden />}
              </button>
            </div>
            {isOpen && (
              <div className="food__line-edit">
                <div className="food__row-top">
                  <input className="food__name" aria-label="Ingredient" value={r.displayName} onChange={(e) => patch(r.id, { displayName: e.target.value, searchName: e.target.value })} />
                  <button type="button" className="icon-btn" aria-label={ft.review.remove} onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}><Trash2 size={18} aria-hidden /></button>
                </div>
                {(r.preparationState !== "unknown" || typeof r.confidence === "number") && (
                  <div className="food__row-meta">
                    {r.preparationState !== "unknown" && <span className="food__prep">{ft.review.prep[r.preparationState]}</span>}
                    {typeof r.confidence === "number" && <span className="food__conf">{ft.review.confidence(Math.round(r.confidence * 100))}</span>}
                  </div>
                )}
                {r.candidates.length > 0 ? (
                  <label className="food__usda">
                    <span>{ft.review.usda}</span>
                    <select value={r.fdc?.fdc_id ?? ""} onChange={(e) => patch(r.id, { fdc: r.candidates.find((c) => c.fdc_id === Number(e.target.value)) })}>
                      {r.candidates.map((c) => (
                        <option key={c.fdc_id} value={c.fdc_id}>{c.description} · {c.data_type} · FDC {c.fdc_id}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <p className="food__warn">{r.matchError ?? ft.review.noMatch}</p>
                )}
                <button type="button" className="link15" onClick={() => research(r)}>{ft.review.search}</button>
              </div>
            )}
          </li>
          );
        })}
      </ul>
      <form className="food__add" onSubmit={(e) => { e.preventDefault(); const n = add.trim(); if (!n) return; const row = manualRow(n); setRows((rs) => [...rs, row]); setAdd(""); void research(row); }}>
        <input value={add} onChange={(e) => setAdd(e.target.value)} placeholder={ft.review.addPh} aria-label={ft.review.add} />
        <button type="submit" className="btn btn--outline"><Plus size={18} aria-hidden /> {ft.review.add}</button>
      </form>
      {notice && <p className="food__notice" role="alert">{notice}</p>}
      <div className="food__sticky">
        <button type="button" className="btn btn--primary btn--block btn--lg" disabled={busy} onClick={onCalc}>{ft.review.calc}</button>
      </div>
    </>
  );
}

/** Tên bản ghi USDA rút gọn cho dòng nguyên liệu: 3 phần đầu, tối đa 30 ký tự để FDC ID vẫn hiện. */
const short = (d: string) => { const t = d.split(",").slice(0, 3).join(",").trim(); return t.length > 30 ? t.slice(0, 29) + "…" : t; };

const fmt = (v: number | undefined, unit: string) => (v === undefined ? "—" : `${unit === "kcal" ? Math.round(v) : v.toFixed(1)} ${unit}`);
const LABEL: Record<NutrientKey, string> = { kcal: ft.result.kcal, protein_g: ft.result.protein, carbs_g: ft.result.carbs, fat_g: ft.result.fat };
const UNIT: Record<NutrientKey, string> = { kcal: "kcal", protein_g: "g", carbs_g: "g", fat_g: "g" };

function Result({ photo, dish, calc, at, rows, steps, servings, busy, saved, onServings, onEdit, onSave }: {
  photo?: string; dish: string; calc: CalcOut; at: string; rows: ReviewRow[]; steps: InferenceStep[]; servings: number; busy: boolean; saved: boolean;
  onServings: (n: number) => void; onEdit: () => void; onSave: () => void;
}) {
  const r = calc.result;
  const per: Nutrients = r.per_serving;
  return (
    <>
      <div className="food__hero">
        {photo && <img src={photo} alt="" />}
        <h2>{dish || "Meal"}</h2>
      </div>
      <label className="food__servings">
        <span>{ft.result.servings}</span>
        <input type="number" min={1} max={20} value={servings} disabled={busy} onChange={(e) => onServings(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
      </label>
      <h3 className="food__h3">{ft.result.estimated}</h3>
      <ul className="food__cards">
        {NUTRIENT_KEYS.map((k) => (
          <li key={k} className={`food__card food__card--${k}`}>
            <b>{fmt(per[k], UNIT[k])}</b>
            <span>{LABEL[k]}</span>
            <small>{ft.result.per}</small>
          </li>
        ))}
      </ul>
      {r.incomplete.length > 0 && <p className="food__warn">{ft.result.incomplete}</p>}
      <h3 className="food__h3">{ft.result.ingredients}</h3>
      <ul className="food__ing">
        {r.lines.map((l, i) => {
          const row = rows.filter((x) => x.include)[i];
          return (
            <li key={i}>
              <span><b>{l.name}</b> · {l.grams} g</span>
              <small>{l.match_status === "matched" ? `${row?.fdc?.description ?? ""} · ${row?.fdc?.data_type ?? ""} · FDC ${l.fdc_id}` : ft.result.unmatched}</small>
            </li>
          );
        })}
      </ul>
      <p className="food__disclaimer">{r.disclaimer}</p>
      <section className="food__how" aria-labelledby="how-title">
        <h3 id="how-title">{ft.result.how}</h3>
        <StepList steps={steps} />
        <p><b>{ft.result.usdaLookup}:</b> {calc.source} ({calc.sources.length} FDC)</p>
        <p><b>{ft.result.nutrientsFrom}:</b> {r.calculation_version}</p>
        <p><b>{ft.result.at}:</b> {new Date(at).toLocaleString()}</p>
      </section>
      <div className="food__sticky food__sticky--two">
        <button type="button" className="btn btn--outline" onClick={onEdit}>{ft.result.edit}</button>
        <button type="button" className="btn btn--primary" disabled={saved || busy} onClick={onSave}>{saved ? <><Check size={18} aria-hidden /> {ft.result.saved}</> : ft.result.save}</button>
      </div>
    </>
  );
}

export function ExecBadge({ execution }: { execution: InferenceStep["execution"] }) {
  const Icon = execution === "local" ? Cpu : execution === "cloud" ? Cloud : null;
  return <span className={`food__exec food__exec--${execution}`}>{Icon && <Icon size={14} aria-hidden />} {ft.exec[execution]}</span>;
}

function StepBadges({ steps }: { steps: InferenceStep[] }) {
  return (
    <p className="food__badges">
      {steps.filter((s) => s.status === "ok").map((s, i) => (
        <span key={i}>{ft.task[s.task]} <ExecBadge execution={s.execution} /></span>
      ))}
    </p>
  );
}

export function StepList({ steps }: { steps: InferenceStep[] }) {
  return (
    <ul className="food__steps">
      {steps.map((s, i) => (
        <li key={i}>
          <span>{ft.task[s.task]}</span> <ExecBadge execution={s.execution} />
          <small>{s.model} · {s.durationMs} ms · {s.status}{s.error ? ` (${s.error})` : ""}</small>
        </li>
      ))}
    </ul>
  );
}

// ---------------- S06 · Food History ----------------

export function FoodHistory() {
  const { session } = useAuth();
  const [items, setItems] = useState<Awaited<ReturnType<typeof import("../food/history").listMeals>> | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (session) void import("../food/history").then((m) => m.listMeals(session.uid)).then(setItems);
  }, [session]);
  async function remove(id: string) {
    if (!session) return;
    const m = await import("../food/history");
    await m.deleteMeal(session.uid, id);
    setItems(await m.listMeals(session.uid));
  }
  return (
    <MainFrame nav={false}>
      <TopBar title={ft.history.title} variant="sub" />
      <div className="food page">
        <p className="food__tip">{ft.history.localNote}</p>
        {items && items.length === 0 && (
          <div className="empty">
            <p>{ft.history.empty}</p>
            <Link className="btn btn--primary" to="/food/scan">{ft.history.scan}</Link>
          </div>
        )}
        <ul className="food__hist">
          {items?.map((m) => (
            <li key={m.id}>
              <button type="button" className="food__hist-row" onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id}>
                {m.thumb ? <img src={m.thumb} alt="" /> : <Utensils size={28} aria-hidden />}
                <span>
                  <b>{m.dishName}</b>
                  <small>{new Date(m.createdAt).toLocaleString()} · {fmt(m.nutritionResult.per_serving.kcal, "kcal")}</small>
                </span>
              </button>
              {open === m.id && (
                <div className="food__hist-detail">
                  <ul className="food__ing">
                    {m.confirmedIngredients.map((i, k) => (
                      <li key={k}><span><b>{i.name}</b> · {i.grams} g</span><small>{i.fdcId ? `${i.usdaDescription ?? ""} · FDC ${i.fdcId}` : ft.result.unmatched}</small></li>
                    ))}
                  </ul>
                  <StepList steps={m.aiProvenance} />
                  <p className="food__disclaimer">{m.nutritionResult.disclaimer}</p>
                  <button type="button" className="btn btn--danger" onClick={() => remove(m.id)}><Trash2 size={18} aria-hidden /> {ft.history.del}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </MainFrame>
  );
}
