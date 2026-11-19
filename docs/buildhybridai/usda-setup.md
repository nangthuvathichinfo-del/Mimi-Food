# Bật USDA FoodData Central cho Mimi (project thử `mimi-food-devpost`)

Khóa USDA chỉ nằm trong Secret Manager. Không dán khóa vào chat, tài liệu, GitHub, `.env` của frontend hay video.

## 1. Lấy khóa mới

Khóa cũ đã lộ trong ảnh chụp. Đăng ký khóa mới tại https://fdc.nal.usda.gov/api-key-signup
(dùng email của nhóm). Khóa gửi về email từ `noreply@api.data.gov`.

## 2. Lưu vào Secret Manager (Cloud Shell)

```bash
PROJECT=mimi-food-devpost
gcloud config set project $PROJECT
# Dán khóa khi lệnh chờ, rồi nhấn Enter và Ctrl+D (khóa không hiện trong lịch sử lệnh).
gcloud secrets create usda-fdc-api-key --replication-policy=automatic --data-file=-
gcloud secrets add-iam-policy-binding usda-fdc-api-key \
  --member "serviceAccount:sa-api@$PROJECT.iam.gserviceaccount.com" \
  --role roles/secretmanager.secretAccessor
```

## 3. Gắn vào mimi-api

- Lần cài đầu bằng `deploy/cloudshell-setup.sh`: script tự thấy secret và gắn `USDA_FDC_API_KEY`.
- Bản đã chạy: `gcloud run services update mimi-api --region asia-southeast1 --update-secrets USDA_FDC_API_KEY=usda-fdc-api-key:latest`

Không có secret thì các route `/api/nutrition/*` không bật, phần còn lại của Mimi chạy như cũ.

## 4. Kiểm tra (Gate 3)

Sau khi đăng nhập app, các route:

| Route | Ý nghĩa |
|---|---|
| `GET /api/nutrition/search?q=boiled egg&prep=cooked` | Ứng viên FDC đã xếp hạng, giá trị trên 100 g |
| `GET /api/nutrition/food/{fdcId}` | Chi tiết một bản ghi |
| `POST /api/nutrition/calculate` | `{"servings":1,"lines":[{"name":"egg","grams":100,"fdc_id":...}]}` |

Nghiệm thu: tìm "egg", "chicken breast", "avocado", "broccoli", "rice"; điền bảng fdcId, dataType,
raw/cooked, kcal/protein/carbs/fat trên 100 g vào `docs/buildhybridai/evidence/usda-5-nguyen-lieu.md`.

## Cách tính

- Mã chất: Energy kcal 1008 (không có thì Atwater 2047, rồi 2048; ghi rõ dùng mã nào), Protein 1003,
  Total lipid 1004, Carbohydrate by difference 1005. Sai đơn vị (kJ, mg) thì coi là thiếu, không quy đổi ngầm.
- Tổng = Σ gram/100 × giá trị trên 100 g. Nguyên liệu chưa ghép FDC hay thiếu chất thì tổng ghi "chưa đủ" (`incomplete`), không biến thành 0.
- Máy chủ tự đọc FDC theo `fdc_id`; app không gửi được số liệu dinh dưỡng của riêng mình.
- Chi tiết thực phẩm được cache 7 ngày theo fdcId trong bộ nhớ của instance; tìm kiếm luôn gọi USDA.
