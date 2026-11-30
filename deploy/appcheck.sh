#!/usr/bin/env bash
# Enable App Check (reCAPTCHA Enterprise) for Mimi, in two steps so users are not locked out by mistake.
#
#   bash deploy/appcheck.sh mimi-1-5          # step 1: create the key, register App Check, rebuild the frontend
#   bash deploy/appcheck.sh mimi-1-5 on       # step 2: the server enforces App Check (once the app still works normally)
#   bash deploy/appcheck.sh mimi-1-5 off      # roll back: the server no longer enforces it
set -euo pipefail

PROJECT="${1:?Cách dùng: bash deploy/appcheck.sh <project-id> [on|off]}"
MODE="${2:-setup}"
REGION="asia-southeast1"
KEY_NAME="mimi-web"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
say() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
gcloud config set project "$PROJECT" >/dev/null

case "$MODE" in
  on|off)
    v=$([ "$MODE" = on ] && echo true || echo false)
    say "mimi-api: APP_CHECK_REQUIRED=$v"
    gcloud run services update mimi-api --region "$REGION" --update-env-vars "APP_CHECK_REQUIRED=$v" --quiet
    echo "Check: curl -s https://$PROJECT.web.app/api/ready"
    [ "$MODE" = on ] && echo "If the app shows errors when saving or reading data: bash deploy/appcheck.sh $PROJECT off"
    exit 0 ;;
  setup) ;;
  *) echo "Unknown '$MODE' (on | off, or empty)"; exit 1 ;;
esac

say "1/4 Enable the reCAPTCHA Enterprise and App Check APIs"
gcloud services enable recaptchaenterprise.googleapis.com firebaseappcheck.googleapis.com

say "2/4 reCAPTCHA key for the app domain"
KEY="$(gcloud recaptcha keys list --filter="displayName=$KEY_NAME" --format='value(name)' | head -1)"
KEY="${KEY##*/}"
if [ -z "$KEY" ]; then
  KEY="$(gcloud recaptcha keys create --display-name="$KEY_NAME" --web \
    --domains="$PROJECT.web.app,$PROJECT.firebaseapp.com" --integration-type=score --format='value(name)')"
  KEY="${KEY##*/}"
fi
echo "  khóa: $KEY"

say "3/4 Register the key with the web app's App Check"
TOKEN="$(gcloud auth print-access-token)"
APP_ID="$(curl -fsS -H "Authorization: Bearer $TOKEN" "https://firebase.googleapis.com/v1beta1/projects/$PROJECT/webApps" |
  python3 -c 'import json,sys; a=json.load(sys.stdin).get("apps",[]); print(a[0]["appId"] if a else "")')"
[ -n "$APP_ID" ] || { echo "No web app in Firebase yet"; exit 1; }
curl -fsS -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -H "X-Goog-User-Project: $PROJECT" \
  "https://firebaseappcheck.googleapis.com/v1/projects/$PROJECT/apps/$APP_ID/recaptchaEnterpriseConfig?updateMask=siteKey" \
  -d "{\"siteKey\":\"$KEY\"}" >/dev/null
echo "  registered for $APP_ID"

say "4/4 Rebuild the frontend with the key and deploy to Hosting"
ENVF="$ROOT/frontend/.env.production"
[ -f "$ENVF" ] || { echo "$ENVF not found, run deploy/cloudshell-setup.sh first"; exit 1; }
sed -i '/^VITE_RECAPTCHA_ENTERPRISE_KEY=/d' "$ENVF"
echo "VITE_RECAPTCHA_ENTERPRISE_KEY=$KEY" >> "$ENVF"
(cd "$ROOT/frontend" && npm run build)
(cd "$ROOT/frontend" && FIREBASE_HOSTING_UPLOAD_CONCURRENCY=5 firebase deploy --only hosting --project "$PROJECT" --non-interactive)

say "Step 1 done. The server does not enforce App Check yet."
echo "Open the app, sign in, try a few screens. If all is well, run: bash deploy/appcheck.sh $PROJECT on"
