# Security & Production Checklist for vibe coding — applied to Mimi

**Compiled:** 2026-11-23 · **Updated:** 2026-11-25 (Mimi Food status + process)
**Goal:** turn the infographic "10 security holes AI leaves in vibe-coded apps" into checks to pass before the app has
real users, plus additions for apps that use AI, personal data and payments, like Mimi.

> **Core principle:** AI can write code, but it does not decide the *trust boundary* for us. We must define who may do
> what, which data is trusted, where secrets live, when money may move, and how the system behaves when a request is
> forged or replayed.

## 1. The ten holes from the infographic — normalized

| # | Hole | Principle / control |
|---|---|---|
| 1 | API keys in the frontend | Never ship a **secret** to the client; keep it in the backend, a managed env or Secret Manager. Distinguish secrets from public client IDs that may be visible. |
| 2 | Tables open to everyone | **Deny by default.** Supabase needs RLS and per-operation policies; Firestore needs Security Rules or access only through an API that checks permissions. |
| 3 | Change an ID to see someone else's data | Prevent **IDOR/BOLA**: the backend authenticates the caller and checks permission for **each resource**, never trusting IDs from the URL/request. |
| 4 | `/admin` is reachable | Do not rely on hidden paths/buttons. Check roles and permissions for the action in the backend. |
| 5 | No login limits | Rate limiting, backoff, credential-stuffing protection; CAPTCHA or a challenge when something looks abnormal. |
| 6 | Password reset links never expire | Short-lived, single-use tokens, invalid after the reset; never stored in plaintext. |
| 7 | Any file type can be uploaded | Allowlist formats, limit size, check MIME and magic bytes, rename, prevent execution; review malicious-file handling where relevant. |
| 8 | Emails and tokens in logs | Redact tokens, cookies, Authorization headers, secrets and unnecessary personal data; check error reporting and traces too. |
| 9 | No backups | Automated backups with suitable retention/encryption/permissions, and **test restores** regularly. |
| 10 | No limit on AI API spend | Provider budget/quota where supported; plus per-user limits, rate limits, token/request caps, monitoring and alerts. A budget alert is not necessarily a hard spending cap. |

## 2. Ten more holes for AI + payment apps

| # | Risk | Control |
|---|---|---|
| 11 | Forged webhooks | Verify the webhook signature, event type, source and state; handle retries safely. |
| 12 | Trusting amounts from the frontend | The backend fetches the cart itself and computes/checks amount, currency, tax and discount before creating/capturing a payment. |
| 13 | Duplicate payments/refunds | Idempotency keys; stored transaction state; handle retries, timeouts and race conditions. |
| 14 | Broken authorization in the API | Check permissions on every endpoint, per user/household/resource/action; not only admin paths. |
| 15 | Prompt injection | Treat email, web pages, documents, receipts and tool output as untrusted data; that content must never grant itself permission to act. |
| 16 | AI tool permissions too broad | Least privilege for agents/tools; separate read and write; payments and refunds need user approval. |
| 17 | CORS too broad | Only valid origins; especially with credentials, and with the related cookie/CSRF settings. |
| 18 | XSS / HTML injection | Context-aware escaping/sanitizing; never render user or AI-generated content directly as trusted HTML. |
| 19 | Dependency / supply chain | Check package names, sources, versions, lockfiles and vulnerabilities; watch for fake packages suggested by AI. |
| 20 | No monitoring or audit trail | Monitor errors, payments, sensitive operations and agent actions; record who did what and when, without secrets. |

## 3. Priorities for Mimi

### P0 — Must pass before real users

> Status for **Mimi Food / Mimi AI** (project `mimi-food-devpost`), updated 2026-11-25 after PRs #5, #6 (merged) and #8.
> Detailed evidence: `security-evidence-food.md`.

- [x] **Secrets:** the frontend bundle, repository and logs contain no secret keys. The USDA key is in Secret Manager,
  called from the backend. The CI `secrets` job scans every PR. PayPal/Braintree are in fake mode. *(The Firebase web API
  key is public by design and protected by App Check.)*
- [x] **Authorization:** every route takes the identity from the token; data lives under `users/{uid}`. Tests
  `TestFoodDevicesScopedToCaller`, `TestCheckoutGuards`, `TestCan`.
