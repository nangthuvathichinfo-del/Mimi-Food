# FoodResult v1 · Prompt food-v1 · UI flow v1 (Stage 0–2, 22/11/2026)

Theo [roadmap-2026-11-22.md](roadmap-2026-11-22.md). Bản thi: **Android**, Firebase AI Logic hybrid,
Gemini Nano (AICore) on-device + Gemini Cloud fallback.

## Stage 0 · Scope (đã chốt)

> Mimi uses Firebase Hybrid AI to recognize meals on-device with Gemini Nano and seamlessly fall back to Gemini Cloud when needed.

Chỉ làm: Scan Your Meal (P0) → What Should I Eat Today? (P2, khi còn thời gian). Không custom model,
training, RAG, Memory Bank (roadmap mục 13).

## Stage 2 · FoodResult v1 (hợp đồng chung Nano / Cloud)

Code: `android/app/src/main/java/app/mimi/food/ai/FoodResult.kt` (`@Generable`, schema do KSP sinh, dùng
cho cả on-device lẫn cloud: SDK tự gửi cùng schema lên cloud khi fallback).

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `isFood` | boolean | Ảnh có phải đồ ăn/uống. `false` → màn hình "couldn't identify". Mở rộng so với roadmap để test ảnh không phải đồ ăn (Stage 13). |
| `dishName` | string | Tên món tiếng Anh ngắn, hoặc `"UNKNOWN"` |
| `alternatives` | string[] ≤ 3 | Món khác có thể đúng khi không chắc |
| `visibleIngredients` | string[] ≤ 8 | Chỉ nguyên liệu nhìn thấy, tên tiếng Anh chung |
| `portionSize` | `"small" \| "medium" \| "large"` | Khẩu phần ước tính cho một suất |
| `needsConfirmation` | boolean | Người dùng nên xác nhận/sửa |

```json
{
  "isFood": true,
  "dishName": "Grilled Chicken & Rice",
  "alternatives": [],
  "visibleIngredients": ["chicken", "rice", "lettuce"],
  "portionSize": "medium",
  "needsConfirmation": false
}
```

Không có field calories/protein/carbs/fat: dinh dưỡng do USDA + code tính (Stage 8, roadmap 3.1).
Không có field `confidence`: roadmap cấm dùng confidence tự sinh như xác suất.

Hậu xử lý (`sanitized()`): cắt độ dài, bỏ trùng, `dishName` rỗng/`unknown` → `UNKNOWN` và bật `needsConfirmation`.

Metadata đi kèm mỗi lần gọi (không nằm trong schema của model, ghi ở log `mimi-events.jsonl`):
`scanId, timestamp, purpose (primary|quality-fallback), mode, inferenceSource (ON_DEVICE|IN_CLOUD|UNKNOWN,
đọc từ response.inferenceSource), latencyMs, network, promptVersion, device`.

## Prompt food-v1

Code: `ai/Prompts.kt`. Cùng một câu cho Nano và Cloud, ảnh trước chữ sau (on-device bắt buộc có chữ, đúng 1 Bitmap ≤ 1024 px).

```text
Analyze the main food dish in the image.
Identify:
- the most likely dish, as a short common English name;
- up to 3 plausible alternatives only if you are uncertain;
- visible ingredients only;
- the estimated portion category for one serving: small, medium or large;
- whether the user should confirm the result.
If the image is not food, set isFood to false and dishName to UNKNOWN.
If you cannot identify the dish, set dishName to UNKNOWN and needsConfirmation to true.
If the photo is blurry, dark or shows several dishes, set needsConfirmation to true.
Do not invent hidden ingredients. Do not estimate calories or nutrition.
Return the provided structured schema only.
```

Giới hạn on-device: temperature 0.2, `maxOutputTokens` 256 (Firebase khuyên output < 256 token), cloud 512.
Đổi prompt → tăng `FOOD_VERSION` (food-v2…) để benchmark tách phiên bản.

