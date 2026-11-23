# Mimi Food — đối chiếu Security & Production Checklist (23/11/2026)

Phạm vi: phần Mimi Food của bài thi #BuildHybridAI (web + Android), trên nhánh `claude/project-thread-4y66r8` (PR #5), commit 24fd2a8.
Phần thanh toán (PayPal/Braintree, mục 11–13 và test 3, 4, 5, 8) thuộc Mimi gốc, bản demo chạy `PAYPAL_MODE=fake`, chưa kiểm ở đây.

Ký hiệu: ✅ đã có và có bằng chứng · 🔧 vừa sửa hôm nay · ⚠️ còn việc người dùng phải làm · ⏳ để sau thi.

## P0

| Mục | Trạng thái | Bằng chứng |
|---|---|---|
| Secrets không xuống client | ✅ | Khóa USDA chỉ ở Secret Manager `usda-fdc-api-key`, gửi qua header `X-Api-Key` từ backend (`nutrition/fdc.go`), không log URL. Bundle build không có khóa nào ngoài Firebase web API key (khóa công khai theo thiết kế, được App Check bảo vệ). `google-services.json` và `.env` không có trong git (chỉ `.env.example`). |
| Phân quyền từng resource (IDOR) | ✅ + 🔧 test | Mọi route `/food/*` lấy uid từ token, dữ liệu nằm dưới `users/{uid}/...`; id trên URL chỉ là khóa con. Test mới `TestFoodDevicesScopedToCaller`: B không đọc được và không ghi đè được thiết bị của A dù dùng đúng id; không token → 401. |
| Firestore deny-by-default | ✅ | `backend/firestore.rules`: `allow read, write: if false` cho mọi document; client chỉ đi qua API. |
| Logs không chứa token / dữ liệu nhạy cảm | ✅ | Log HTTP chỉ ghi route, mã, thời gian; không ghi header Authorization. Lỗi USDA đổi sang mã ổn định, không lộ URL (`TestNutritionUpstreamErrorsHideDetails`). Ảnh món ăn không lên server: Nano xử lý trên máy, Cloud nhận qua Firebase AI Logic; ảnh đã bỏ EXIF/GPS trước khi gửi. |
| Chi phí AI: quota, giới hạn payload/token, rate limit, cảnh báo ngân sách | 🔧 + ⚠️ | 🔧 Gemini Cloud giới hạn `maxOutputTokens` 2048; ảnh thu về tối đa 1024 px. 🔧 Tra USDA giới hạn 120 lần/phút/người (`TestNutritionLookupsRateLimited`), ghi giới hạn 60 lần/phút/người (đã có). ✅ App Check Enforced trên AI Logic: chỉ app thật gọi được Gemini. ⚠️ Người dùng cần: đặt **budget alert** và hạ **quota theo người dùng** của Firebase AI Logic (xem dưới). |
| Giới hạn upload trước bước AI | 🔧 | Chặn loại file (allowlist MIME), quá 15 MB, và giờ kiểm **magic bytes** (JPEG/PNG/WebP/HEIC) nên file đổi đuôi bị chặn. Ảnh được vẽ lại qua canvas (bỏ EXIF, chỉ còn pixel). Test e2e: `fake.jpg` chứa `<script>` bị từ chối. |

## Test nghiệm thu mục 4 (phần áp dụng cho Food)

| Test | Kết quả |
|---|---|
| 1. Đổi ID để xem dữ liệu người khác | Đạt — `TestFoodDevicesScopedToCaller` |
| 6. File sai loại / giả MIME / quá dung lượng | Đạt — e2e `food.spec.ts` (fake.jpg, a.txt); quá 15 MB chặn bằng `MAX_BYTES` |
| 7. Gọi liên tiếp → rate limit | Đạt cho USDA và ghi (`TestNutritionLookupsRateLimited`, `TestAllowWriteSharedAcrossInstances`). Gemini: dựa vào quota của Firebase AI Logic (⚠️ cần chỉnh). |
| 9. Bundle và log không có secret | Đạt trên bản build cục bộ (quét `AIza…`, `X-Api-Key`). Nên quét lại bản deploy. |
| 2, 3, 4, 5, 8, 10 | Không thuộc Food hoặc ⏳ (thanh toán, backup) |

## Việc người dùng cần làm (Google Cloud console, project mimi-food-devpost)

1. **Budget alert:** Billing → Budgets & alerts → Create budget, phạm vi project mimi-food-devpost, số tiền ví dụ 500.000 đ, cảnh báo 50% / 90% / 100%. Lưu ý: đây là cảnh báo, không tự dừng chi tiêu.
2. **Quota Gemini theo người dùng:** IAM & Admin → Quotas, lọc "Firebase AI Logic" (firebasevertexai.googleapis.com), sửa "requests per minute per user" xuống khoảng 20 (mặc định 100).

## Vướng thời hạn thi (đề xuất để sau 1/12)

- **Quota AI theo người/ngày phía server:** Gemini được gọi thẳng từ app qua Firebase AI Logic (đó là yêu cầu của cuộc thi: hybrid Nano + Cloud), nên không chặn theo ngày ở backend được nếu không đổi kiến trúc. Hiện dựa vào App Check + quota/phút/người + budget alert.
- **Backup Firestore + thử khôi phục**, CI security scanning, audit log: P1, không ảnh hưởng demo.
- **Android vẫn dùng Gemini Developer API**: cần chuyển sang Vertex như web trước khi phát APK cho giám khảo.
