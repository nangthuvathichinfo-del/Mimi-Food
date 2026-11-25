import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { execSync } from "node:child_process";

/** Mã bản build hiện nhỏ ở cuối Trang chủ: commit git + giờ build (giờ Việt Nam), để biết đang chạy bản nào. */
function buildId(): string {
  let sha = "dev";
  try {
    sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    /* không có git: để "dev" */
  }
  const at = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  return `${sha} · ${at.replace(",", "")}`;
}

export default defineConfig({
  define: {
    "import.meta.env.VITE_BUILD_ID": JSON.stringify(process.env.VITE_BUILD_ID || buildId()),
  },
  plugins: [
    react(),
    VitePWA({
      // "prompt": bản mới tải ngầm, người dùng bấm "Tải lại" khi sẵn sàng (không mất form đang nhập).
      registerType: "prompt",
      includeAssets: ["icons/mimi.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Mimi Food",
        short_name: "Mimi Food",
        lang: "en",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#FFFFFF",
        theme_color: "#FFFFFF",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Chỉ cache app shell. Dữ liệu API được TanStack Query lưu vào IndexedDB,
        // service worker không bao giờ cache /api và trang xử lý đăng nhập của Firebase.
        // Trang (điều hướng) luôn lấy từ mạng trước; chỉ khi mất mạng mới dùng index.html đã cache.
        // Trước đây dùng navigateFallback (chỉ đọc cache): nếu Chrome dọn mất cache mà service worker
        // vẫn còn, trang báo ERR_FAILED dù web vẫn chạy.
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) =>
              request.mode === "navigate" && !url.pathname.startsWith("/api/") && !url.pathname.startsWith("/__/"),
            handler: "NetworkFirst",
            options: {
              cacheName: "mimi-pages",
              networkTimeoutSeconds: 5,
              precacheFallback: { fallbackURL: "/index.html" },
            },
          },
        ],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // Màn Phân tích chi tiêu (AG Studio, ~4,7 MB) chỉ tải khi mở màn, không nằm trong app shell.
        globIgnores: ["**/AnalyticsScreen-*.js", "**/AnalyticsScreen-*.css"],
      },
    }),
  ],
  server: {
    port: 5173,
    // Khi chạy backend Go ở máy: go run ./cmd/mimi serve-api (cổng 8080)
    proxy: { "/api": "http://localhost:8080" },
  },
  build: {
    target: "es2022",
    sourcemap: true,
    // #BuildHybridAI: trang kiểm chứng Gemini Nano (Gate 1) build cùng app, phục vụ ở /ai-check.
    rolldownOptions: { input: { main: "index.html", aicheck: "ai-check.html" } },
  },
});
