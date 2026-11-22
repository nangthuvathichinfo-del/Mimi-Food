# Nhật ký phát triển trong cuộc thi #BuildHybridAI 2026

Mốc code có sẵn: `1716911` (Mimi 0028). Mới nhất ở trên.

## 2026-11-22 (tối) · App Android chạy chính Mimi web

Theo yêu cầu của nhóm: phát triển trên nền Mimi web và thiết kế S01–S07, không làm giao diện mới.
- Bỏ giao diện Compose riêng. `MainActivity` là WebView chạy Mimi web (bản `build:proto` đóng gói trong APK, hoặc
  `MIMI_WEB_URL`), có chọn ảnh/camera cho `<input type=file>` và quyền camera cho Scan Receipt.
- `web/NativeBridge.kt`: cài `window.mimiNativeAI` (web đã có `nativeEngine.ts`), tác vụ `image-analysis` và
  `ingredient-normalization` chạy qua Firebase AI Logic Android; `ai/WebContract.kt` đổi FoodResult → MealAnalysis.
- AI Diagnostics thành màn native riêng (nhấn giữ biểu tượng app). CI build Mimi web trước khi build APK.

## 2026-11-22 · Roadmap mới: Android Hybrid AI (Stage 0–3)

Người dùng chốt nền tảng thi là **Android** (thay quyết định Web/Chrome ngày 19/11), theo
[roadmap-2026-11-22.md](roadmap-2026-11-22.md). Nhánh `claude/project-thread-4y66r8`.

Mới:
- `android/`: app Kotlin + Compose "Mimi Food" (`app.mimi.food`), Firebase AI Logic 18.2.0 +
  `firebase-ai-ondevice` 16.0.0-beta08 (Gemini Nano qua AICore), App Check debug provider.
- `ai/FoodResult.kt` (FoodResult v1, `@Generable`), `ai/Prompts.kt` (food-v1), `ai/HybridFoodEngine.kt`
  (3 mode, inferenceSource từ SDK), `ai/QualityPolicy.kt` (Mimi Quality Fallback), `ai/OnDeviceModel.kt`
  (checkStatus/download Nano), `data/EventLog.kt` (log JSONL + correction), UI flow v1 + Developer panel.
- `.github/workflows/android.yml`: unit test + build APK debug, artifact `mimi-food-apk`.
- `docs/buildhybridai/food-result-v1.md`, `android-setup.md`.

Kiểm tra: unit test `QualityPolicyTest` trên CI. Chưa chạy trên máy thật.

## 2026-11-19 · Mimi 2.3, khóa USDA, chuẩn bị Gate 2

- "Mimi 2.3" là bản repo này đang chạy trên `mimi-food-devpost`; Mimi Food phát triển tiếp trên đó.
- Nhóm giữ khóa USDA hiện tại cho bản demo; tài liệu bỏ bước cấp khóa mới. Khóa chỉ ở Secret Manager.
- `deploy/redeploy-code.sh`: tự gắn `USDA_FDC_API_KEY` cho mimi-api khi có secret `usda-fdc-api-key` (chạm script cũ, thêm 1 khối).
- `webHybridEngine.ts`: bước có `inferenceSource` không rõ ghi `unknown` thay vì `cloud`.
- S05 thêm tiêu đề "Estimated Nutrition" (theo bản thiết kế); thêm `ra-soat-tai-lieu.md`.
- Thử gọi USDA thật từ máy làm việc của Claude: bị chặn mạng; sẽ kiểm qua mimi-api đã deploy.

## 2026-11-19 · Scan Food S01–S06 trên web (Gate 4, 5)

Mới:
- `frontend/src/food/`: hợp đồng dữ liệu theo brief (`types.ts`), lớp AI theo tác vụ (`ai/engine.ts`) với
  ba engine: web Hybrid (Firebase AI Logic, `PREFER_ON_DEVICE` chỉ trên Google Chrome desktop, còn lại
  `ONLY_IN_CLOUD`), giả (bản thử, luôn ghi "Demo data") và cầu nối native `window.mimiNativeAI` cho iOS/Android sau.
  `pipeline.ts`: ảnh → AI → chuẩn hóa tên (tác vụ chữ, local khi có Nano) → tra USDA; `history.ts`: Food History trên máy.
- `frontend/src/screens/FoodScan.tsx` + `styles/food.css` + `i18n/food.ts`: S01 Mimi AI Scan, S02 chụp/chọn ảnh,
  S03 tiến trình theo bước thật, S04 sửa nguyên liệu/gram/bản ghi USDA ("Please confirm" cho nguyên liệu không thấy),
  S05 kcal/protein/carbs/fat mỗi khẩu phần, FDC ID, thẻ "How Mimi analyzed this meal", S06 Food History (xem, xóa).
- `frontend/src/api/mockNutrition.ts`: USDA giả cho bản thử, mô tả luôn có "[Demo]".
- `frontend/e2e/food.spec.ts`: luồng S01→S06, kiểm không bao giờ hiện "On-device" ở bản thử, tính lại khi sửa gram.

Chạm code cũ: `Home.tsx` (nút vòng tròn thành "SCAN" mở S01), `App.tsx` (3 route), `api/mock.ts` (1 dòng),
`lib/localData.ts` (đăng xuất xóa Food History), `hybrid/hybridModel.ts` dùng app Firebase của Mimi khi live (App Check),
`e2e/demo.spec.ts` (vào Quét hóa đơn qua S01), `e2e/layout.spec.ts` (thêm 3 route).

Kiểm tra: `tsc -b`, `npm run build`, toàn bộ 17 test Playwright qua. Chưa chạy được AI thật: cần Chrome của người dùng (local)
và cấu hình Firebase AI Logic trên `mimi-food-devpost` (cloud).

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

- `docs/buildhybridai/ra-soat-tai-lieu.md`: rà soát 2 tài liệu so với bản đang làm (19/11 chiều).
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
