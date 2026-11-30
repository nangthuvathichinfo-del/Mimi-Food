# Mimi backend (Go)

One binary, three roles on Cloud Run: `serve-api`, `serve-worker`, `job <name>`.
Detailed design: `docs/backend-design.md`. API contract: `api/openapi.yaml`.

For #BuildHybridAI the backend adds the USDA FoodData Central proxy and nutrition calculator
(`internal/nutrition/`, `internal/httpapi/nutrition.go`) and validates receipt text read on the device
(`internal/receipt/text.go`, `POST /receipts/read-text`). Gemini Nano and the Gemini Cloud fallback are called from the
apps through Firebase AI Logic, not from this server.

## Getting started

```bash
make tidy          # downloads cloud.google.com/go/firestore, firebase.google.com/go/v4, google.golang.org/genai
make test-domain   # packages that only use the standard library, run even before tidy
make test          # everything
make emulators     # another terminal: Firestore + Auth emulators
make run-api
```

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `USDA_FDC_API_KEY` | | USDA FoodData Central key (from Secret Manager `usda-fdc-api-key`). Without it the `/nutrition/*` routes are off |
| `PROTECTED_UIDS` | | Comma-separated uids (for example the shared judge account) that `DELETE /me` refuses to delete |
| `PAYPAL_MODE` | `fake` | `sandbox`, `live`, `fake` (no PayPal calls, forbidden in prod) or `off` (disables /orders, /mandate) |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | | Required for `sandbox` and `live`. From developer.paypal.com, Apps & Credentials |
| `PAYPAL_VND_PER_USD` | `25000` | PayPal does not accept VND; orders are charged in USD at this rate (1000 to 1000000) |
| `GEMINI_LOCATION` | `global` | Vertex AI region for receipt reading and delivery photo checks |

Online order flow (pre-existing): `POST /orders/basket` → `POST /orders` (create PayPal order) → the user approves on
PayPal → `POST /orders/{id}/capture` (writes Spending, does not add inventory) → `/advance` (the sandbox store simulates
delivery) → `/delivery/read` + `/verify` (only confirmed quantities go to Confirmed Inventory) → `/refund` if missing.

## Deploy

```bash
docker build -t asia-southeast1-docker.pkg.dev/$PROJECT/mimi/backend:$SHA .
gcloud run deploy mimi-api --image ... --args serve-api --service-account sa-api@... \
  --region asia-southeast1 --no-traffic --tag canary
gcloud run deploy mimi-worker --image ... --args serve-worker --ingress internal --no-allow-unauthenticated
gcloud run jobs deploy mimi-job-digest --image ... --args job,digest
gcloud run jobs deploy mimi-job-fx-sync --image ... --args job,fx-sync
gcloud run jobs deploy mimi-job-cleanup --image ... --args job,cleanup
firebase deploy --only firestore:rules,firestore:indexes
```

(The scripts in `deploy/` do all of this from Cloud Shell.)

Jobs called by Cloud Scheduler:

| Job | Suggested schedule (Vietnam time) | What it does |
|---|---|---|
| `digest` | every 15 minutes | Sends the summary email at each person's chosen time |
| `fx-sync` | 06:00 daily | Fetches exchange rates from open.er-api.com into `fx_rates` (needs Internet access) |
| `cleanup` | 03:00 daily | Removes expired invite codes, deletes notifications older than 90 days |
| `migrate` | manually after a deploy with a data migration | See Data versions |

### Demo data (`seed-demo`)

Writes about 5 weeks of shopping history (7 receipts, counted back from today) into one account, through the real
receipt-saving path:

1. Open the app and sign in to the demo account once (so `users/{uid}` exists). Get the uid in Firebase console →
   Authentication.
2. Run the job with `DEMO_UID`:

```bash
gcloud run jobs execute mimi-job-seed-demo --region asia-southeast1 --update-env-vars DEMO_UID=<uid> --wait
```

Run it 1 to 2 days before a demo. Running it again on the same day does not write duplicates.

New revisions deploy with `--no-traffic --tag canary`, so nobody uses them yet. Test on the `canary` URL, then move traffic:

```bash
gcloud run services update-traffic mimi-api --region asia-southeast1 --to-tags canary=100
```

## Household notifications (`notify` queue)

