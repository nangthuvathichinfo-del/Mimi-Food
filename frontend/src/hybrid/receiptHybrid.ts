/**
 * #BuildHybridAI — hybrid receipt scanning (decided 29/11, plan B).
 *
 * - The image-reading step uses Firebase AI Logic hybrid inference like food scanning: with Nano in Chrome, Nano reads on device;
 *   if Nano cannot run, the SDK switches to Gemini Cloud; if Nano's result is unusable, we ask the Cloud
 *   through the SDK. Other browsers: Cloud through the SDK. The result is text lines (printed name, quantity, unit, amount).
 * - The app sends TEXT to POST /receipts/read-text; the server asks the Cloud to categorize the text (~860 categories is too long for Nano)
 *   and then runs the same existing steps (page merge, checks, currency conversion). The edit and save screens are unchanged.
 * - If Nano hits its output limit (long receipt): keep the lines already read, send only those, and the edit screen says the receipt was cut.
 * - Android app: same approach through Firebase AI Logic for Android (native bridge, Nano on AICore, otherwise Cloud).
 * - Last resort: SDK error (App Check, network, broken JSON), server refusal, receipt over 3 photos, older APK without the
 *   receipt task, or a browser on Android: upload the photo to POST /receipts/read as before.
 *
 * Enabled with VITE_RECEIPT_NANO=1 at build time (deploy: RECEIPT_NANO=1). When off, the app uses the previous flow.
 * The "Read on device" / "Read in the Cloud" label comes from the SDK's response.inferenceSource, never guessed.
 */
import { ApiError, OfflineError, apiSend, apiUploadReceipt } from "../api/client";
import type { ReceiptDraft } from "../api/types";

export const RECEIPT_NANO_ENABLED = import.meta.env.VITE_RECEIPT_NANO === "1";
const READ_TEXT_TIMEOUT_MS = 55_000;

/**
 * Read one receipt: Nano first if the device has it; on any error, upload the photo to the Cloud as before.
 * Server errors unrelated to the reading (quota used up, signed out) are reported directly, without re-sending the photo.
 */
export async function readReceiptHybrid(receiptId: string, images: Blob[], lang: string): Promise<ReceiptDraft> {
  if (RECEIPT_NANO_ENABLED) {
    try {
      const { sdkWorthTrying, readWithSdk } = await import("./receiptNano");
      if (!sdkWorthTrying(images.length)) throw new Error("SDK not used for this device or bill");
      const { pages, readBy, cutPages } = await readWithSdk(images);
      const draft = await apiSend<ReceiptDraft>("POST", "/receipts/read-text", { receipt_id: receiptId, lang, read_by: readBy, pages }, undefined, READ_TEXT_TIMEOUT_MS);
      // Only the app knows the receipt was cut at Nano's text limit; the edit screen tells the user to add the missing lines.
      return cutPages > 0 ? { ...draft, cut_pages: cutPages } : draft;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403 || e.code === "quota_exceeded")) throw e;
      if (e instanceof OfflineError) throw e;
      console.info("[receipt] Firebase AI Logic read not used, sending photos to the server:", e instanceof Error ? e.message : e);
    }
  }
  return apiUploadReceipt<ReceiptDraft>(receiptId, images, lang);
}
