#!/usr/bin/env bash
# Set up and deploy Mimi for the first time from Cloud Shell (demo build).
# Safe to re-run: steps already done are skipped or updated.
#
#   bash deploy/cloudshell-setup.sh mimi-1-5
#
# Demo build: MIMI_ENV=dev (emails are only logged, not sent).
# App Check is enabled separately with deploy/appcheck.sh; re-running this script keeps the App Check state.
set -euo pipefail

PROJECT="${1:?Cách dùng: bash deploy/cloudshell-setup.sh <project-id>}"
REGION="asia-southeast1"
GEMINI_MODEL="${GEMINI_MODEL:-gemini-3.8-flash}" # the 2.5 line was shut down by Google on 20/10/2026
PAYPAL_MODE="${PAYPAL_MODE:-off}" # test build: PAYPAL_MODE=fake bash deploy/cloudshell-setup.sh mimi-1-5 (fake payments, no keys needed)
# PayPal Sandbox: PAYPAL_MODE=sandbox PAYPAL_CLIENT_ID=<Client ID> bash deploy/cloudshell-setup.sh mimi-1-5
# Secret stored beforehand in Secret Manager as paypal-client-secret (never in the repo):
#   gcloud secrets create paypal-client-secret --project mimi-1-5 --data-file=-
PAYPAL_CLIENT_ID="${PAYPAL_CLIENT_ID:-}"
# Braintree (the "Pay by card" button next to PayPal). Simulated: BRAINTREE_MODE=fake (no keys needed).
# Sandbox: BRAINTREE_MODE=sandbox BRAINTREE_PUBLIC_KEY=<Public Key>; Private Key stored beforehand:
#   gcloud secrets create braintree-private-key --project mimi-1-5 --data-file=-
BRAINTREE_MODE="${BRAINTREE_MODE:-off}"
BRAINTREE_PUBLIC_KEY="${BRAINTREE_PUBLIC_KEY:-}"
BRAINTREE_MERCHANT_ACCOUNT_ID="${BRAINTREE_MERCHANT_ACCOUNT_ID:-}" # empty: default account (must be USD)
# AG Studio (Spending analytics screen): 45-day trial key. If empty, Studio still runs with a watermark.
#   AG_STUDIO_LICENSE=<khóa> bash deploy/cloudshell-setup.sh mimi-1-5
AG_STUDIO_LICENSE="${AG_STUDIO_LICENSE:-}"
GEMINI_THINKING="${GEMINI_THINKING:-LOW}" # LOW: receipt reading tested OK. MINIMAL (tried 02/11) made the AI refuse every receipt, do not use
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

say() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }

gcloud config set project "$PROJECT" >/dev/null
SECRETS=()      # Secret Manager secret names that sa-api needs to read
SECRET_ENVS=()  # ENV=secret:latest attached to Cloud Run
need_secret() { # $1 secret name, $2 environment variable
  gcloud services enable secretmanager.googleapis.com --quiet
  gcloud secrets describe "$1" >/dev/null 2>&1 ||
    { echo "Secret $1 not found. Run: gcloud secrets create $1 --project $PROJECT --data-file=-"; exit 1; }
  SECRETS+=("$1")
  SECRET_ENVS+=("$2=$1:latest")
}
if [ "$PAYPAL_MODE" = sandbox ] || [ "$PAYPAL_MODE" = live ]; then
  [ -n "$PAYPAL_CLIENT_ID" ] || { echo "Missing PAYPAL_CLIENT_ID for PAYPAL_MODE=$PAYPAL_MODE"; exit 1; }
  need_secret paypal-client-secret PAYPAL_CLIENT_SECRET
fi
if [ "$BRAINTREE_MODE" = sandbox ] || [ "$BRAINTREE_MODE" = live ]; then
  [ -n "$BRAINTREE_PUBLIC_KEY" ] || { echo "Missing BRAINTREE_PUBLIC_KEY for BRAINTREE_MODE=$BRAINTREE_MODE"; exit 1; }
  need_secret braintree-private-key BRAINTREE_PRIVATE_KEY
