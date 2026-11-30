#!/usr/bin/env bash
# Redeploy Mimi's CODE to a running project, keeping every existing cloud setting.
#
#   bash deploy/redeploy-code.sh mimi-1-5
#   AG_STUDIO_LICENSE=<khóa> bash deploy/redeploy-code.sh mimi-1-5   # with an AG Studio key, no watermark
#
# Unlike cloudshell-setup.sh: that script resets environment variables (PAYPAL_MODE, BRAINTREE_MODE... default off)
# so it is not for redeploys. This script only replaces code:
#   - mimi-api: the new revision keeps env, secrets (PayPal, Braintree, Channel3), service account, App Check.
#   - mimi-job-* jobs: only the image changes; env and secrets are kept.
#   - step 0 prints the running revision (for rollback) and the Cloud Build triggers.
#   - frontend: reads the Firebase config, reCAPTCHA key and PayPal Client ID in use on the cloud, builds, then
#     deploys to the Firebase Hosting live channel (same link https://<project>.web.app, no preview link).
set -euo pipefail

PROJECT="${1:?Cách dùng: bash deploy/redeploy-code.sh <project-id>}"
REGION="asia-southeast1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
say() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
gcloud config set project "$PROJECT" >/dev/null

say "0/4 Pre-deploy checks"
echo "  Running mimi-api revision (for rollback if needed):"
gcloud run services describe mimi-api --region "$REGION" --format='value(status.latestReadyRevisionName)' | sed 's/^/    /'
echo "  Cloud Build triggers (if a trigger is linked to GitHub, a push to GitHub may overwrite this deploy):"
gcloud builds triggers list --region "$REGION" --format='value(name,github.owner,github.name)' 2>/dev/null | sed 's/^/    /' || true
gcloud builds triggers list --format='value(name,github.owner,github.name)' 2>/dev/null | sed 's/^/    /' || true

say "1/4 Backend mimi-api (build about 3 to 5 minutes, env and secrets kept)"
gcloud run deploy mimi-api --source "$ROOT/backend" --region "$REGION" --quiet
# Mimi AI (USDA): if secret usda-fdc-api-key exists but is not attached to mimi-api, attach it once.
if gcloud secrets describe usda-fdc-api-key >/dev/null 2>&1 &&
   ! gcloud run services describe mimi-api --region "$REGION" --format=json | grep -q '"USDA_FDC_API_KEY"'; then
  SA="$(gcloud run services describe mimi-api --region "$REGION" --format='value(spec.template.spec.serviceAccountName)')"
  gcloud secrets add-iam-policy-binding usda-fdc-api-key --member "serviceAccount:$SA" \
    --role roles/secretmanager.secretAccessor >/dev/null
  gcloud run services update mimi-api --region "$REGION" --update-secrets USDA_FDC_API_KEY=usda-fdc-api-key:latest --quiet
  echo "  attached USDA_FDC_API_KEY"
fi
IMAGE="$(gcloud run services describe mimi-api --region "$REGION" --format='value(spec.template.spec.containers[0].image)')"
echo "  image: $IMAGE"

say "2/4 Jobs use the new image (env and secrets kept)"
for j in $(gcloud run jobs list --region "$REGION" --format='value(metadata.name)' | grep '^mimi-job-' || true); do
  extra=()
  # The nightly price job no longer limits the number of items (13/11): allow up to 12 hours instead of 60 minutes.
  [ "$j" = "mimi-job-price-sync" ] && extra=(--task-timeout 12h)
  gcloud run jobs update "$j" --image "$IMAGE" --region "$REGION" "${extra[@]}" --quiet >/dev/null
  echo "  $j"
done

# Normalized name catalog job from Channel3 (14/11): created once if missing, no schedule (run manually).
if ! gcloud run jobs describe mimi-job-c3-names --region "$REGION" >/dev/null 2>&1 && gcloud secrets describe channel3-api-key >/dev/null 2>&1; then
  gcloud run jobs deploy mimi-job-c3-names --image "$IMAGE" --region "$REGION" \
    --service-account "sa-jobs@$PROJECT.iam.gserviceaccount.com" \
    --set-env-vars "GOOGLE_CLOUD_PROJECT=$PROJECT,MIMI_ENV=dev,APP_CHECK_REQUIRED=false" \
    --set-secrets "CHANNEL3_API_KEY=channel3-api-key:latest" \
    --args "job,c3-names" --max-retries 0 --task-timeout 2h --quiet >/dev/null
  echo "  mimi-job-c3-names (new, run manually)"
