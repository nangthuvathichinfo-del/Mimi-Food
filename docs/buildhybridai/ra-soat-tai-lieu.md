# Rà soát 2 tài liệu bàn giao so với bản đang làm (19/11/2026)

Tài liệu: (1) "Mimi Food – Liên bàn giao" v1.0 17/11 (định hướng, USDA, phụ lục API);
(2) bản thiết kế màn hình S01–S07, AC01–AC07.

## A. Hai tài liệu mâu thuẫn nhau, cần nhóm chốt

| # | Điểm | Tài liệu 1 | Tài liệu 2 | Đề xuất |
|---|---|---|---|---|
| 1 | What Should I Eat Today? | Thuộc MVP, 5 món chọn lọc | P2, giữ "Coming soon" | Làm bản gọn 5 món cố định (dữ liệu USDA thật, không cá nhân hóa theo kho) nếu kịp sau 24/11; nếu không giữ "Coming soon" |
| 2 | Bộ 5 món | Eggs on Toast, Chicken & Rice with Broccoli, Turkey Sandwich, Salmon with Potatoes, Oatmeal with Banana (cho S07) | American Breakfast, Grilled Chicken & Rice, Turkey Sandwich, Cheeseburger, Salmon & Roasted Vegetables (để test Scan) | Dùng bộ 2 để test Scan Food, bộ 1 cho S07 |
| 3 | Lưu Food History | "Tùy chọn, nếu hạ tầng dễ" | P1, lưu theo user trên Firestore | Đang lưu trên máy (IndexedDB, theo user, xóa được, đăng xuất là xóa). Đủ AC05; Firestore làm sau nếu cần |

## B. Tài liệu ghi khác với quyết định mới của nhóm

- Cả hai tài liệu yêu cầu **thu hồi key USDA cũ** (đã lộ trong ảnh chụp). Ngày 19/11 nhóm quyết định giữ key cho bản demo.
  Vẫn giữ đúng AC07: key chỉ ở Secret Manager; không có trong bundle, log, repo, video. Rủi ro: ai có ảnh cũ dùng được
  key, có thể làm hết hạn mức (1.000 lượt/giờ) đúng lúc giám khảo thử. Nên đổi key trước 26/11 (trước khi quay video và mở cho giám khảo).
- Tài liệu 1 đặt mốc GO/NO-GO Local AI **trước 18/11**: đã trễ. Gate 1 vẫn chờ chạy trên Chrome PC.
- Tài liệu 2 ghi PWA ở `mimi-1-5.web.app`: bản thi deploy lên `mimi-food-devpost`, không chạm `mimi-1-5`.
- Tài liệu 2 kiến trúc "USDA proxy = Firebase Functions": dùng backend Go `mimi-api` có sẵn (đúng ý "server phù hợp").
- Tài liệu 2 `FoodScanInput.imageStoragePath`: ảnh không tải lên Storage; xử lý trên máy hoặc gửi thẳng Gemini qua Firebase AI Logic,
  Food History chỉ lưu ảnh thu nhỏ trên máy. Ít dữ liệu cá nhân hơn, không cần rules Storage.

## C. Đối chiếu yêu cầu với phần đã làm

| Yêu cầu | Trạng thái |
|---|---|
| S01 nút "Scan" → chọn Receipt / Food; Scan Receipt giữ nguyên (AC01) | Xong, có test hồi quy |
| S02 ảnh 4:3, Take Photo / Gallery, lỗi file sai, quá lớn, đọc lỗi | Xong. "Permission denied" không xảy ra vì dùng bộ chọn ảnh của hệ thống |
| S03 tiến trình theo bước thật, Retry/Cancel; chỉ hiện On-device khi SDK báo | Xong |
| S04 sửa/thêm/xóa, gram, raw/cooked, độ tin cậy, USDA match, "Please confirm" cho dầu/sốt | Xong |
| S05 4 thẻ dinh dưỡng mỗi khẩu phần, FDC ID, disclaimer, thẻ "How Mimi analyzed" | Xong; thêm tiêu đề "Estimated Nutrition" hôm nay |
| Tính lại khi đổi gram hoặc số khẩu phần; thiếu dữ liệu không thành 0 (AC03, AC04) | Xong; test tự động cho đổi gram và chất thiếu |
| USDA qua backend, key header, ánh xạ theo mã chất, ưu tiên Foundation/SR, không lấy bừa kết quả đầu (đã xếp hạng) | Code xong, test bằng JSON mẫu; **chưa gọi USDA thật** |
| Lưu fdcId, dataType, ngày truy xuất, gram, đơn vị, chất thiếu, phiên bản phép tính | Xong |
| Log mỗi bước AI `{task, provider, model, execution, durationMs, status}` (AC06) | Xong; **chưa có bằng chứng local thật và cloud thật** |
| Không tạo transaction, không trừ kho (AC05) | Xong |
| Bảng 5 nguyên liệu kèm FDC ID; log lỗi không tìm thấy / thiếu chất / hết hạn mức / sai key | Chờ chạy trên bản deploy |
| 5 món test chạy thật trên Chrome | Chờ ảnh thật và Gate 1 |
| Repo công khai an toàn, license, README; video ≤3 phút | Việc 25–28/11 |

## D. Câu hỏi trong tài liệu còn mở

1. (TL1 mục 9, TL2 câu 1–3) Chrome nào chạy on-device, có nhận ảnh không: chờ JSON Gate 1 từ Chrome PC.
2. (TL1) Liên đã thử FDC ID / JSON nào? Tài liệu ghi chưa có số liệu; Claude sẽ tự tạo bảng 5 nguyên liệu khi chạy được USDA.
3. (TL1) Ảnh món ăn nào được phép công khai trong repo và video?
4. (TL1) Mã nguồn Mimi có công khai được không: cần quét secrets trước khi mở repo (việc ngày 25/11).
