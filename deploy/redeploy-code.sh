#!/usr/bin/env bash
# Deploy lại CODE của Mimi lên dự án đang chạy, giữ nguyên mọi cấu hình đã có trên cloud.
#
#   bash deploy/redeploy-code.sh mimi-1-5
#   AG_STUDIO_LICENSE=<khóa> bash deploy/redeploy-code.sh mimi-1-5   # có khóa AG Studio thì không hiện watermark
#
# Khác cloudshell-setup.sh: script đó đặt lại biến môi trường (PAYPAL_MODE, BRAINTREE_MODE... mặc định off)
# nên không dùng để deploy lại. Script này chỉ thay code:
#   - mimi-api: bản chạy mới giữ nguyên env, secret (PayPal, Braintree, Channel3), service account, App Check.
#   - các job mimi-job-*: chỉ đổi image, giữ env và secret.
#   - bước 0 in bản đang chạy (để quay lại) và các trigger Cloud Build.
#   - frontend: lấy cấu hình Firebase, khóa reCAPTCHA và PayPal Client ID đang dùng trên cloud, build rồi
#     đưa lên kênh live của Firebase Hosting (cùng link https://<project>.web.app, không tạo link xem thử).
set -euo pipefail

PROJECT="${1:?Cách dùng: bash deploy/redeploy-code.sh <project-id>}"
REGION="asia-southeast1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
say() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
gcloud config set project "$PROJECT" >/dev/null

say "0/4 Kiểm tra trước khi deploy"
echo "  Bản mimi-api đang chạy (dùng để quay lại nếu cần):"
gcloud run services describe mimi-api --region "$REGION" --format='value(status.latestReadyRevisionName)' | sed 's/^/    /'
echo "  Trigger Cloud Build (nếu có trigger nối GitHub, push lên GitHub có thể ghi đè bản này):"
gcloud builds triggers list --region "$REGION" --format='value(name,github.owner,github.name)' 2>/dev/null | sed 's/^/    /' || true
gcloud builds triggers list --format='value(name,github.owner,github.name)' 2>/dev/null | sed 's/^/    /' || true

say "1/4 Backend mimi-api (build khoảng 3 đến 5 phút, giữ nguyên env và secret)"
gcloud run deploy mimi-api --source "$ROOT/backend" --region "$REGION" --quiet
# Mimi Food (USDA): có secret usda-fdc-api-key mà mimi-api chưa gắn thì gắn một lần.
if gcloud secrets describe usda-fdc-api-key >/dev/null 2>&1 &&
   ! gcloud run services describe mimi-api --region "$REGION" --format=json | grep -q '"USDA_FDC_API_KEY"'; then
  SA="$(gcloud run services describe mimi-api --region "$REGION" --format='value(spec.template.spec.serviceAccountName)')"
  gcloud secrets add-iam-policy-binding usda-fdc-api-key --member "serviceAccount:$SA" \
    --role roles/secretmanager.secretAccessor >/dev/null
  gcloud run services update mimi-api --region "$REGION" --update-secrets USDA_FDC_API_KEY=usda-fdc-api-key:latest --quiet
  echo "  đã gắn USDA_FDC_API_KEY"
fi
IMAGE="$(gcloud run services describe mimi-api --region "$REGION" --format='value(spec.template.spec.containers[0].image)')"
echo "  image: $IMAGE"

say "2/4 Các job dùng image mới (giữ env và secret)"
for j in $(gcloud run jobs list --region "$REGION" --format='value(metadata.name)' | grep '^mimi-job-' || true); do
  extra=()
  # Job tra giá đêm không còn giới hạn số món (13/11): cho chạy tối đa 12 giờ thay vì 60 phút.
  [ "$j" = "mimi-job-price-sync" ] && extra=(--task-timeout 12h)
  gcloud run jobs update "$j" --image "$IMAGE" --region "$REGION" "${extra[@]}" --quiet >/dev/null
  echo "  $j"
done

# Job danh mục tên chuẩn hóa từ Channel3 (14/11): tạo một lần nếu chưa có, không đặt lịch (chạy tay).
if ! gcloud run jobs describe mimi-job-c3-names --region "$REGION" >/dev/null 2>&1 && gcloud secrets describe channel3-api-key >/dev/null 2>&1; then
  gcloud run jobs deploy mimi-job-c3-names --image "$IMAGE" --region "$REGION" \
    --service-account "sa-jobs@$PROJECT.iam.gserviceaccount.com" \
    --set-env-vars "GOOGLE_CLOUD_PROJECT=$PROJECT,MIMI_ENV=dev,APP_CHECK_REQUIRED=false" \
    --set-secrets "CHANNEL3_API_KEY=channel3-api-key:latest" \
    --args "job,c3-names" --max-retries 0 --task-timeout 2h --quiet >/dev/null
  echo "  mimi-job-c3-names (mới, chạy tay)"
fi

