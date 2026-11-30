import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/screens.css";
import "./styles/m15.css";
import "./styles/s22.css";
import "./styles/v2.css";
import { App } from "./app/App";
import { startPwaUpdates } from "./app/pwaUpdate";

startPwaUpdates();

// Sau mỗi lần deploy, file JS của các màn tải sau (Phân tích chi tiêu, Scan…) đổi tên và bản cũ bị xóa khỏi
// Hosting. Trang đang mở từ bản cũ (nhất là app Android giữ WebView lâu) bấm vào màn đó sẽ không tải được và
// trông như "bấm không ra". Khi đó tải lại trang một lần để lấy bản mới.
window.addEventListener("vite:preloadError", (e) => {
  try {
    // Chống vòng lặp: chỉ tải lại nếu lần trước đã cách hơn 30 giây.
    const last = Number(sessionStorage.getItem("mimi.reloadedForChunk") || 0);
    if (Date.now() - last < 30_000) return;
    sessionStorage.setItem("mimi.reloadedForChunk", String(Date.now()));
  } catch {
    /* không có bộ nhớ: vẫn tải lại */
  }
  e.preventDefault();
  location.reload();
});

// Giao diện mới (Mimi UI Redesign Spec): bật mặc định, tắt bằng VITE_UI_V2=0 khi build.
// Thử nhanh trên máy: thêm ?uiv2=0 hoặc ?uiv2=1 vào địa chỉ, lựa chọn được nhớ trên máy đó.
(() => {
  let on = import.meta.env.VITE_UI_V2 !== "0";
  try {
    const q = new URLSearchParams(location.search).get("uiv2");
    if (q === "0" || q === "1") localStorage.setItem("mimi.uiv2", q);
    const saved = localStorage.getItem("mimi.uiv2");
    if (saved === "0" || saved === "1") on = saved === "1";
  } catch {
    /* trình duyệt chặn bộ nhớ: dùng giá trị khi build */
  }
  if (on) document.documentElement.dataset.ui = "v2";
})();

// App Android: kiểm tra Gemini Nano ngay khi mở app, có thể tải thì yêu cầu tải luôn (food/nanoEarly.ts).
if ((globalThis as { mimiNativeAI?: unknown }).mimiNativeAI) void import("./food/nanoEarly").then((m) => m.startNanoEarly());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
