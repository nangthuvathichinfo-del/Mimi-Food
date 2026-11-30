# Instructions for AI agents

- Working with Mimi's Google Cloud/Firebase: follow `docs/buildhybridai/gcp-section17-agent-policy.md`
  (Google Cloud SST Section 17). Summary: record decisions only, never store gcloud/IAM/secret/cost output;
  delete temporary Google Cloud technical information within 30 days; never use an Owner account.
- Do not touch project `mimi-1-5` (the running demo). Test deploys go to `mimi-food-devpost`.
- Never commit secrets (USDA key, google-services.json, service account keys).