# Job xuất nhóm Mimi tự thêm (patch 0027): tạo một lần nếu chưa có, chạy tay khi cần xem lại.
if ! gcloud run jobs describe mimi-job-groups-export --region "$REGION" >/dev/null 2>&1; then
  gcloud run jobs deploy mimi-job-groups-export --image "$IMAGE" --region "$REGION" \
    --service-account "sa-jobs@$PROJECT.iam.gserviceaccount.com" \
    --set-env-vars "GOOGLE_CLOUD_PROJECT=$PROJECT,MIMI_ENV=dev,APP_CHECK_REQUIRED=false" \
    --args "job,groups-export" --max-retries 0 --task-timeout 10m --quiet >/dev/null
  echo "  mimi-job-groups-export (mới, chạy tay)"
fi

say "3/4 Cấu hình frontend lấy từ cloud"
# Mimi Food (#BuildHybridAI): Firebase AI Logic gọi Gemini Developer API cho phần Cloud của Scan Your Meal.
gcloud services enable firebasevertexai.googleapis.com generativelanguage.googleapis.com aiplatform.googleapis.com --quiet || \
  echo "  (chưa bật được API Firebase AI Logic: mở Firebase console → AI Logic → Get started)"
TOKEN="$(gcloud auth print-access-token)"
API="https://firebase.googleapis.com/v1beta1/projects/$PROJECT/webApps"
APP_ID="$(curl -fsS -H "Authorization: Bearer $TOKEN" "$API" | python3 -c 'import json,sys; a=json.load(sys.stdin).get("apps",[]); print(a[0]["appId"] if a else "")')"
[ -n "$APP_ID" ] || { echo "Không thấy app web trong Firebase"; exit 1; }
curl -fsS -H "Authorization: Bearer $TOKEN" "$API/$APP_ID/config" | python3 -c '
import json,sys
c=json.load(sys.stdin)
print("VITE_API_MODE=live")
print("VITE_FIREBASE_API_KEY="+c["apiKey"])
print("VITE_FIREBASE_AUTH_DOMAIN="+c["projectId"]+".web.app")
print("VITE_FIREBASE_PROJECT_ID="+c["projectId"])
print("VITE_FIREBASE_APP_ID="+c["appId"])
print("VITE_USE_EMULATORS=false")' > "$ROOT/frontend/.env.production"
KEY="$(gcloud recaptcha keys list --filter="displayName=mimi-web" --format='value(name)' 2>/dev/null | head -1 || true)"
[ -n "$KEY" ] && echo "VITE_RECAPTCHA_ENTERPRISE_KEY=${KEY##*/}" >> "$ROOT/frontend/.env.production"
# Gemini Cloud qua Vertex AI (mặc định, tính vào Google Cloud billing/credit dùng thử). AI_BACKEND=googleai để quay lại Gemini Developer API.
if [ "${AI_BACKEND:-vertex}" = vertex ]; then echo "VITE_AI_BACKEND=vertex" >> "$ROOT/frontend/.env.production"; fi
# Quét bill hybrid (Gemini Nano đọc ảnh trên máy): chỉ bật khi RECEIPT_NANO=1, ví dụ trên mimi-food-devpost.
if [ "${RECEIPT_NANO:-0}" = 1 ]; then echo "VITE_RECEIPT_NANO=1" >> "$ROOT/frontend/.env.production"; fi
# PayPal Client ID (không phải bí mật) lấy đúng giá trị mimi-api đang dùng, để nút PayPal khớp máy chủ.
PAYPAL_CLIENT_ID="$(gcloud run services describe mimi-api --region "$REGION" --format=json | python3 -c '
import json,sys
e=json.load(sys.stdin)["spec"]["template"]["spec"]["containers"][0].get("env",[])
print(next((x.get("value","") for x in e if x.get("name")=="PAYPAL_CLIENT_ID"),""))')"
[ -n "$PAYPAL_CLIENT_ID" ] && echo "VITE_PAYPAL_CLIENT_ID=$PAYPAL_CLIENT_ID" >> "$ROOT/frontend/.env.production"
[ -n "${AG_STUDIO_LICENSE:-}" ] && echo "VITE_AG_STUDIO_LICENSE=$AG_STUDIO_LICENSE" >> "$ROOT/frontend/.env.production"
yn() { [ -n "$1" ] && echo "có" || echo "không"; }
echo "  reCAPTCHA: $(yn "$KEY")  PayPal Client ID: $(yn "$PAYPAL_CLIENT_ID")  AG Studio: $(yn "${AG_STUDIO_LICENSE:-}")"

say "4/4 Build frontend và đưa lên kênh live của Firebase Hosting"
(cd "$ROOT/frontend" && npm ci --no-audit --no-fund && npm run build)
command -v firebase >/dev/null || npm install -g firebase-tools
firebase projects:list >/dev/null 2>&1 || firebase login --no-localhost
(cd "$ROOT/frontend" && FIREBASE_HOSTING_UPLOAD_CONCURRENCY=5 firebase deploy --only hosting --project "$PROJECT" --non-interactive)
echo "Xong: https://$PROJECT.web.app"
