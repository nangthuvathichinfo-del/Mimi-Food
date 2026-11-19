# Nhật ký phát triển trong cuộc thi #BuildHybridAI 2026

Mốc code có sẵn: `1716911` (Mimi 0028). Mới nhất ở trên.

## 2026-11-19 · Gate 3: proxy USDA và bộ tính dinh dưỡng (backend)

Mới:
- `backend/internal/nutrition/`: client FDC (khóa qua header `X-Api-Key`, cache chi tiết 7 ngày), ánh xạ
  chất dinh dưỡng theo mã và đơn vị, xếp hạng ứng viên (Foundation/SR Legacy, raw/cooked), bộ tính
  `Σ gram/100 × giá trị/100 g` có `incomplete` thay cho số 0 bịa.
- `backend/internal/httpapi/nutrition.go`: `GET /nutrition/search`, `GET /nutrition/food/{fdcId}`,
  `POST /nutrition/calculate` (máy chủ tự đọc FDC theo fdc_id).
- `docs/buildhybridai/usda-setup.md`: cách lưu khóa mới vào Secret Manager.

Chạm code cũ: `httpapi/server.go` (thêm dependency tùy chọn `Nutrition` và 3 route), `config.go`
(`USDA_FDC_API_KEY`), `cmd/mimi/main.go` (nối client), `api/openapi.yaml` + `frontend/src/api/schema.d.ts`
(hợp đồng), `deploy/cloudshell-setup.sh` (gắn secret nếu có). Không có khóa thì mọi thứ chạy như cũ.

Kiểm tra: `go vet ./...`, `go test ./...` (thêm `internal/nutrition`, `TestNutritionRoutes`), `tsc -b`.
Test dùng JSON tự dựng theo cấu trúc FDC; chưa gọi USDA thật vì chưa có khóa mới.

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
