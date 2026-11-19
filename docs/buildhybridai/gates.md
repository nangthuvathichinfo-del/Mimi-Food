# Các bước (gate) và điều kiện nghiệm thu

Mỗi gate chỉ coi là xong khi đủ điều kiện nghiệm thu, có bằng chứng lưu lại. Gate sau không bắt đầu
phần phụ thuộc khi gate trước chưa đạt.

> Ghi chú: bản này soạn trước khi có file brief `BuildHybridAI_2026_Mimi_Food_Intelligence_Brief_Claude.md`;
> sẽ chỉnh tên và điều kiện cho khớp brief khi có.

## Gate 0 · Khảo sát và khả năng triển khai — ĐẠT (2026-11-19)

- Kết quả: [gate0-khao-sat.md](gate0-khao-sat.md).
- Nghiệm thu: bảng thành phần dùng lại, bảng đối chiếu yêu cầu, SDK có API Hybrid, build qua.

## Gate 1 · Gemini Nano chạy THẬT trên Chrome Desktop — CHỜ NGƯỜI DÙNG CHẠY

Công cụ: trang `frontend/ai-check.html` (`npm run build:gate1` → `dist-gate1/mimi-ai-check.html`,
một file tự chạy; khi deploy app thì ở `/ai-check`).

Chuẩn bị máy: Google Chrome Desktop 139+, `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`
= Enabled, khởi động lại Chrome, đủ dung lượng trống cho model.

| # | Bài thử | Đạt khi |
|---|---|---|
| 1 | Môi trường | Google Chrome ≥ 139, secure context, có `LanguageModel` |
| 2 | Tải model | `initializeDeviceModel()` xong, `availability` = `available` |
| 3 | Chữ, `ONLY_ON_DEVICE` | `inferenceSource = ON_DEVICE`, có nội dung, không phải câu lặp lại |
| 4 | JSON theo schema, `ONLY_ON_DEVICE` | như 3 + JSON hợp lệ có mảng `items` |
| 5 | Ảnh bữa ăn, `ONLY_ON_DEVICE` | như 3 (không bắt buộc cho Gate 1, bắt buộc trước Gate 3) |
| 6 | Thử mất mạng | Bật Offline, chạy lại 3 và 4: vẫn PASS với `navigator_onLine: false` |

Nghiệm thu Gate 1: bài 1, 3, 4 PASS và bài 6 làm được; file JSON báo cáo lưu vào
`docs/buildhybridai/evidence/` kèm ảnh chụp màn hình. Ghi thêm `availability_text_vi` để quyết định
ngôn ngữ trên máy.

## Gate 2 · Cloud fallback qua Firebase AI Logic

- Bật Firebase AI Logic (Gemini Developer API) và App Check cho web app trên `mimi-food-devpost`.
- Test: `PREFER_ON_DEVICE` trên Chrome có Nano → `ON_DEVICE`; trên trình duyệt không có Nano
  (Firefox/Safari hoặc Chrome tắt flag) → `IN_CLOUD`; `ONLY_IN_CLOUD` → `IN_CLOUD`.
- Nghiệm thu: ba trường hợp đều ghi đúng nguồn trên giao diện và trong báo cáo.

## Gate 3 · USDA FoodData Central

- Route backend mới `GET /api/nutrition/search?q=` và `GET /api/nutrition/food/{fdcId}`; khóa API
  trong Secret Manager; cache theo `fdcId`; chuẩn hóa về kcal, protein, chất béo, carb, chất xơ trên 100 g.
- Test Go: parse mẫu JSON FDC (Foundation, SR Legacy, Branded), tính theo gram, lỗi mạng / 429.
- Nghiệm thu: "boiled egg 100 g" trả số khớp FDC (sai số làm tròn ≤ 1%).

## Gate 4 · Scan Your Meal

- Ảnh → Nano (multimodal, JSON `items[{name, usda_query, grams}]`) → người dùng sửa món/gram →
  USDA → tổng dinh dưỡng bữa ăn. Hiện nhãn "Chạy trên máy" / "Chạy trên cloud".
- Test: e2e Playwright ở chế độ mock (AI giả có ghi rõ là giả, chỉ để test giao diện), test đơn vị
  phép cộng dinh dưỡng, chạy thật 5 ảnh mẫu trên Chrome của người dùng.
- Nghiệm thu: 5/5 ảnh ra danh sách món, sửa được, tổng dinh dưỡng đúng theo FDC; bằng chứng ON_DEVICE.

## Gate 5 · What Should I Eat Today?

- Thay trang "Sắp ra mắt" ở `/today`: lấy đồ đang có trong nhà + bữa đã ăn hôm nay → Nano gợi ý
  3 món (JSON) → USDA tính dinh dưỡng từng món.
- Nghiệm thu: gợi ý chỉ dùng nguyên liệu có trong nhà (kiểm bằng code), có dinh dưỡng, chạy được offline trên máy.

## Gate 6 · Đóng gói nộp bài

- Deploy lên `mimi-food-devpost`, video demo (có cảnh tắt mạng), README cuộc thi, CONTEST-LOG đầy đủ.