Sending, updating or cancelling a plan, finishing or declining a purchase, moving unbought items to a new plan: each
writes an event to `users/{uid}/events/{id}` in the same transaction as the change, so nothing is lost. The app reads
them at `GET /notifications`. With a queue configured, the API also enqueues a task so `mimi-worker` sends the email
(task names come from the event, so enqueuing twice never sends two emails).

```bash
# Once per project
gcloud tasks queues create notify --location asia-southeast1 \
  --max-attempts 5 --min-backoff 30s --max-backoff 10m --max-doublings 4
# The API needs permission to create tasks and to act as the service account that calls the worker
gcloud projects add-iam-policy-binding $PROJECT --member serviceAccount:sa-api@$PROJECT.iam.gserviceaccount.com --role roles/cloudtasks.enqueuer
gcloud iam service-accounts add-iam-policy-binding sa-tasks@$PROJECT.iam.gserviceaccount.com \
  --member serviceAccount:sa-api@$PROJECT.iam.gserviceaccount.com --role roles/iam.serviceAccountUser
gcloud run services add-iam-policy-binding mimi-worker --region asia-southeast1 \
  --member serviceAccount:sa-tasks@$PROJECT.iam.gserviceaccount.com --role roles/run.invoker
```

`mimi-api` environment: `TASKS_QUEUE=projects/$PROJECT/locations/asia-southeast1/queues/notify`, `WORKER_URL` (the
mimi-worker URL), `TASKS_SA_EMAIL=sa-tasks@...`. Without `TASKS_QUEUE` notifications only appear in the app.
The worker returns 503 on temporary errors so the queue retries as configured, and 204 when sent or on permanent errors.
Real email needs an email provider.

## Rollback

A rollback only changes the running **code**. Firestore data stays as it is; users lose nothing.

**When:** right after a deploy where the app does not open, saving receipts fails, the 5xx rate clearly rises in Cloud
Monitoring, or data shows wrong. Roll back first, investigate later.

**Backend (Cloud Run keeps every old revision):**

```bash
# 1. List revisions; the one receiving traffic is on top
gcloud run revisions list --service mimi-api --region asia-southeast1 --limit 5

# 2. Send 100% of traffic to the previous revision (use the right name)
gcloud run services update-traffic mimi-api --region asia-southeast1 --to-revisions mimi-api-00042-abc=100

# 3. Same for the worker and jobs
gcloud run services update-traffic mimi-worker --region asia-southeast1 --to-revisions mimi-worker-00017-xyz=100
gcloud run jobs update mimi-job-digest --region asia-southeast1 --image <previous image>
```

**Frontend (Firebase Hosting keeps released versions):**

```bash
firebase hosting:rollback            # back to the previous release
# or: Firebase console → Hosting → Release history → pick a release → Rollback
```

Installed PWAs get the old version the next time the app opens (the service worker updates itself).

**Firestore rules and indexes:** redeploy from the old commit:

```bash
git checkout <old commit> -- backend/firestore.rules backend/firestore.indexes.json
firebase deploy --only firestore:rules,firestore:indexes
```

**Rules so a rollback never breaks data:**

1. Every data change must stay **readable by the old code**: only add new fields; never rename or delete old fields in
   the same deploy. A rename takes two deploys: first write both old and new fields, then (once a rollback is no longer
   needed) drop the old one.
2. Data migrations (`mimi job migrate`) run **after** the new code is stable, never together with the deploy.
3. After a rollback, record it in `CHANGELOG.md`: time, revision, reason.

### Data versions (`schema_version`)

Each `users/{uid}` has a `schema_version` field saying which version that person's data is at (currently 1). It is one
number per user, so data does not grow. Migration steps live in `internal/gcp/fsstore/migrate.go`.

- **When the storage format changes:** add a step with the next `Version`. The step must be safe to run many times.
- **When steps run:** when a user signs in with data at an older version. For users who have not signed in for a long
  time, run the job:

```bash
gcloud run jobs deploy mimi-job-migrate --image ... --args job,migrate   # once
gcloud run jobs execute mimi-job-migrate --region asia-southeast1
```

- **After rolling back:** old code that meets data with a newer version leaves it as is and never downgrades it.

**Rehearsal:** try it once on a dev project before a demo: deploy a new version, roll back to the old revision, check the
app still opens and the data is intact.
