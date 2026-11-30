import { useEffect, useState } from "react";

/**
 * Tạm thời (02/11, mẹ chốt): trên iPhone/iPad, trình duyệt hỏi lại quyền camera mỗi lần mở trang.
 * Ở đó nút chụp mở camera có sẵn của máy (<input capture>), không cần quyền. Khi có app cài
 * trên máy thì bỏ nhánh này. Android nhớ quyền theo trang nên vẫn dùng camera trong trang.
 */
export const SYSTEM_CAMERA = typeof navigator !== "undefined" &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/**
 * Mở camera MỘT lần cho cả màn quét, giữ luồng tới khi rời màn rồi tắt.
 * iPhone hỏi lại quyền camera mỗi lần gọi getUserMedia, nên không tắt rồi bật lại giữa chừng.
 * Dùng chung cho Mimi Scan Receipt và Mimi Scan Food (web và app Android: WebView xin quyền CAMERA).
 */
export function useCamera(): { stream: MediaStream | null; failed: boolean } {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (SYSTEM_CAMERA) return; // iPhone: dùng camera của máy, không xin quyền
    let s: MediaStream | undefined;
    let stopped = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      setFailed(true);
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } }, audio: false })
      .then((ms) => {
        if (stopped) return ms.getTracks().forEach((t) => t.stop());
        s = ms;
        setStream(ms);
      })
      .catch(() => setFailed(true));
    return () => {
      stopped = true;
      s?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return { stream, failed };
}
