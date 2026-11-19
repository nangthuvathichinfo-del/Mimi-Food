# Tóm tắt tài liệu bàn giao (17/11/2026)

Nguồn: "Mimi Food – Liên bàn giao" và bản thiết kế màn hình Food Scan (S01–S07). Bản gốc không đưa vào
repo vì có thông tin đăng ký API.

- Thông điệp: **Mimi — One Scan. Smarter Living.** Demo: **One Scan. Know Your Food.**
- Nền tảng: Mimi PWA hiện tại, thử Local AI trước trên Chrome Windows. Không làm app native, không làm lại app.
- Thị trường: món ăn phổ biến ở Mỹ, giao diện `en-US`.
- MVP: chọn loại scan; chụp/tải ảnh món; AI gợi ý món + nguyên liệu; sửa gram; ghép USDA; kcal, protein,
  carbs, fat; lưu Food History; minh bạch Local/Cloud. Không tự trừ kho khi Scan Food.
- Ngoài phạm vi: thực đơn tuần, giảm cân, wearable, trừ kho tự động, kho công thức lớn, chẩn đoán,
  khẳng định khối lượng chính xác từ ảnh, quét mã vạch.
- Kiến trúc: PWA → Firebase AI Logic (local/cloud) → USDA proxy backend → bộ tính → Food History.
  Phương án A: ảnh local nếu kiểm chứng được. Phương án B: ảnh cloud, chuẩn hóa nguyên liệu local.
  Không gọi cloud là local; local không chạy thì không ghi nhãn Hybrid.
- USDA là cơ sở dữ liệu, không phải AI. Key chỉ ở server. Nhóm quyết định (19/11) giữ key hiện tại cho bản
  demo; key chỉ lưu trong Secret Manager, không đưa vào git.
- 5 món test (khẩu phần giả định): American Breakfast; Grilled Chicken & Rice; Turkey Sandwich;
  Cheeseburger; Salmon & Roasted Vegetables. Bản bàn giao gợi ý cho "What Should I Eat Today?":
  Eggs on Toast, Chicken & Rice with Broccoli, Turkey Sandwich, Salmon with Potatoes, Oatmeal with Banana.
- Nghiệm thu AC01–AC07: xem [gates.md](gates.md).
- Mốc: 18–19/11 kiểm chứng local; 20–25/11 build; 26–27/11 test + quay; 28–29/11 nộp.
  Kiểm lại hạn chính thức: https://firebasehybridaihackathon.devpost.com/rules
