# Mimi Food Android · việc bạn làm tay

Code app: [`android/`](../../android). App Android chạy chính Mimi web (S01–S06) và cắm AI native (Gemini Nano +
Cloud qua Firebase AI Logic) vào Scan Food. APK được GitHub Actions build (workflow **Android**: build Mimi web
bản dữ liệu mẫu rồi đóng gói vào APK), vì máy cloud của Claude không tải được Android SDK.

Chưa có máy test: xem giao diện bằng bản web dữ liệu mẫu (`npm run build:proto`), hoặc chạy APK trên máy ảo
Android Studio (Cloud chạy được, máy ảo không có Gemini Nano).

## 1. Thiết bị

Gemini Nano qua ML Kit Prompt API chỉ có trên máy trong danh sách
<https://developers.google.com/ml-kit/genai#prompt-device> (ví dụ Pixel 9/10, Galaxy S25/S26, Xiaomi 15,
OnePlus 13…). Máy ảo không có Nano. Máy không hỗ trợ vẫn chạy được app ở chế độ Cloud.

## 2. Firebase console (project `mimi-food-devpost`, không đụng `mimi-1-5`)

1. Project settings → **Add app → Android**, package name **`app.mimi.food`**, nickname "Mimi Food Android".
   SHA-1 (khóa ký debug cố định trong repo, `android/app/debug.keystore`, không phải bí mật):
   `47:8E:54:72:44:D8:01:5C:24:32:F0:41:BB:1C:14:EF:59:C0:ED:48`
2. Tải **google-services.json**.
3. GitHub repo → Settings → Secrets and variables → Actions → **New repository secret**:
   tên `GOOGLE_SERVICES_JSON`, giá trị = dán toàn bộ nội dung file. (Không commit file này.)
4. Firebase AI Logic: **Vertex AI Gemini API** (tên mới: Agent Platform Gemini API) đã bật cho web ngày 23/11.
   Từ bản 0.3, app Android cũng gọi Cloud qua Vertex AI (location `global`), tính vào Google Cloud billing nên
   trừ credit dùng thử, không còn lỗi 429 "prepayment credits are depleted" của Gemini Developer API.
   Quay lại Developer API: build với biến môi trường `MIMI_AI_BACKEND=googleai`. AI Diagnostics hiện dòng
   "Cloud backend" để biết APK đang dùng cái nào.
5. App Check → Apps → app Android → đăng ký provider **Play Integrity** với SHA-256
   `32:67:4A:2D:76:6E:EC:8C:50:88:1D:45:D2:5C:CB:88:5B:59:04:12:F6:13:E6:C5:8F:5F:EC:0E:55:59:EB:13`
   (bản thi dùng debug token, luật cuộc thi cho phép). Sau khi cài APK lần đầu: chạy 1 lần Scan Food ở chế độ Cloud → nhấn giữ biểu tượng app → AI Diagnostics → **Copy token**
   → App Check → app Android → ⋮ → **Manage debug tokens** → Add.

## 3. Lấy và cài APK

1. GitHub → tab **Actions** → workflow **Android** → run mới nhất (xanh) → mục **Artifacts** → `mimi-food-apk`.
2. Giải nén, chép `app-debug.apk` sang điện thoại (Drive, cáp, Zalo…), mở để cài (cho phép "cài ứng dụng không rõ nguồn").
3. Build sau cài đè lên bản trước (cùng khóa ký debug), giữ nguyên token App Check.

## 4. Chuẩn bị Gemini Nano trên máy

Nhấn giữ biểu tượng app → **AI Diagnostics** → **Check**. `DOWNLOADABLE` → bấm **Download Nano** (Wi-Fi, có thể mất vài phút; AICore quản lý).
`AVAILABLE` là sẵn sàng. `UNAVAILABLE` = máy không hỗ trợ.

## 5. Bài test Stage 5 (checkpoint quan trọng nhất)

AI Diagnostics → **Device only** → bật **Airplane mode** → mở Mimi → Scan → Scan Food → chụp món ăn.
Đạt khi thẻ "How Mimi analyzed this meal" ở S05 ghi bước Image analysis là **Local**.
Quay màn hình làm bằng chứng; AI Diagnostics → **Copy log** gửi Claude.

## 6. Phát hành APK cho giám khảo

Artifacts ở tab Actions cần đăng nhập GitHub và hết hạn sau 30 ngày, nên bản cho giám khảo phát hành ở trang
**Releases** (tải công khai):

1. Sau khi PR đã merge vào `main`: GitHub → **Releases** → **Draft a new release** → ô *Choose a tag* gõ
   `android-v0.3` → **Create new tag on publish**, target `main` → **Publish release**.
   (Hoặc từ máy có git: `git tag android-v0.3 && git push origin android-v0.3`.)
2. Workflow **Android** tự build và gắn `mimi-food-android-v0.3.apk` + file `.sha256` vào release đó (khoảng 3 phút).
   Nếu bạn đã tạo release bằng tay ở bước 1 thì workflow báo lỗi "already exists": khi đó tạo tag bằng git, hoặc
   tải APK ở Actions rồi kéo thả vào release.
3. Link cho bài nộp devpost: `https://github.com/nangthuvathichinfo-del/Mimi-Food/releases/latest`.

Lưu ý: cách giám khảo qua được App Check (để Cloud chạy trên máy của họ) xem mục "App Check cho giám khảo"
trong `security-evidence-food.md`.

## 7. APK dùng dữ liệu thật (từ bản 0.3)

APK mở bản web live `https://mimi-food-devpost.web.app` (đổi bằng biến repo `MIMI_WEB_URL`; giá trị `bundled` =
bản dữ liệu mẫu cũ). Google chặn đăng nhập OAuth trong WebView, nên nút "Đăng nhập bằng Google" trong app gọi
Credential Manager của Android (hộp chọn tài khoản), lấy Google ID token rồi web đăng nhập Firebase bằng
`signInWithCredential`. Đăng nhập bằng link email không dùng được trong app (link mở ở trình duyệt).

Việc làm tay một lần:
1. Firebase console → Project settings → Your apps → app Android `app.mimi.food` → **Add fingerprint** → dán SHA-1
   `47:8E:54:72:44:D8:01:5C:24:32:F0:41:BB:1C:14:EF:59:C0:ED:48` → Save. Thiếu bước này hộp chọn tài khoản báo lỗi.
2. Tải lại google-services.json sau khi thêm SHA-1 và cập nhật secret `GOOGLE_SERVICES_JSON` (file mới có OAuth
   client Android).
3. Deploy lại web (Cloud Shell): `cd ~/Mimi-Food && git checkout main && git pull && bash deploy/redeploy-code.sh mimi-food-devpost`
   để web biết dùng đăng nhập native khi chạy trong app.

