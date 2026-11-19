# Nhật ký triển khai trên `mimi-food-devpost`

Project Google Cloud / Firebase dùng để chạy thử **Mimi 2.3**, rồi nâng dần lên **Mimi Food**
(bài dự thi #BuildHybridAI 2026, xem `docs/buildhybridai/`). Mới nhất ở trên.

| | |
|---|---|
| Project ID | `mimi-food-devpost` (tên hiển thị "Mimi-Food", số project 309343006984) |
| Web | https://mimi-food-devpost.web.app |
| Vùng | `asia-southeast1` (Cloud Run, Firestore, Scheduler) |
| Billing | Gói Blaze qua **Google Cloud Free Trial** (credit dùng thử ~7,67 triệu đ, hạn 15/01/2027). Không bấm "Upgrade"/"Activate full account": giữ chế độ dùng thử thì hết credit chỉ dừng dịch vụ, không trừ thẻ. |
| Code | Repo này (`nangthuvathichinfo-del/Mimi-Food`), deploy từ Cloud Shell |

Các bản đang chạy khác, **không đụng tới** khi làm ở đây:

| Bản | Project | Ghi chú |
|---|---|---|
| Mimi 2.2 (bản dự thi PayPal, demo chính) | `mimi-1-5` → https://mimi-1-5.web.app | `mimi-api` deploy lần cuối 14/11/2026 19:47 giờ VN |
| Bản cũ | `project-bbd57f55-4200-46-24666` | `mimi-api` cập nhật lần cuối 03/11/2026 |

## Đổi phiên bản

| Ngày | Bản | Commit trên `main` | Ai deploy | Cách deploy |
|---|---|---|---|---|
| 19/11/2026 | **Mimi 2.3** (lần đầu) | `1716911` (Mimi 0028) | chủ repo, từ Cloud Shell | `PAYPAL_MODE=fake BRAINTREE_MODE=fake bash deploy/cloudshell-setup.sh mimi-food-devpost` |

Khi deploy bản mới (Mimi Food), thêm một dòng ở trên cùng bảng này: ngày, tên bản, commit
(`git rev-parse --short HEAD`), lệnh đã chạy.

## 19/11/2026 · Dựng project và deploy Mimi 2.3 lần đầu

1. **Tạo project trên Firebase console**, tên "Mimi-Food". Tắt Gemini in Firebase và Google Analytics.
   Lưu ý: chip ID hiện lúc tạo (`mimi-food-8dc29`) **không phải** ID thật; ID thật là `mimi-food-devpost`
   (xem ở ⚙️ Settings → General → Project ID).
2. **Nâng lên Blaze**, chọn tài khoản billing "Mon compte de facturation" (tài khoản có credit dùng thử).
3. **Authentication**: bật Email/Password (kèm Email link) và Google. Ở Google: tên hiển thị "Mimi Food",
   chọn email hỗ trợ.
4. **Cloud Shell, bật dịch vụ và tạo database:**
   ```bash
   P=mimi-food-devpost
   gcloud config set project $P
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
     firestore.googleapis.com aiplatform.googleapis.com cloudscheduler.googleapis.com cloudtasks.googleapis.com \
     secretmanager.googleapis.com firebase.googleapis.com identitytoolkit.googleapis.com recaptchaenterprise.googleapis.com
   gcloud firestore databases create --location=asia-southeast1
   ```
5. **Lấy code.** Repo để Private, `gh` trong Cloud Shell phải đăng nhập bằng tài khoản có quyền đọc repo:
   ```bash
   gh auth login        # GitHub.com → Login with a web browser; đăng nhập tài khoản chủ repo
   gh repo clone nangthuvathichinfo-del/Mimi-Food ~/Mimi-Food
   cd ~/Mimi-Food
   ```
6. **Deploy** (thanh toán giả lập, chưa cần khóa PayPal/Braintree):
   ```bash
   PAYPAL_MODE=fake BRAINTREE_MODE=fake bash deploy/cloudshell-setup.sh mimi-food-devpost
   ```
   Lần đầu script dừng ở bước 5/7 vì chưa có app web: Firebase console → **Add app → Web** (`mimi-web`,
   không tick Firebase Hosting) → Register app, rồi chạy lại đúng lệnh trên (script chạy lại được, bước nào có rồi thì bỏ qua).
   Bước 7/7 hỏi đăng nhập Firebase (`firebase login --no-localhost`): mở link, đăng nhập, dán mã vào Cloud Shell.
7. **Sau deploy lần đầu** (script in ra ở cuối): thêm `https://mimi-food-devpost.web.app/__/auth/handler`
   vào *Authorized redirect URIs* của OAuth client Web (APIs & Services → Credentials) để đăng nhập Google chạy.

Kết quả: `mimi-api` và các job `mimi-job-{cleanup,fx-sync,migrate,price-sync,seed-demo}` trên Cloud Run;
lịch `mimi-fx-sync` 6:00, `mimi-cleanup` 3:00, `mimi-price-sync` 2:00 (giờ VN); job tỷ giá chạy lần đầu thành công.

### Vướng mắc gặp phải và cách gỡ

| Vướng mắc | Nguyên nhân | Cách gỡ |
|---|---|---|
| `does not have permission to access projects instance [mimi-food-8dc29]` | Dùng ID hiện lúc tạo, không phải ID thật | Trả lời `n`, lấy ID thật ở Settings → General |
| `gh repo clone`: *Could not resolve to a Repository* | Cloud Shell đăng nhập GitHub bằng tài khoản khác (không có quyền repo Private) | `gh auth login` thêm tài khoản chủ repo; `gh auth switch` để đổi qua lại |
| *Expired user code* trên github.com/login/device | Mã thiết bị chỉ sống ~15 phút | Ctrl+C, chạy lại `gh auth login`, nhập mã ngay |
| Lệnh dán chung bị nuốt khi đang chờ đăng nhập | Cloud Shell coi dòng dán là câu trả lời của lời nhắc | Dán từng lệnh một, chờ xong mới dán lệnh sau |
| Bước 5/7: *Chưa có app web trong Firebase* | Project mới chưa có Web app | Add app → Web, chạy lại script |

## Deploy lại sau khi có code mới

```bash
cd ~/Mimi-Food && git pull
PAYPAL_MODE=fake BRAINTREE_MODE=fake bash deploy/cloudshell-setup.sh mimi-food-devpost
```
Luôn ghi rõ project `mimi-food-devpost` ở cuối lệnh. Không chạy lệnh deploy với `mimi-1-5` khi đang thử.
Kiểm tra máy chủ: `curl -s https://mimi-food-devpost.web.app/api/ready`.
