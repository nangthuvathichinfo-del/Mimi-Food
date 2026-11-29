/**
 * #BuildHybridAI — quét hóa đơn hybrid (chị chốt 29/11).
 *
 * - Có Gemini Nano (Google Chrome desktop): Nano đọc từng ảnh bill ngay trên máy ra các dòng chữ
 *   (tên in trên bill, số lượng, đơn vị, tiền). App gửi CHỮ lên POST /receipts/read-text; server nhờ Cloud
 *   xếp nhóm bằng chữ rồi chạy đúng các bước cũ (ghép trang, kiểm tra, quy đổi tiền). Màn sửa và lưu không đổi.
 * - Nano lỗi / đọc thiếu ở bất kỳ ảnh nào, server từ chối, bill quá 3 ảnh, hoặc máy không có Nano:
 *   gửi ảnh lên POST /receipts/read như trước (Gemini Cloud đọc ảnh trên server).
 * - Danh sách ~860 nhóm quá dài cho Nano nên Nano không xếp nhóm.
 *
 * Bật bằng VITE_RECEIPT_NANO=1 lúc build (deploy: RECEIPT_NANO=1). Tắt thì app đi luồng Cloud cũ như hiện nay.
 * Nơi chạy "On-device" lấy từ response.inferenceSource của SDK, không tự đoán.
 */
import { ApiError, OfflineError, apiSend, apiUploadReceipt } from "../api/client";
import type { ReceiptDraft } from "../api/types";

export const RECEIPT_NANO_ENABLED = import.meta.env.VITE_RECEIPT_NANO === "1";
const READ_TEXT_TIMEOUT_MS = 55_000;

/**
 * Đọc một hóa đơn: Nano trước nếu máy có, lỗi bất kỳ thì gửi ảnh lên Cloud như cũ.
 * Lỗi của server không liên quan đến bản đọc (hết lượt, mất đăng nhập) thì báo luôn, không gửi ảnh lại.
 */
export async function readReceiptHybrid(receiptId: string, images: Blob[], lang: string): Promise<ReceiptDraft> {
  if (RECEIPT_NANO_ENABLED) {
    try {
      const { nanoWorthTrying, readOnDevice } = await import("./receiptNano");
      if (!nanoWorthTrying(images.length)) throw new Error("Nano not used for this device or bill");
      const pages = await readOnDevice(images);
      return await apiSend<ReceiptDraft>("POST", "/receipts/read-text", { receipt_id: receiptId, lang, pages }, undefined, READ_TEXT_TIMEOUT_MS);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403 || e.code === "quota_exceeded")) throw e;
      if (e instanceof OfflineError) throw e;
      console.info("[receipt] on-device read not used, sending photos to Cloud:", e instanceof Error ? e.message : e);
    }
  }
  return apiUploadReceipt<ReceiptDraft>(receiptId, images, lang);
}
