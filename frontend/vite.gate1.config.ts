import { defineConfig } from "vite";

/**
 * #BuildHybridAI Gate 1: trang kiểm chứng Gemini Nano gói thành MỘT file HTML
 * (dist-gate1/mimi-ai-check.html) để mở thẳng trong Chrome Desktop, không cần máy chủ.
 * Chạy: npm run build:gate1
 */
export default defineConfig({
  build: {
    outDir: "dist-gate1",
    target: "es2022",
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { input: "ai-check.html", output: { codeSplitting: false } },
  },
});
