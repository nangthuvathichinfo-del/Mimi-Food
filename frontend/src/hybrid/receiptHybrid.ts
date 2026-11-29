/**
 * #BuildHybridAI — quét hóa đơn hybrid (chị chốt 29/11, phương án B).
 *
 * - Bước đọc ảnh dùng Firebase AI Logic hybrid inference như quét món: Chrome có Nano thì Nano đọc trên máy,
 *   Nano không chạy được thì SDK tự chuyển Gemini Cloud; Nano đọc ra kết quả không dùng được thì hỏi Cloud
 *   qua SDK. Trình duyệt khác: Cloud qua SDK. Kết quả là các dòng chữ (tên in trên bill, số lượng, đơn vị, tiền).
 * - App gửi CHỮ lên POST /receipts/read-text; server nhờ Cloud xếp nhóm bằng chữ (~860 nhóm quá dài cho Nano)
 *   rồi chạy đúng các bước cũ (ghép trang, kiểm tra, quy đổi tiền). Màn sửa và lưu không đổi.
 * - Nano chạm giới hạn chữ trả về (bill dài): giữ các dòng đã đọc, chỉ gửi phần đó, màn sửa báo bill bị cắt.
 * - App Android: cùng cách qua Firebase AI Logic Android (cầu nối native, Nano trên AICore, không được thì Cloud).
 * - Dự phòng cuối: SDK lỗi (App Check, mạng, JSON hỏng), server từ chối, bill quá 3 ảnh, APK cũ chưa có tác vụ
 *   đọc bill, trình duyệt trên Android: gửi ảnh lên POST /receipts/read như trước.
 *
 * Bật bằng VITE_RECEIPT_NANO=1 lúc build (deploy: RECEIPT_NANO=1). Tắt thì app đi luồng cũ như hiện nay.
 * Nhãn "Đọc trên máy" / "Đọc bằng Cloud" lấy từ response.inferenceSource của SDK, không tự đoán.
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
      const { sdkWorthTrying, readWithSdk } = await import("./receiptNano");
      if (!sdkWorthTrying(images.length)) throw new Error("SDK not used for this device or bill");
      const { pages, readBy, cutPages } = await readWithSdk(images);
      const draft = await apiSend<ReceiptDraft>("POST", "/receipts/read-text", { receipt_id: receiptId, lang, read_by: readBy, pages }, undefined, READ_TEXT_TIMEOUT_MS);
      // Chỉ app biết bill bị cắt ở giới hạn chữ của Nano; màn sửa báo để người dùng thêm dòng còn thiếu.
      return cutPages > 0 ? { ...draft, cut_pages: cutPages } : draft;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403 || e.code === "quota_exceeded")) throw e;
      if (e instanceof OfflineError) throw e;
      console.info("[receipt] Firebase AI Logic read not used, sending photos to the server:", e instanceof Error ? e.message : e);
    }
  }
  return apiUploadReceipt<ReceiptDraft>(receiptId, images, lang);
}
