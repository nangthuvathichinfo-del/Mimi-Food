# Deploy bản demo Mimi Food lên `mimi-food-devpost`

Làm trong Google Cloud Shell (https://shell.cloud.google.com), đăng nhập đúng tài khoản Google sở hữu project.
Không bao giờ chạy với `mimi-1-5` (bản demo live).

## 1. Lấy code mới nhất

```bash
cd ~ && [ -d Mimi-Food ] || git clone https://github.com/nangthuvathichinfo-del/Mimi-Food.git
cd ~/Mimi-Food && git checkout main && git pull
```

## 2. Một lần: bật Firebase AI Logic

1. Mở https://console.firebase.google.com/project/mimi-food-devpost/ailogic
2. Bấm **Get started**, chọn **Gemini Developer API**, làm theo các bước (Firebase tự tạo khóa Gemini, không cần dán vào đâu).

Script deploy cũng tự bật hai API `firebasevertexai.googleapis.com` và `generativelanguage.googleapis.com`.

## 3. Một lần: khóa USDA

Làm theo [usda-setup.md](usda-setup.md) mục 2 (lưu vào Secret Manager tên `usda-fdc-api-key`).
Có secret này thì script deploy tự gắn vào `mimi-api`. Không dán khóa vào chat, GitHub hay `.env`.

## 4. Deploy

Project đã cài trước đây (thường dùng):

```bash
bash deploy/redeploy-code.sh mimi-food-devpost
```

Cài lần đầu (hoặc khi muốn đặt lại toàn bộ cấu hình):

```bash
PAYPAL_MODE=fake BRAINTREE_MODE=fake bash deploy/cloudshell-setup.sh mimi-food-devpost
```

## 5. Một lần: đăng nhập Google

1. Firebase console → Authentication → Sign-in method → **Add new provider** → **Google** → Enable → Save.
2. APIs & Services → Credentials → **Web client (auto created by Google Service)** → Authorized redirect URIs →
   thêm `https://mimi-food-devpost.web.app/__/auth/handler` → Save.

## 6. App Check cho web (nếu chưa có)

```bash
bash deploy/appcheck.sh mimi-food-devpost
```

Sau đó trong Firebase console → App Check → APIs → **Firebase AI Logic**: để "Unenforced" khi thử,
chỉ bấm "Enforce" khi app đã chạy ổn (Cloud scan vẫn thành công).

## 7. Kiểm tra trên Chrome PC

1. Mở https://mimi-food-devpost.web.app bằng **Google Chrome** (không dùng Chromium, Edge).
2. Đăng nhập, bấm nút scan → **Scan Your Meal**, chọn ảnh một món ăn.
3. Ở màn kết quả (S05), mục "How Mimi analyzed this meal" ghi từng lần gọi AI và chạy ở đâu (On-device hay Cloud).

### Muốn thử Gemini Nano trên máy

- Máy cần: card đồ hoạ trên 4 GB VRAM, hoặc 16 GB RAM và CPU từ 4 nhân; còn khoảng 22 GB ổ trống.
- Mở `chrome://on-device-internals` để xem Nano đã tải chưa.
- Nếu Nano chưa nhận ảnh: thử bật cờ multimodal của Prompt API trong `chrome://flags` (tìm "Prompt API"),
  khởi động lại Chrome. Điểm này cần kiểm tra trên máy thật.
- Máy không chạy được Nano thì ảnh tự đi Cloud, demo vẫn đủ luồng.

## Lỗi hay gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| S05 báo lỗi App Check | Chạy bước 6, hoặc tạm để Firebase AI Logic ở "Unenforced" |
| S05 báo lỗi model hoặc API chưa bật | Làm lại bước 2 |
| Không có số dinh dưỡng | Kiểm tra secret `usda-fdc-api-key`, chạy lại bước 4 |
| Đăng nhập Google quay về trang trắng hoặc báo lỗi | Làm lại bước 5 |