fi

# Export job for Mimi's self-added categories (patch 0027): created once if missing, run manually when needed.
if ! gcloud run jobs describe mimi-job-groups-export --region "$REGION" >/dev/null 2>&1; then
  gcloud run jobs deploy mimi-job-groups-export --image "$IMAGE" --region "$REGION" \
    --service-account "sa-jobs@$PROJECT.iam.gserviceaccount.com" \
    --set-env-vars "GOOGLE_CLOUD_PROJECT=$PROJECT,MIMI_ENV=dev,APP_CHECK_REQUIRED=false" \
    --args "job,groups-export" --max-retries 0 --task-timeout 10m --quiet >/dev/null
  echo "  mimi-job-groups-export (new, run manually)"
fi

say "3/4 Frontend config from the cloud"
# Mimi AI (#BuildHybridAI): Firebase AI Logic calls Gemini for the Cloud part of Mimi Scan Food.
gcloud services enable firebasevertexai.googleapis.com generativelanguage.googleapis.com aiplatform.googleapis.com --quiet || \
  echo "  (could not enable the Firebase AI Logic APIs: open Firebase console → AI Logic → Get started)"
TOKEN="$(gcloud auth print-access-token)"
API="https://firebase.googleapis.com/v1beta1/projects/$PROJECT/webApps"
APP_ID="$(curl -fsS -H "Authorization: Bearer $TOKEN" "$API" | python3 -c 'import json,sys; a=json.load(sys.stdin).get("apps",[]); print(a[0]["appId"] if a else "")')"
[ -n "$APP_ID" ] || { echo "No web app found in Firebase"; exit 1; }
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
# Gemini Cloud through Vertex AI (default, billed to Google Cloud billing/trial credit). AI_BACKEND=googleai switches back to the Gemini Developer API.
if [ "${AI_BACKEND:-vertex}" = vertex ]; then echo "VITE_AI_BACKEND=vertex" >> "$ROOT/frontend/.env.production"; fi
# Hybrid receipt scanning (Gemini Nano reads the photo on device): only enabled with RECEIPT_NANO=1, e.g. on mimi-food-devpost.
if [ "${RECEIPT_NANO:-0}" = 1 ]; then echo "VITE_RECEIPT_NANO=1" >> "$ROOT/frontend/.env.production"; fi
# PayPal Client ID (not a secret) taken from what mimi-api uses, so the PayPal button matches the server.
PAYPAL_CLIENT_ID="$(gcloud run services describe mimi-api --region "$REGION" --format=json | python3 -c '
import json,sys
e=json.load(sys.stdin)["spec"]["template"]["spec"]["containers"][0].get("env",[])
print(next((x.get("value","") for x in e if x.get("name")=="PAYPAL_CLIENT_ID"),""))')"
[ -n "$PAYPAL_CLIENT_ID" ] && echo "VITE_PAYPAL_CLIENT_ID=$PAYPAL_CLIENT_ID" >> "$ROOT/frontend/.env.production"
[ -n "${AG_STUDIO_LICENSE:-}" ] && echo "VITE_AG_STUDIO_LICENSE=$AG_STUDIO_LICENSE" >> "$ROOT/frontend/.env.production"
yn() { [ -n "$1" ] && echo "yes" || echo "no"; }
echo "  reCAPTCHA: $(yn "$KEY")  PayPal Client ID: $(yn "$PAYPAL_CLIENT_ID")  AG Studio: $(yn "${AG_STUDIO_LICENSE:-}")"

say "4/4 Build the frontend and deploy to the Firebase Hosting live channel"
(cd "$ROOT/frontend" && npm ci --no-audit --no-fund && npm run build)
command -v firebase >/dev/null || npm install -g firebase-tools
firebase projects:list >/dev/null 2>&1 || firebase login --no-localhost
(cd "$ROOT/frontend" && FIREBASE_HOSTING_UPLOAD_CONCURRENCY=5 firebase deploy --only hosting --project "$PROJECT" --non-interactive)
echo "Xong: https://$PROJECT.web.app"