## Fallback

- **Technical fallback** (SDK): `PREFER_ON_DEVICE` → Nano không có/không hỗ trợ request → Cloud.
- **Quality fallback** (Mimi, `QualityPolicy.kt`): chỉ khi mode `PREFER_ON_DEVICE`, kết quả từ `ON_DEVICE`,
  có mạng, công tắc bật, và (`!isFood` hoặc `dishName == UNKNOWN` hoặc `needsConfirmation`) → gọi lại
  `ONLY_IN_CLOUD`. Cloud lỗi thì giữ kết quả Nano. Cả hai lần gọi đều hiện trong thẻ "How Mimi analyzed this meal".

## UI flow v1 = luồng Scan Food S01–S06 của Mimi web

App Android **không có giao diện riêng**: nó chạy chính Mimi web (giao diện theo 2 tài liệu bàn giao,
`frontend/src/screens/FoodScan.tsx`) trong WebView, và thay "engine" AI bằng cầu nối native
`window.mimiNativeAI` mà web đã chờ sẵn (`frontend/src/food/ai/engine.ts` → `nativeEngine.ts`).

```text
Mimi web (S01 Scan chooser → S02 chụp/chọn ảnh → S03 tiến trình → S04 sửa nguyên liệu → S05 kết quả → S06 lịch sử)
        │  foodAI().analyzeMealImage(ảnh)            │  foodAI().normalizeIngredients(tên)
        ▼                                            ▼
window.mimiNativeAI.run("image-analysis")    window.mimiNativeAI.run("ingredient-normalization")
        │  (android/.../web/NativeBridge.kt)
        ▼
Firebase AI Logic Android · AiMode (Prefer on-device / Device only / Cloud only)
        ▼
FoodResult v1 ──(WebContract.kt)──▶ MealAnalysis của web: dishName, ingredients[{displayName, searchName,
                                    estimatedGrams, ...}] + alternatives, portionSize, needsConfirmation
        ▼
USDA (mimi-api; bản đóng gói dùng dữ liệu mẫu) → S05 kcal/protein/carbs/fat + "How Mimi analyzed this meal"
                                                  (badge Local/Cloud theo step.execution)
```

- Gram mỗi nguyên liệu do **code** ước tính từ `portionSize` (small 250 g, medium 400 g, large 600 g, chia đều),
  người dùng sửa ở S04. Model không đoán gram, không đoán calories.
- `isFood=false` hoặc `dishName=UNKNOWN` → web hiện lỗi "We couldn't confidently identify this meal" (kèm alternatives).
- AI Diagnostics (Stage 11) là màn native: nhấn giữ biểu tượng app → **AI Diagnostics**. Chọn mode, bật/tắt
  quality fallback, tải Gemini Nano, xem App Check debug token và log JSONL.

## Prompt food-v2 (23/11/2026)

Thử thật trên Chrome PC: Nano đoán "Cuban sandwich" cho ảnh sandwich gà tây và tự thêm ham, pickles, mustard,
peanut butter (không có trong ảnh). food-v2 sửa bằng hai cách, áp dụng cho cả web và Android:

- Prompt yêu cầu liệt kê nguyên liệu NHÌN THẤY trước, rồi mới đặt tên món từ các nguyên liệu đó; cấm thêm
  nguyên liệu chỉ vì "món này thường có". Không chắc món thì `needsConfirmation = true` (kéo theo Cloud fallback).
- Web: trong JSON Schema, `visibleIngredients` đứng trước `dishName` (model sinh JSON theo thứ tự).
  Android giữ thứ tự trường của `@Generable FoodResult` (đổi thứ tự constructor sẽ vỡ code gọi).

S04 có thêm nút "Not right? Check again with Cloud" khi kết quả ảnh do Nano tạo: gửi lại ảnh cho Gemini Cloud
(web: `analyzeFoodCloud`; Android: payload `cloud: true`).
