# Mimi Food — đối chiếu Security & Production Checklist (23/11/2026, cập nhật 25/11)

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
| Chi phí AI: quota, giới hạn payload/token, rate limit, cảnh báo ngân sách | 🔧 + ⚠️ | 🔧 Gemini Cloud giới hạn `maxOutputTokens` 2048; ảnh thu về tối đa 1024 px. 🔧 Tra USDA giới hạn 120 lần/phút/người (`TestNutritionLookupsRateLimited`), ghi giới hạn 60 lần/phút/người (đã có). ✅ App Check Enforced trên AI Logic: chỉ app thật gọi được Gemini. ✅ **Budget alert** đã có: "Firebase Project mimi-food-devpost", hằng tháng, 1.000.000 ₫, cảnh báo 50% / 90% / 100% (ảnh chụp 25/11: project files `buildhybridai/evidence/budget-alert-2026-11-25.png`). ✅ **Quota theo người dùng** của Firebase AI Logic không chỉnh được trên project này (25/11: mọi dòng quota của `firebasevertexai.googleapis.com` đều Adjustable = No). Thay bằng: App Check Enforced (chỉ app thật gọi được), `maxOutputTokens` 2048, ảnh ≤ 1024 px, cầu nối Android chỉ cho trang Mimi, và budget alert. Spend cap: chưa bật trước 1/12 để demo không bị dừng giữa chừng. |
| Cầu nối AI trên Android chỉ cho trang của Mimi (25/11) | 🔧 | Trước đây WebView không chặn điều hướng: bấm link cửa hàng (Channel3, Calendar) là trang ngoài mở ngay trong WebView và gọi được `MimiAndroid.run` → Gemini bằng App Check của app (tốn tiền AI, sai quyền tối thiểu). Giờ: link ngoài mở bằng trình duyệt của máy (`shouldOverrideUrlLoading`), shim chỉ cài cho origin của Mimi, và `NativeBridge.run` kiểm lại origin trang hiện tại trước khi chạy (lần bị chặn ghi `bridge_blocked`, chỉ ghi origin). Test JVM `OriginsTest` (tên miền giả, `@`, http, file:, javascript:, data:). `DiagnosticsActivity` không còn export. |
| Giới hạn upload trước bước AI | 🔧 | Chặn loại file (allowlist MIME), quá 15 MB, và giờ kiểm **magic bytes** (JPEG/PNG/WebP/HEIC) nên file đổi đuôi bị chặn. Ảnh được vẽ lại qua canvas (bỏ EXIF, chỉ còn pixel). Test e2e: `fake.jpg` chứa `<script>` bị từ chối. |

## Thanh toán (Mimi gốc, bản demo `PAYPAL_MODE=fake`) — rà 25/11

| Mục | Trạng thái | Bằng chứng |
|---|---|---|
| Webhook ký số | ✅ | Braintree: HMAC-SHA1 theo public key của Mimi, payload ≤ 64 KB. `TestCardWebhook`: chữ ký sai / public key khác bị từ chối; tin cũ đến muộn không ghi đè trạng thái; kind lạ bỏ qua. `TestParseWebhook`. |
| Idempotency | ✅ | `TestOnlineFlow`: capture lần 2 trả đúng capture cũ, chỉ 1 lần thu tiền; hoàn tiền vượt số đã trả bị từ chối. `TestIdempotency`: cùng `Idempotency-Key` chỉ áp dụng 1 lần, khác body bị từ chối, key tách theo người. `TestFakeIsStatelessAndIdempotent`. |
| User duyệt trước khi trả | ✅ | `TestCheckoutGuards`: không `approve` → `approval_required`; không có vai trò → 403; id kiểu `../x` → 404. |
| Server tự tính số tiền | 🔧 | Checkout không nhận `amount` từ client; giá lấy từ bảng giá server. Món chọn "giá hóa đơn cũ" giờ được server tra lại trên hóa đơn đã lưu của chính người dùng (`Service.WithReceiptPrices`, `fsstore.Store.Prices`); `price_vnd` client gửi chỉ làm mốc cho price guard. Không có hóa đơn khớp thì bỏ lựa chọn. Test `TestDemoShopBasket`: sửa giá bánh mì xuống 1.000 đ vẫn thu 50.000 đ và hỏi lại; người khác không dùng được hóa đơn của chủ nhà. |