fi
# Channel3 (US prices for household goods, medicine, baby items): enabled if secret channel3-api-key exists, otherwise skipped.
JOB_SECRET_FLAGS=()
if gcloud secrets describe channel3-api-key >/dev/null 2>&1; then
  need_secret channel3-api-key CHANNEL3_API_KEY
  JOB_SECRET_FLAGS=(--set-secrets "CHANNEL3_API_KEY=channel3-api-key:latest")
fi
# #BuildHybridAI: USDA FoodData Central (Scan Food). With secret usda-fdc-api-key, /nutrition is enabled; otherwise skipped.
if gcloud secrets describe usda-fdc-api-key >/dev/null 2>&1; then
  need_secret usda-fdc-api-key USDA_FDC_API_KEY
fi
SECRET_FLAGS=()
if [ ${#SECRET_ENVS[@]} -gt 0 ]; then
  SECRET_FLAGS=(--set-secrets "$(IFS=,; echo "${SECRET_ENVS[*]}")")
fi
NUM="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"

say "1/7 Service accounts and roles"
for sa in sa-api sa-jobs sa-scheduler; do
  gcloud iam service-accounts describe "$sa@$PROJECT.iam.gserviceaccount.com" >/dev/null 2>&1 ||
    gcloud iam service-accounts create "$sa" --display-name "Mimi $sa"
done
bind() { gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$1@$PROJECT.iam.gserviceaccount.com" --role "$2" --condition=None >/dev/null; }
for r in roles/datastore.user roles/aiplatform.user roles/firebaseauth.admin roles/serviceusage.serviceUsageConsumer; do bind sa-api "$r"; done
for r in roles/datastore.user roles/firebaseauth.viewer roles/serviceusage.serviceUsageConsumer roles/aiplatform.user; do bind sa-jobs "$r"; done # aiplatform: price-sync looks up prices with Gemini
bind sa-scheduler roles/run.invoker
if [ ${#JOB_SECRET_FLAGS[@]} -gt 0 ]; then # the price-sync job also reads the Channel3 key
  gcloud secrets add-iam-policy-binding channel3-api-key --member "serviceAccount:sa-jobs@$PROJECT.iam.gserviceaccount.com" \
    --role roles/secretmanager.secretAccessor --condition=None >/dev/null
fi
for sec in "${SECRETS[@]}"; do
  gcloud secrets add-iam-policy-binding "$sec" --member "serviceAccount:sa-api@$PROJECT.iam.gserviceaccount.com" \
    --role roles/secretmanager.secretAccessor --condition=None >/dev/null
done
# Source builds (Cloud Build) run as the default Compute service account.
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$NUM-compute@developer.gserviceaccount.com" \
  --role roles/run.builder --condition=None >/dev/null

say "2/7 Backend mimi-api to Cloud Run (build takes about 3 to 5 minutes)"
# Keep the current App Check on/off state (deploy/appcheck.sh) when redeploying.
APP_CHECK="$(gcloud run services describe mimi-api --region "$REGION" --format=json 2>/dev/null |
  python3 -c 'import json,sys
try: e=json.load(sys.stdin)["spec"]["template"]["spec"]["containers"][0].get("env",[])
except Exception: e=[]
print(next((x.get("value","") for x in e if x.get("name")=="APP_CHECK_REQUIRED"),"false"))' || echo false)"
ENV_VARS="GOOGLE_CLOUD_PROJECT=$PROJECT,MIMI_ENV=dev,APP_CHECK_REQUIRED=$APP_CHECK,GEMINI_MODEL=$GEMINI_MODEL,GEMINI_THINKING=$GEMINI_THINKING,GEMINI_LOCATION=global,PAYPAL_MODE=$PAYPAL_MODE"
[ -n "$PAYPAL_CLIENT_ID" ] && ENV_VARS="$ENV_VARS,PAYPAL_CLIENT_ID=$PAYPAL_CLIENT_ID"
ENV_VARS="$ENV_VARS,BRAINTREE_MODE=$BRAINTREE_MODE"
[ -n "$BRAINTREE_PUBLIC_KEY" ] && ENV_VARS="$ENV_VARS,BRAINTREE_PUBLIC_KEY=$BRAINTREE_PUBLIC_KEY"
[ -n "$BRAINTREE_MERCHANT_ACCOUNT_ID" ] && ENV_VARS="$ENV_VARS,BRAINTREE_MERCHANT_ACCOUNT_ID=$BRAINTREE_MERCHANT_ACCOUNT_ID"
gcloud run deploy mimi-api --source "$ROOT/backend" --region "$REGION" \
  --service-account "sa-api@$PROJECT.iam.gserviceaccount.com" \
  --set-env-vars "$ENV_VARS" "${SECRET_FLAGS[@]}" --args serve-api \
  --allow-unauthenticated --min-instances 0 --max-instances 3 --memory 512Mi --timeout 60 --quiet
IMAGE="$(gcloud run services describe mimi-api --region "$REGION" --format='value(spec.template.spec.containers[0].image)')"

say "3/7 Các job (cùng image)"
job() { # name, max duration (default 10m), extra flags
  local extra=("${@:3}")
  gcloud run jobs deploy "mimi-job-$1" --image "$IMAGE" --region "$REGION" "${extra[@]}" \
    --service-account "sa-jobs@$PROJECT.iam.gserviceaccount.com" \
    --set-env-vars "GOOGLE_CLOUD_PROJECT=$PROJECT,MIMI_ENV=dev,APP_CHECK_REQUIRED=false,GEMINI_MODEL=$GEMINI_MODEL,GEMINI_LOCATION=global" \
    --args "job,$1" --max-retries 1 --task-timeout "${2:-10m}" --quiet >/dev/null
  echo "  mimi-job-$1"
}
for j in fx-sync cleanup migrate seed-demo; do job "$j"; done
[ ${#JOB_SECRET_FLAGS[@]} -gt 0 ] && job c3-names 2h "${JOB_SECRET_FLAGS[@]}" # Channel3 name catalog (14/11), run manually
job price-sync 12h "${JOB_SECRET_FLAGS[@]}" # shared price table: look up every item that needs a price each night (no limit since 13/11)

say "4/7 Job schedules (Vietnam time)"
sched() { # job name, cron
  local uri="https://run.googleapis.com/v2/projects/$PROJECT/locations/$REGION/jobs/mimi-job-$1:run"
  local args=(--location "$REGION" --schedule "$2" --time-zone "Asia/Ho_Chi_Minh" --uri "$uri" --http-method POST
    --oauth-service-account-email "sa-scheduler@$PROJECT.iam.gserviceaccount.com")
  gcloud scheduler jobs describe "mimi-$1" --location "$REGION" >/dev/null 2>&1 &&
    gcloud scheduler jobs update http "mimi-$1" "${args[@]}" >/dev/null ||
    gcloud scheduler jobs create http "mimi-$1" "${args[@]}" >/dev/null
  echo "  mimi-$1: $2"
}
sched fx-sync "0 6 * * *"
sched cleanup "0 3 * * *"
sched price-sync "0 2 * * *"
echo "  first exchange-rate run"; gcloud run jobs execute mimi-job-fx-sync --region "$REGION" --wait --quiet >/dev/null || echo "  (could not fetch exchange rates yet; the schedule runs again at 6 AM tomorrow)"

say "5/7 Firebase web config for the frontend"
# Mimi AI (#BuildHybridAI): Firebase AI Logic calls Gemini for the Cloud part of Mimi Scan Food.
gcloud services enable firebasevertexai.googleapis.com generativelanguage.googleapis.com aiplatform.googleapis.com --quiet || \
  echo "  (could not enable the Firebase AI Logic APIs: open Firebase console → AI Logic → Get started)"
TOKEN="$(gcloud auth print-access-token)"
API="https://firebase.googleapis.com/v1beta1/projects/$PROJECT/webApps"
APP_ID="$(curl -fsS -H "Authorization: Bearer $TOKEN" "$API" | python3 -c 'import json,sys; a=json.load(sys.stdin).get("apps",[]); print(a[0]["appId"] if a else "")')"
[ -n "$APP_ID" ] || { echo "No web app in Firebase yet (Project settings → Your apps)"; exit 1; }
curl -fsS -H "Authorization: Bearer $TOKEN" "$API/$APP_ID/config" | python3 -c '
import json,sys
c=json.load(sys.stdin)
print("VITE_API_MODE=live")
print("VITE_FIREBASE_API_KEY="+c["apiKey"])
# Google redirect needs authDomain to match the app domain (web.app); otherwise the browser blocks cookies and returns a blank page.
print("VITE_FIREBASE_AUTH_DOMAIN="+c["projectId"]+".web.app")
print("VITE_FIREBASE_PROJECT_ID="+c["projectId"])
print("VITE_FIREBASE_APP_ID="+c["appId"])
print("VITE_USE_EMULATORS=false")' > "$ROOT/frontend/.env.production"
KEY="$(gcloud recaptcha keys list --filter="displayName=mimi-web" --format='value(name)' 2>/dev/null | head -1)"
[ -n "$KEY" ] && echo "VITE_RECAPTCHA_ENTERPRISE_KEY=${KEY##*/}" >> "$ROOT/frontend/.env.production"
# Gemini Cloud through Vertex AI (default, billed to Google Cloud billing/trial credit). AI_BACKEND=googleai switches back to the Gemini Developer API.
if [ "${AI_BACKEND:-vertex}" = vertex ]; then echo "VITE_AI_BACKEND=vertex" >> "$ROOT/frontend/.env.production"; fi
# Hybrid receipt scanning (Gemini Nano reads the photo on device): only enabled with RECEIPT_NANO=1, e.g. on mimi-food-devpost.
if [ "${RECEIPT_NANO:-0}" = 1 ]; then echo "VITE_RECEIPT_NANO=1" >> "$ROOT/frontend/.env.production"; fi
[ -n "$PAYPAL_CLIENT_ID" ] && echo "VITE_PAYPAL_CLIENT_ID=$PAYPAL_CLIENT_ID" >> "$ROOT/frontend/.env.production"
[ -n "$AG_STUDIO_LICENSE" ] && echo "VITE_AG_STUDIO_LICENSE=$AG_STUDIO_LICENSE" >> "$ROOT/frontend/.env.production"
echo "  wrote frontend/.env.production"

say "6/7 Build frontend"
(cd "$ROOT/frontend" && npm ci --no-audit --no-fund && npm run build)

say "7/7 Deploy Firestore rules, indexes and the frontend to Firebase"
command -v firebase >/dev/null || npm install -g firebase-tools
firebase projects:list >/dev/null 2>&1 || firebase login --no-localhost
(cd "$ROOT/backend" && firebase deploy --only firestore:rules,firestore:indexes --project "$PROJECT" --non-interactive)
(cd "$ROOT/frontend" && FIREBASE_HOSTING_UPLOAD_CONCURRENCY=5 firebase deploy --only hosting --project "$PROJECT" --non-interactive)

say "Done. Open the app: https://$PROJECT.web.app"
echo "Check the server: curl -s https://$PROJECT.web.app/api/ready"
echo "First time: add https://$PROJECT.web.app/__/auth/handler to the Web OAuth client's Authorized redirect URIs (APIs & Services → Credentials) so Google sign-in works."
