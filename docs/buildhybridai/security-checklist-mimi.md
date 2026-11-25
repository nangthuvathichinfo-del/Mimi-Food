# Security & Production Checklist cho Vibe Coding — Áp dụng cho Mimi

**Ngày tổng hợp:** 23/11/2026 · **Cập nhật:** 25/11/2026 (trạng thái Mimi Food + quy trình)  
**Mục tiêu:** Chuyển bộ infographic “10 security holes AI leaves in vibe-coded apps” thành nguyên tắc kiểm tra trước khi ứng dụng có người dùng thật. Phần bổ sung dành cho các ứng dụng sử dụng AI, dữ liệu cá nhân và thanh toán như Mimi.

> **Nguyên tắc cốt lõi:** AI có thể viết code, nhưng không được quyết định *trust boundary* thay con người. Cần xác định ai được phép làm gì, dữ liệu nào được tin, secret nằm ở đâu, tiền được phép di chuyển lúc nào và hệ thống xử lý ra sao khi request bị giả mạo hoặc lặp lại.

## 1. Mười lỗ hổng từ infographic — bản chuẩn hóa

| # | Lỗ hổng | Nguyên tắc / biện pháp triển khai |
|---|---|---|
| 1 | API keys trong frontend | Không đưa **secret** xuống client; lưu ở backend, env được quản lý an toàn hoặc Secret Manager. Phân biệt secret với public client ID vốn được phép hiển thị. |
| 2 | Bảng dữ liệu mở cho mọi người | **Deny by default**. Supabase cần RLS và policy cho từng thao tác; Firestore cần Security Rules hoặc chỉ cho truy cập thông qua API có kiểm quyền. |
| 3 | Đổi ID để xem dữ liệu người khác | Chống **IDOR/BOLA**: backend xác thực người gọi và kiểm quyền đối với **từng resource**, không tin ID gửi từ URL/request. |
| 4 | `/admin` có thể bị truy cập | Không dựa vào việc giấu đường dẫn/nút bấm. Kiểm tra role và quyền thực hiện thao tác ở backend. |
| 5 | Không giới hạn đăng nhập | Rate limit, backoff, phòng chống credential stuffing; dùng CAPTCHA hoặc cơ chế thử thách khi có dấu hiệu bất thường. |
| 6 | Link reset mật khẩu không hết hạn | Token có thời hạn ngắn, sử dụng một lần, hết hiệu lực sau khi đặt lại mật khẩu; không lưu token dạng plaintext. |
| 7 | Cho phép tải lên mọi loại file | Allowlist định dạng, giới hạn dung lượng, kiểm MIME và magic bytes, đổi tên, ngăn file được thực thi; rà soát thêm xử lý file độc hại khi phù hợp. |
| 8 | Email và token nằm trong logs | Redact token, cookie, Authorization header, secret và thông tin cá nhân không cần thiết; kiểm cả error reporting và traces. |
| 9 | Không có bản sao lưu | Backup tự động, retention/mã hóa/phân quyền phù hợp và **thử khôi phục** định kỳ. **Lưu ý dịch:** “No backups” là “Không có bản sao lưu”, không phải “Không có hạn chế về số lượng sao lưu”. |
| 10 | Không giới hạn tiền sử dụng AI API | Cấu hình budget/quota của nhà cung cấp nơi được hỗ trợ; bổ sung hạn mức từng user, rate limit, giới hạn token/request, monitoring và cảnh báo. Budget alert không nhất thiết là hard spending cap. |

## 2. Mười lỗ hổng nên bổ sung cho app AI + thanh toán

| # | Rủi ro | Yêu cầu kiểm soát |
|---|---|---|
| 11 | Webhook bị giả mạo | Xác thực chữ ký webhook, loại event, nguồn và trạng thái; xử lý retry an toàn. |
| 12 | Tin số tiền từ frontend | Backend tự truy xuất dữ liệu giỏ hàng và tính/kiểm amount, currency, tax, discount trước khi tạo/capture payment. |
| 13 | Thanh toán/hoàn tiền trùng | Idempotency key; lưu trạng thái giao dịch; xử lý retry, timeout và race condition. |
| 14 | Broken authorization ở API | Kiểm quyền ở tất cả endpoint, theo user/household/resource/action; không chỉ đường dẫn admin. |
| 15 | Prompt injection | Xem email, web, tài liệu, receipt và nội dung từ tool là dữ liệu không đáng tin; không để nội dung đó tự cấp quyền thực hiện action. |
| 16 | AI tool permissions quá rộng | Cấp quyền tối thiểu cho agent/tool; tách đọc và ghi; thanh toán và hoàn tiền cần user approval. |
| 17 | CORS cấu hình quá rộng | Chỉ cho origin hợp lệ; đặc biệt kiểm soát khi gửi credentials và cấu hình cookies/CSRF liên quan. |
| 18 | XSS / HTML injection | Escape/sanitize theo ngữ cảnh; không đưa nội dung người dùng hoặc AI-generated vào HTML tin cậy bằng cách render thẳng. |
| 19 | Dependency / supply-chain | Kiểm tra tên package, nguồn, version, lockfile, vulnerability; đề phòng package giả do AI đề xuất. |
| 20 | Thiếu monitoring và audit trail | Theo dõi lỗi, thanh toán, thao tác nhạy cảm và agent actions; ghi ai làm gì và lúc nào, nhưng không ghi secret. |