Lệnh chạy lại: `cd backend && go test ./...` — tất cả gói đạt ngày 25/11 (nhánh `claude/project-thread-f1szpk`).

## Test nghiệm thu mục 4 (phần áp dụng cho Food)

| Test | Kết quả |
|---|---|
| 1. Đổi ID để xem dữ liệu người khác | Đạt — `TestFoodDevicesScopedToCaller` |
| 6. File sai loại / giả MIME / quá dung lượng | Đạt — e2e `food.spec.ts` (fake.jpg, a.txt); quá 15 MB chặn bằng `MAX_BYTES` |
| 7. Gọi liên tiếp → rate limit | Đạt cho USDA và ghi (`TestNutritionLookupsRateLimited`, `TestAllowWriteSharedAcrossInstances`). Gemini: dựa vào quota của Firebase AI Logic (⚠️ cần chỉnh). |
| 9. Bundle và log không có secret | Đạt trên bản build cục bộ (quét `AIza…`, `X-Api-Key`). Nên quét lại bản deploy. |
| 3. Sửa amount khi checkout | Đạt — `TestCheckoutGuards`, `TestDemoShopBasket` (giá hóa đơn bị sửa) |
| 4. Capture/refund/webhook gửi hai lần | Đạt — `TestOnlineFlow`, `TestIdempotency`, `TestCardWebhook` |
| 5. Webhook không chữ ký hợp lệ | Đạt — `TestCardWebhook` |
| 8. Prompt injection đòi thanh toán | Đạt theo thiết kế — AI Food chỉ trả JSON món ăn, không có tool thanh toán; checkout bắt buộc `approve` của người dùng. Trang ngoài không còn chạm được cầu nối AI trên Android. |
| 2, 10 | Không thuộc Food hoặc ⏳ (backup) |

## Việc người dùng cần làm (Google Cloud console, project mimi-food-devpost)

1. ✅ (đã có, 25/11) **Budget alert:** Billing → Budgets & alerts → Create budget, phạm vi project mimi-food-devpost, số tiền ví dụ 500.000 đ, cảnh báo 50% / 90% / 100%. Lưu ý: đây là cảnh báo, không tự dừng chi tiêu.
2. ❌ (không chỉnh được, xem bảng P0) **Quota Gemini theo người dùng:** IAM & Admin → Quotas, lọc "Firebase AI Logic" (firebasevertexai.googleapis.com), sửa "requests per minute per user" xuống khoảng 20 (mặc định 100).

## Vướng thời hạn thi (đề xuất để sau 1/12)

- **Quota AI theo người/ngày phía server:** Gemini được gọi thẳng từ app qua Firebase AI Logic (đó là yêu cầu của cuộc thi: hybrid Nano + Cloud), nên không chặn theo ngày ở backend được nếu không đổi kiến trúc. Hiện dựa vào App Check + quota/phút/người + budget alert.
- **Backup Firestore + thử khôi phục**, CI security scanning, audit log: P1, không ảnh hưởng demo.
- **Android dùng App Check debug provider**: hợp lệ cho bản thi; bản phát hành thật phải đổi sang Play Integrity.
- ~~Android vẫn dùng Gemini Developer API~~ → **xong 25/11** (bản 0.3): Android gọi Cloud qua Vertex AI như web. Không chạm secret/quyền/dữ liệu; vẫn qua App Check; chi phí tính vào billing mimi-food-devpost (có budget alert).

## App Check cho giám khảo (Android, đang chờ quyết định 25/11)