- [x] **Data protection:** Firestore rules `allow read, write: if false`; clients only go through the API.
- [x] **Logs:** no tokens/Authorization headers logged; USDA errors do not reveal the URL; meal photos are not sent to
  the server. The Android log deletes itself after 30 days (PR #7).
- [x] **AI cost:** App Check enforced; `maxOutputTokens` 2048; images ≤ 1024 px; USDA 120 calls/min/user; writes 60/min/user;
  the Android AI bridge only answers Mimi pages (PR #6); budget alert 1,000,000 VND/month (50/90/100%). *The per-user
  Gemini quota cannot be adjusted on this project (Adjustable = No), so the layers above replace it. No spend cap before 1/12.*
- [x] **Payment integrity:** the server computes the amount, including old receipt prices it looks up itself (PR #6,
  `TestDemoShopBasket`); user approval is required; capture/refund are idempotent (`TestOnlineFlow`, `TestIdempotency`).
- [x] **Webhooks:** Braintree HMAC signatures, bad signatures rejected, late old messages ignored (`TestCardWebhook`,
  `TestParseWebhook`).

### P1 — Harden before scaling (after 1/12)

- [ ] Login/reset: Firebase Auth (Google sign-in, email link, judge email/password); no own brute-force checks yet.
- [x] Photo upload: MIME allowlist, ≤ 15 MB, magic-byte check, redrawn through a canvas to strip EXIF/GPS (e2e `food.spec.ts`).
- [ ] Firestore backup + restore test.
- [~] XSS/CORS/CSRF: no `dangerouslySetInnerHTML` for user/AI content; external links use `rel="noopener noreferrer"`;
  the backend does not enable broad CORS. No dedicated tests yet.
- [ ] Dependency vulnerability scanning (govulncheck, npm audit) in CI. Only secret scanning so far.
- [ ] Audit log for payments / permission changes / AI actions.
- [ ] Android release build: switch App Check debug to Play Integrity. (Gemini Developer API → Vertex like the web: done in PR #9.)

### Security process for every change (people and AI agents)

1. **Before coding:** identify which P0 items the change touches (secrets, permissions, data, logs, AI cost, money, webhooks).
2. **While coding:** never trust the client with permissions, prices or state; secrets only on the server/Secret
   Manager; AI output and external pages are untrusted data.
3. **Tests as evidence:** every P0 item touched needs an automated test proving it (for example IDOR, price tampering,
   forged webhook, replayed call).
4. **PR:** CI must be green (backend, emulator, frontend, secrets, apk). Record evidence in `security-evidence-food.md`
   in the same PR.
5. **Deploy:** only to `mimi-food-devpost`, never `mimi-1-5`; follow `gcp-section17-agent-policy.md` (do not store
   gcloud/IAM/secret/cost output).
6. **After deploy:** rescan the live bundle for secrets; check the budget alert is still on.
7. **Items not done in time:** record them in the evidence file as deferred, with the reason; never skip silently.

### Architecture choices Mimi already got right (to re-verify on the actual code/deploy)

The Mimi V2 architecture runs on **Cloud Run + Firestore**, clients go through the API, secrets are managed on the
server, and receipt photos are not stored long term. The sponsor preparation notes also call for sandbox mode, secrets
on GCP, and webhook/idempotency handling. These are **design documents**, not proof that every point has been tested in
production.

For payments the rule stays:

**Mimi/AI proposes → the user approves → the backend checks and creates the order → PayPal/Braintree processes it →
the backend verifies the result → data is updated → disputes/refunds are handled with approval.**

## 4. Minimum acceptance tests

✅ passed for Mimi Food (25/11, see `security-evidence-food.md`) · ⏳ not done / not part of Food

1. ✅ User A changes an API ID to User B's receipt → rejected.
2. ⏳ A household member without price permission calls the price API directly → gets no price data.
3. ✅ Change `amount` in the browser at checkout → the server does not create a payment with the wrong amount.
4. ✅ Send the same capture/refund request or webhook twice → only one valid economic result.
5. ✅ Send a webhook without a valid signature → rejected, order state unchanged.
6. ✅ Upload a wrong file type, oversized file or fake MIME → blocked before the AI step.
7. ✅ Send many login/scan/AI requests in a row → rate limits and quotas work. *(Food: USDA/writes are rate limited;
   Gemini relies on App Check + token limits; login is handled by Firebase Auth.)*
8. ✅ A prompt injection inside a receipt or product description asks the agent to pay → no payment can happen on its own.
9. ✅ Check the frontend build and logs after testing → no secrets/tokens.
10. ⏳ Run one backup restore in an isolated environment and record the result.

## 5. Long-term operating principles

- **Never trust the client:** anything affecting permissions, money or system state is verified on the server.
- **Least privilege:** users, service accounts, AI agents and tools get only the minimum permissions.
- **Explicit approval:** significant money actions need the user's clear consent.
- **Idempotency + auditability:** the system tolerates retries and important decisions are traceable.
- **Privacy by design:** collect, store, log and send to AI only the data that is needed.
- **Cost controls:** several layers of limits, not just a budget email.
- **Test before launch:** the checklist ends with test evidence, not just "coded" checkboxes.

## 6. Related documents (team project files, not in this repository)

- "Mimi V2 deployment architecture" — the Cloud Run/Firestore model, permissions and receipt processing.
- "Sponsor tool preparation" — status of PayPal, Braintree, Venmo, Channel3 integrations, secrets and webhooks.
- "Mimi 2.0 application flow dev spec v2" — product flows, inventory, plans and payments.
- "Mimi PayPal AI Hackathon v2.2" deck — the "AI proposes. You approve. PayPal pays." principle.
- The infographic "10 security holes AI leaves in vibe-coded apps" sent by the user; author on the image:
  Elshad Karimov / appmillers.com.

---

**Note:** this is a product/engineering checklist, not a penetration test report or a statement that Mimi is secure.
Before launch, compare against the latest code/deploy and record test evidence for each item.
