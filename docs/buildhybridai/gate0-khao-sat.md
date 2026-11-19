# Gate 0 · Khảo sát Mimi và khả năng triển khai Hybrid AI

Ngày: 2026-11-19 · Mốc code: `1716911` (Mimi 0028)

## 1. Mimi hiện có gì

| Thành phần | Vị trí | Dùng lại cho cuộc thi |
|---|---|---|
| React 19 + Vite PWA, TypeScript | `frontend/` | Nền giao diện cho hai tính năng mới |
| Firebase JS SDK **13.0.0** (đã có `firebase/ai`, hỗ trợ Hybrid: `InferenceMode`, `onDeviceParams`, `inferenceSource`, `initializeDeviceModel`) | `frontend/package.json` | Không cần nâng cấp SDK (yêu cầu tối thiểu 12.5.0) |
| Firebase Auth, App Check (reCAPTCHA Enterprise) | `frontend/src/lib/firebase.ts` | App Check cần cho Cloud fallback (AI Logic bắt buộc App Check từ 02/11/2026) |
| Màn chụp ảnh: camera trong trang, chọn ảnh thư viện, `grabFrame`, nén ảnh | `frontend/src/screens/Scan.tsx`, `frontend/src/lib/image.ts` | Tách phần chụp ảnh dùng cho **Scan Your Meal** |
| Màn "Hôm nay ăn gì?" (đang là trang "Sắp ra mắt"), route `/today`, nút trên Home | `frontend/src/screens/Stub.tsx` (`TodayMeal`), `Home.tsx:50` | Chỗ gắn sẵn cho **What Should I Eat Today?** |
| Kho đồ trong nhà (items, số lượng, sắp hết) | `frontend/src/api/hooks.ts`, `backend/internal/item`, `home` | Gợi ý món từ nguyên liệu đang có |
| Song ngữ vi/en | `frontend/src/i18n/` | Chuỗi cho màn mới |
| Chế độ mock (không cần backend) | `VITE_API_MODE=mock`, `src/api/mock.ts` | Demo và test e2e không cần server |
| Gemini trên Vertex AI ở backend Go (đọc hóa đơn, giá, giao hàng, Ask Mimi) | `backend/internal/gcp/gemini` | Giữ nguyên; là "AI cloud" có sẵn, không phải phần Hybrid |
| Playwright e2e, CI GitHub Actions | `frontend/e2e`, `.github/workflows/ci.yml` | Thêm test cho phần mới |

## 2. Đối chiếu yêu cầu cuộc thi với kiến trúc

| Yêu cầu | Hiện trạng | Việc cần làm |
|---|---|---|
| AI chạy trên thiết bị bằng Gemini Nano qua Firebase AI Logic Hybrid | Chưa có. Mọi AI hiện đi qua backend (Vertex AI) | Module mới `src/hybrid/hybridModel.ts` gọi `getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })` ngay trong trình duyệt |
| Chứng minh kết quả ON_DEVICE thật | Chưa có | Trang kiểm chứng `ai-check.html` (Gate 1), bằng chứng JSON + thử mất mạng |
| Cloud fallback | Có Gemini cloud ở backend, nhưng không qua AI Logic | `PREFER_ON_DEVICE` với `inCloudParams` (Gemini Developer API qua AI Logic) trên project `mimi-food-devpost`, cần bật AI Logic + App Check |
| Scan Your Meal | Có camera/ảnh cho hóa đơn | Màn mới: ảnh → Gemini Nano (multimodal, JPEG/PNG) → danh sách món + gram → USDA |
| What Should I Eat Today? | Có route và nút, trang trống | Gợi ý món từ đồ trong nhà + mục tiêu dinh dưỡng, chạy trên máy |
| Dinh dưỡng từ USDA FoodData Central | Chưa có | Gọi FDC API (`/fdc/v1/foods/search`, `/food/{id}`) qua backend hoặc Cloud Function để giữ API key; cache theo `fdcId` |

## 3. Kết quả kiểm tra kỹ thuật (đã chạy)

- `firebase@13.0.0` cài được, `tsc -b` và `vite build` qua với module Hybrid mới.
- Đọc mã SDK: ở `ONLY_ON_DEVICE`, nếu máy không có model SDK **ném lỗi**, không rơi sang cloud;
  `PREFER_ON_DEVICE` chỉ chạy trên máy khi `LanguageModel.availability()` là `available` và yêu cầu
  hợp lệ (không function calling, ảnh chỉ JPEG/PNG), ngược lại gọi cloud.
- **Phát hiện quan trọng:** Chromium (không phải Google Chrome) có sẵn một `LanguageModel` giả: báo
  `available` rồi trả về "On-device model is not available in Chromium, this API is just echoing back
  the input". SDK vẫn gắn `inferenceSource = ON_DEVICE` cho câu trả lời giả này. Trang Gate 1 vì vậy
  bắt buộc trình duyệt là **Google Chrome** (`userAgentData.brands`) và loại câu trả lời lặp lại lời nhắc.
  Đã kiểm trên Chromium headless: trang báo FAIL đúng như mong muốn.
- Không thể có kết quả ON_DEVICE thật trong máy chủ cloud: cần Chrome Desktop của người dùng.

## 4. Rủi ro và cách xử lý

| Rủi ro | Xử lý |
|---|---|
| Gemini Nano có thể chưa hỗ trợ tiếng Việt | Brief chốt thị trường Mỹ, giao diện `en-US`: prompt và JSON bằng tiếng Anh. Gate 1 vẫn ghi `availability_text_vi` để tham khảo |
| Máy người dùng không đủ phần cứng / dung lượng | Cloud fallback; ghi rõ nguồn suy luận trên giao diện |
| Ảnh trên máy chỉ nhận JPEG/PNG, giới hạn ~9216 token | `imagePart()` chuyển sang JPEG, thu nhỏ cạnh dài 1024px |
| App Check bắt buộc cho AI Logic cloud | Dùng reCAPTCHA Enterprise sẵn có; dev dùng debug token |
| Khóa USDA FDC không được lộ; key cũ đã lộ trong ảnh chụp | Thu hồi, cấp key mới; gọi qua backend Go (route mới), khóa trong Secret Manager |
| Không làm hỏng demo `mimi-1-5` | Chỉ deploy lên `mimi-food-devpost` |