APK đang dùng App Check **debug provider**: mỗi máy tự sinh một debug token, phải được thêm tay trong Firebase
console thì Cloud mới chạy. Máy của giám khảo vì vậy chỉ chạy được Gemini Nano (nếu máy hỗ trợ), Cloud bị chặn.
Play Integrity không giúp được vì APK cài ngoài Play Store không được Play nhận diện.
Các hướng: (a) giám khảo gửi debug token để mình thêm; (b) gắn sẵn một debug token chung vào APK (luật cuộc thi
cho phép debug token; rủi ro: ai giải nén APK cũng gọi được Gemini bằng credit của project tới khi xóa token, giảm
bằng budget alert + xóa token sau 16/12); (c) để Cloud trên APK chỉ cho video demo, giám khảo thử Cloud ở bản web.

## Đăng nhập Google native trong APK (25/11)

- Google ID token chỉ trả cho trang thuộc origin cho phép (`Origins.isAllowed` kiểm lại trong `NativeBridge.googleSignIn`), không ghi log, không lưu trên máy; web đổi ngay thành phiên Firebase bằng `signInWithCredential`.
- Backend không đổi: vẫn xác thực Firebase ID token và kiểm quyền từng resource (test IDOR ở trên vẫn áp dụng).
- Đăng nhập lại cho thao tác nhạy cảm (xóa tài khoản) dùng `reauthenticateWithCredential` với token mới, nên `auth_time` vẫn mới.


## Tài khoản dùng thử chung cho giám khảo (27/11)

- Người dùng chọn tạo **một tài khoản chung** cho giám khảo (thay vì để giám khảo tự đăng nhập Google).
  Cách làm: bật provider **Email/Password** trong Firebase Auth (mimi-food-devpost), tạo tay một user trong
  console. Màn chào có link nhỏ "Judge / tester sign-in" → form email + mật khẩu (`signInWithEmailAndPassword`).
- Quyền tối thiểu: đây là một user thường, role owner của chính dữ liệu của nó; không có quyền admin, không đọc
  được dữ liệu người khác (backend vẫn kiểm quyền từng resource, test IDOR ở trên vẫn áp dụng).
- Không xóa được tài khoản chung: backend đọc `PROTECTED_UIDS` (uid, không phải bí mật) và `DELETE /me` trả 403
  `forbidden` cho các uid đó — `TestDeleteMeProtectedAccount`.
- Thanh toán trên mimi-food-devpost là giả (`PAYPAL_MODE=fake`); chi phí AI chặn bằng App Check + rate limit
  theo người + budget alert. Tài khoản chung dùng chung một hạn mức theo uid.
- Mật khẩu chỉ nằm trong ô "Testing instructions" của Devpost (giám khảo xem), không ở repo. Brute force: Firebase
  tự chặn (`auth/too-many-requests`).
- Sau 16/12: xóa user này trong console (hoặc đổi mật khẩu) và tắt provider Email/Password nếu không dùng nữa.

## Quét hóa đơn hybrid (29/11, công tắc `RECEIPT_NANO`, tắt mặc định)

- Đọc ảnh bill qua Firebase AI Logic hybrid inference (Nano trên Chrome, SDK tự chuyển Gemini Cloud), giống quét món. Cloud qua SDK: `maxOutputTokens` 8192 (bill tối đa 80 dòng/ảnh), ảnh ≤ 1536 px, tối đa 3 ảnh/bill, App Check Enforced.
- ⚠️ Hạn mức 20 bill/ngày/người của server chỉ chặn bước xếp nhóm (`POST /receipts/read-text`), không chặn lượt Cloud đọc ảnh qua SDK. Cùng mức rủi ro với quét món; biện pháp bù như mục chi phí AI ở bảng P0 (App Check, trần token, budget alert).
- `POST /receipts/read-text`: route private (auth + App Check + quyền ghi hóa đơn), body ≤ 128 KB, chữ từ máy kiểm tra như dữ liệu người dùng nhập (3 trang, 80 dòng/trang, 150 dòng, tên ≤ 120 ký tự, số tiền là số, số lượng 0–10.000) trước khi trừ quota hay gọi Cloud (`TestReadText`). Cloud xếp nhóm không nhận số tiền; tiền, số lượng, tên in trên bill luôn lấy từ bản đọc ở máy. `read_by` chỉ là nhãn hiển thị, giá trị lạ coi là cloud.
- Log không ghi tên món hay số tiền (chỉ số trang, số dòng, thời gian, mã lỗi).
