# Nhật ký phát triển trong cuộc thi #BuildHybridAI 2026

Mốc code có sẵn: `1716911` (Mimi 0028). Mới nhất ở trên.

## 2026-11-19 · Chỉnh gate theo tài liệu bàn giao

- `docs/buildhybridai/gates.md` viết lại theo S01–S07 và AC01–AC07; thêm `brief-tom-tat.md`.
- Gate 1: bài 4 thành tác vụ chuẩn hóa nguyên liệu (tên USDA, raw/cooked) dùng cho phương án B.

## 2026-11-19 · Gate 0 và công cụ Gate 1

Nhánh `claude/project-thread-ljtnvu`.

Mới:
- `frontend/src/hybrid/hybridModel.ts`: lớp Hybrid AI dùng chung (Firebase AI Logic, `InferenceMode`,
  Gemini Nano trên máy + cloud fallback, đọc `inferenceSource`, chuyển ảnh sang JPEG cho Nano).
  Dùng app Firebase riêng tên `mimi-hybrid`, không đụng app mặc định của Mimi.
- `frontend/ai-check.html`, `frontend/src/hybrid/gate1.ts`: trang kiểm chứng Gate 1, xuất báo cáo JSON;
  loại Prompt API giả của Chromium.
- `frontend/vite.gate1.config.ts`, `frontend/scripts/inline-gate1.mjs`, script `npm run build:gate1`.
- `docs/buildhybridai/`: khảo sát, gate, nhật ký.

Chạm code cũ:
- `frontend/vite.config.ts`: thêm `ai-check.html` làm đầu vào build thứ hai (app chính không đổi).
- `frontend/package.json`: thêm script `build:gate1`. `.gitignore`: bỏ qua `dist-gate1/`.

Kiểm tra: `tsc -b`, `npm run build`, `npm run build:gate1`; chạy trang trên Chromium headless: báo FAIL
đúng (Chromium chỉ có Prompt API giả). Kết quả ON_DEVICE thật: chờ chạy trên Chrome Desktop.
