# Các bước (gate) và điều kiện nghiệm thu

Theo hai tài liệu bàn giao của Liên (17/11/2026): "Mimi Food – Liên bàn giao" (định hướng sản phẩm,
USDA) và bản thiết kế màn hình S01–S07 với nghiệm thu AC01–AC07. Tóm tắt: [brief-tom-tat.md](brief-tom-tat.md).
Mỗi gate chỉ xong khi đủ điều kiện nghiệm thu và có bằng chứng lưu lại.

## Gate 0 · Khảo sát và khả năng triển khai — ĐẠT (19/11)

- Kết quả: [gate0-khao-sat.md](gate0-khao-sat.md).

## Gate 1 · GO/NO-GO Local AI trên Chrome Windows — CHỜ CHẠY TRÊN MÁY

Trả lời câu hỏi (1)–(3) của bản thiết kế: Chrome nào chạy được on-device qua Firebase AI Logic, có nhận
ảnh không, nếu không thì tác vụ chữ nào chạy local.

Công cụ: `frontend/ai-check.html` (`npm run build:gate1` → `dist-gate1/mimi-ai-check.html`).
Chuẩn bị: Google Chrome Desktop 139+, `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` = Enabled.

| # | Bài thử | Đạt khi |
|---|---|---|
| 1 | Môi trường | Google Chrome ≥ 139, secure context, có `LanguageModel` |
| 2 | Tải model | `availability` = `available` |
| 3 | Chữ, `ONLY_ON_DEVICE` | `inferenceSource = ON_DEVICE`, có nội dung, không lặp lời nhắc |
| 4 | Chuẩn hóa nguyên liệu → JSON (tác vụ local của phương án B) | như 3 + JSON hợp lệ |
| 5 | Ảnh món ăn, `ONLY_ON_DEVICE` (quyết định phương án A) | như 3 |
| 6 | Mất mạng | Offline, chạy lại 3 và 4: vẫn PASS, `navigator_onLine: false` |

Quyết định:
- 1, 3, 4, 5 PASS → **Phương án A**: nhận diện ảnh local, cloud là fallback.
- 1, 3, 4 PASS, 5 FAIL → **Phương án B**: ảnh qua cloud, chuẩn hóa nguyên liệu (tên USDA, raw/cooked) chạy local.
- 3 FAIL → NO-GO cho Local AI; không được gắn nhãn Hybrid (theo bản thiết kế mục 5).

Bằng chứng: file JSON báo cáo + ảnh chụp màn hình, lưu vào `docs/buildhybridai/evidence/`
(ghi phiên bản Chrome, SDK, model theo câu hỏi mục 9).

## Gate 2 · Cloud qua Firebase AI Logic (AC06 phần cloud)

- Bật Firebase AI Logic (Gemini Developer API) + App Check cho web app trên `mimi-food-devpost`.
- Test: `ONLY_IN_CLOUD` → `IN_CLOUD`; `PREFER_ON_DEVICE` trên trình duyệt không có Nano → `IN_CLOUD`;
  trên Chrome có Nano → `ON_DEVICE`.
- Nghiệm thu: mỗi bước suy luận ghi `{task, provider, model, execution: local|cloud, durationMs, status}`.
  (Đã có trong code: `webHybridEngine.ts`; nguồn không rõ thì ghi `unknown`, không đoán là cloud.)
- Cách chạy: sau khi deploy bằng `deploy/redeploy-code.sh mimi-food-devpost`, mở
  `https://mimi-food-devpost.web.app/ai-check.html` (bản live, có App Check) và bấm bài 6 trên:
  (a) Google Chrome có Nano, (b) Safari iPhone, (c) Edge hoặc Chrome không bật cờ. Lưu JSON vào `evidence/`.
- Gate 3 trên bản deploy: `redeploy-code.sh` tự gắn secret `usda-fdc-api-key` nếu đã tạo.

## Gate 3 · USDA proxy và bộ tính dinh dưỡng (AC04, AC07) — CODE XONG, CHỜ GẮN KHÓA VÀO mimi-api ĐỂ CHẠY THẬT

- Backend Go: `GET /api/nutrition/search?q=` và `GET /api/nutrition/food/{fdcId}`; key trong Secret
  Manager (`usda-fdc-api-key`), gửi qua header `X-Api-Key`, không log URL; cache theo `fdcId`; giới hạn tần suất.
- Ánh xạ theo **mã chất dinh dưỡng**: Energy kcal (1008, hoặc 2047/2048 Atwater khi 1008 vắng, ghi rõ),
  Protein (1003), Carbohydrate by difference (1005), Total lipid (1004); đơn vị phải là g / kcal.
- Ưu tiên Foundation / SR Legacy; khớp raw/cooked; không tự lấy kết quả đầu tiên.
- Phép tính: `N = Σ grams/100 × N_per100g`; thiếu thì ghi `missingNutrients`, không đổi thành 0.
- Test Go: JSON mẫu FDC (Foundation, SR Legacy, Branded), kJ vs kcal, thiếu chất, 404, 429, key sai.
- Nghiệm thu: bảng 5 nguyên liệu (egg, chicken breast, avocado, broccoli, rice) có fdcId truy vết được.

## Gate 4 · Scan Food P0 (S01–S05; AC01–AC04, AC06) — CODE XONG, test bản thử qua; chờ chạy AI thật

- S01: nút "Scan" trên Home mở chọn Scan Receipt / Scan Food. Scan Receipt giữ nguyên luồng cũ.
- S02 chụp/tải ảnh (4:3, lỗi quyền, ảnh sai, quá lớn) → S03 tiến trình theo trạng thái thật →
  S04 sửa nguyên liệu/gram, "Please confirm" cho dầu/sốt → S05 kcal/protein/carbs/fat, FDC ID,
  thẻ "How Mimi analyzed this meal".
- Test: e2e Playwright ở chế độ mock (AI giả có nhãn "mock", chỉ test giao diện); Scan Receipt hồi quy;
  5 món test của Liên chạy thật trên Chrome.

## Gate 5 · Food History P1 (S06; AC05, AC07) — bản lưu trên máy xong; lưu Firestore theo user để sau nếu cần

- Lưu sau khi xác nhận; không tạo transaction, không trừ kho; xóa được; rules theo user.

## Gate 6 · What Should I Eat Today? (S07)

- Hai tài liệu khác nhau: bản bàn giao đưa 5 món chọn lọc vào MVP, bản thiết kế để P2 và giữ "Coming soon".
  Chờ Liên chốt. Nếu làm: 5 món cố định, nguyên liệu, các bước, dinh dưỡng từ Gate 3; không tuyên bố cá nhân hóa theo kho.

## Gate 7 · Nộp bài (mốc 26–29/11)

- Deploy `mimi-food-devpost`, video tiếng Anh ≤ 3 phút (có cảnh Local/Cloud), README, CONTEST-LOG,
  kiểm repo không có key.