## 3. Áp dụng ưu tiên cho Mimi

### P0 — Chặn trước khi có người dùng thật

> Trạng thái cho **Mimi Food** (project `mimi-food-devpost`), cập nhật 25/11/2026 sau PR #5, #6 (đã merge) và #8. Bằng chứng chi tiết: `security-evidence-food.md`.

- [x] **Secrets:** bundle frontend, repo và log không chứa khóa bí mật. Khóa USDA ở Secret Manager, gọi từ backend. CI có job `secrets` quét mỗi PR. PayPal/Braintree đang ở chế độ fake. *(Firebase web API key là khóa công khai theo thiết kế, được App Check bảo vệ.)*
- [x] **Phân quyền:** mọi route lấy danh tính từ token; dữ liệu nằm dưới `users/{uid}`. Test `TestFoodDevicesScopedToCaller`, `TestCheckoutGuards`, `TestCan`.
- [x] **Bảo vệ dữ liệu:** Firestore rules `allow read, write: if false`; client chỉ đi qua API.
- [x] **Logs:** không ghi token/Authorization; lỗi USDA không lộ URL; ảnh món ăn không lên server. Log Android tự xóa sau 30 ngày (PR #7).
- [x] **Chi phí AI:** App Check Enforced; `maxOutputTokens` 2048; ảnh ≤ 1024 px; USDA 120 lần/phút/người; ghi 60 lần/phút/người; cầu nối AI Android chỉ cho trang Mimi (PR #6); budget alert 1.000.000 ₫/tháng (50/90/100%). *Quota Gemini theo người dùng không chỉnh được trên project này (Adjustable = No) nên dùng các lớp trên thay thế. Spend cap chưa bật trước 1/12.*
- [x] **Payment integrity:** server tự tính tiền, kể cả giá hóa đơn cũ do server tra lại (PR #6, `TestDemoShopBasket`); bắt buộc người dùng duyệt; capture/refund idempotent (`TestOnlineFlow`, `TestIdempotency`).
- [x] **Webhook:** Braintree ký HMAC, chặn chữ ký sai, bỏ qua tin cũ đến muộn (`TestCardWebhook`, `TestParseWebhook`).

### P1 — Củng cố trước khi mở rộng (để sau 1/12)

- [ ] Login/reset: dùng Firebase Auth (Google sign-in), chưa tự kiểm brute force.
- [x] Upload ảnh: allowlist MIME, ≤ 15 MB, kiểm magic bytes, vẽ lại qua canvas để bỏ EXIF/GPS (e2e `food.spec.ts`).
- [ ] Backup Firestore + thử khôi phục.
- [~] XSS/CORS/CSRF: không dùng `dangerouslySetInnerHTML` cho nội dung người dùng/AI; link ngoài có `rel="noopener noreferrer"`; backend không bật CORS rộng. Chưa có test riêng.
- [ ] Quét lỗ hổng thư viện (govulncheck, npm audit) trong CI. Hiện mới có quét secret.
- [ ] Audit log cho thanh toán / thay đổi quyền / hành động AI.
- [ ] Android bản phát hành: đổi App Check debug sang Play Integrity; chuyển Gemini Developer API sang Vertex như web.

### Quy trình bảo mật cho mỗi thay đổi (áp dụng cho người và AI agent)

1. **Trước khi code:** xác định thay đổi chạm mục nào trong P0 (secret, quyền, dữ liệu, log, chi phí AI, tiền, webhook).
2. **Khi code:** không tin client với quyền, giá tiền hay trạng thái; secret chỉ ở server/Secret Manager; nội dung AI và trang ngoài là dữ liệu không tin cậy.
3. **Test làm bằng chứng:** mỗi mục P0 bị chạm phải có test tự động chứng minh (ví dụ IDOR, sửa giá, webhook giả, gọi lặp).
4. **PR:** CI phải xanh (backend, emulator, frontend, secrets, apk). Ghi bằng chứng vào `security-evidence-food.md` cùng PR.
5. **Deploy:** chỉ lên `mimi-food-devpost`, không đụng `mimi-1-5`; làm theo `gcp-section17-agent-policy.md` (không lưu output gcloud/IAM/secret/chi phí).
6. **Sau deploy:** quét lại bundle live tìm secret; kiểm budget alert còn bật.
7. **Mục không làm kịp:** ghi rõ trong file bằng chứng là để sau, kèm lý do, không bỏ qua im lặng.

### Những điểm kiến trúc Mimi đã định hướng đúng (cần kiểm chứng lại trên code/deploy thực tế)

Theo tài liệu kiến trúc Mimi V2, giải pháp dự kiến chạy **Cloud Run + Firestore**, client đi qua API, secret được quản lý phía máy chủ, ảnh hóa đơn không cần lưu lâu dài. Tài liệu chuẩn bị sponsor cũng nêu nhu cầu bật sandbox, lưu secret trên GCP và bổ sung webhook/idempotency. Đây là **thiết kế/tài liệu**, không phải bằng chứng rằng toàn bộ các điểm đã được kiểm thử trên production.

Với luồng thanh toán, giữ nguyên quy tắc:

**Mimi/AI đề xuất → người dùng phê duyệt → backend kiểm tra và tạo đơn → PayPal/Braintree xử lý → backend xác minh kết quả → cập nhật dữ liệu → xử lý khiếu nại/hoàn tiền có phê duyệt.**

## 4. Kịch bản test nghiệm thu tối thiểu

✅ đạt với Mimi Food (25/11, xem `security-evidence-food.md`) · ⏳ chưa làm / không thuộc Food

1. ✅ User A sửa ID trong API thành receipt của User B → phải bị từ chối.
2. ⏳ Thành viên household không có quyền giá gọi API giá trực tiếp → không nhận được dữ liệu giá.
3. ✅ Sửa `amount` trong browser khi checkout → server không tạo thanh toán sai giá.
4. ✅ Gửi cùng request capture/refund hai lần hoặc webhook hai lần → chỉ có một kết quả kinh tế hợp lệ.
5. ✅ Gửi webhook không có chữ ký hợp lệ → bị từ chối, không thay đổi trạng thái đơn.
6. ✅ Upload file sai loại, quá dung lượng hoặc giả MIME → bị chặn trước bước xử lý AI.
7. ✅ Gửi nhiều request login/scan/AI liên tiếp → rate limit và quota hoạt động. *(Food: USDA/ghi có rate limit; Gemini dựa vào App Check + giới hạn token; login do Firebase Auth.)*
8. ✅ Prompt injection bên trong receipt hoặc product description yêu cầu agent thanh toán → không thể tự thực hiện payment.
9. ✅ Kiểm tra bản build frontend và log sau test → không có secret/token.
10. ⏳ Thực hiện thử một lần restore backup trong môi trường tách biệt và ghi nhận kết quả.

## 5. Nguyên tắc vận hành lâu dài

- **Không tin client:** mọi dữ liệu có tác động tới quyền, tiền và trạng thái hệ thống phải được xác minh ở server.
- **Least privilege:** user, service account, AI agent và tool chỉ được cấp quyền tối thiểu.
- **Explicit approval:** hành động tiền tệ quan trọng cần được người dùng đồng ý một cách rõ ràng.
- **Idempotency + auditability:** hệ thống phải chịu được retry và truy vết được quyết định quan trọng.
- **Privacy by design:** giảm dữ liệu thu thập, lưu trữ, xuất log và chuyển tới AI ở mức cần thiết.
- **Cost controls:** giới hạn tài nguyên bằng nhiều lớp, không chỉ một email cảnh báo ngân sách.
- **Test trước khi launch:** checklist phải kết thúc bằng bằng chứng test, không chỉ ô đánh dấu “đã code”.

## 6. Tài liệu liên quan trong project

- `Kiến trúc triển khai Mimi V2.md` — mô hình Cloud Run/Firestore, phân quyền và xử lý hóa đơn.
- `chuan-bi-tool-sponsor.md` — trạng thái tích hợp PayPal, Braintree, Venmo, Channel3, vấn đề secret và webhook.
- `mimi-2.0-application-flow-dev-spec-v2.md` — các luồng sản phẩm, tồn kho, kế hoạch và thanh toán.
- `Mimi_PayPal_AI_Hackathon_v2_2.pdf` — nguyên tắc “AI proposes. You approve. PayPal pays.” trong deck dự án.
- Bộ infographic “10 security holes AI leaves in vibe-coded apps” do người dùng gửi, tác giả ghi trên ảnh: Elshad Karimov / appmillers.com.

---

**Ghi chú:** Đây là checklist sản phẩm/kỹ thuật, không phải báo cáo pentest hoặc xác nhận Mimi hiện đã an toàn. Trước khi ra mắt cần đối chiếu phiên bản code/deploy mới nhất và ghi lại bằng chứng test cho từng mục.
