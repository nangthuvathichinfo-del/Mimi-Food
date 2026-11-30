# Rules for AI agents working with Google Cloud (Section 17)

Applies to every AI agent (Claude Code, Gemini CLI, MCP, automated scripts...) that works with Mimi's Google
Cloud/Firebase projects (`mimi-food-devpost`, `mimi-1-5`).

Basis: [Google Cloud Service Specific Terms](https://cloud.google.com/terms/service-terms), Section 17
"Google Cloud Platform Access Tools", effective 2027-01-01. Reviewed on 2026-11-25.

## Restricted information

"Google Technical Information" is information **about Google Cloud services** obtained through APIs, CLIs, MCP or the
console: IAM, architecture/topology, costs and billing, tool schemas, service configuration, summaries or conclusions
drawn from them, and error patterns derived from API calls. Mimi's and its users' data (Customer Data) is not in
this category.

## Rules

1. **Record decisions, not raw output.** Project memory, CLAUDE.md and repository docs only record decisions and their
   reasons (for example "the web app uses Vertex AI to spend the trial credit"). Do not paste `gcloud`/`firebase` CLI
   output, IAM policies, service account lists, secret lists, invoices or cost figures.
2. **30 days at most.** Temporary notes that contain Google Cloud technical information (for example while debugging a
   deploy) must be deleted within 30 days, and immediately when the agent is disconnected or its access is revoked.
3. **Only for the task at hand.** Do not scan or bulk-list APIs/MCP beyond what the task needs. Do not use that
   information for training, fine-tuning, evaluation datasets or distillation.
4. **Least privilege.** Agents never use an Owner account. When an agent needs to run commands on Google Cloud, use a
   dedicated service account with only the roles that task needs, time-limited (see below), and revoke it afterwards.
   Do not hand Google Cloud keys or credentials to a third-party agent to keep.
5. **App logs.** The Android hybrid log (`mimi-events.jsonl`) deletes lines older than 30 days automatically
   (`android/.../data/LogRetention.kt`). Any new log that records Cloud call errors or latency must also be deleted
   within 30 days.

## Granting an agent least privilege (in the console)

Today the agent (Claude) holds no Google Cloud credentials; the user runs the deploy scripts in Cloud Shell. If an
agent ever needs to run commands:

1. IAM & Admin → Service Accounts → create `agent-readonly` (or a name for the task).
2. Grant only the roles the task needs, for example `roles/viewer` to read, `roles/firebasehosting.admin` only to
   deploy Hosting. Never `roles/owner` or `roles/editor`.
3. Prefer short-lived access (impersonation / time-bound IAM Conditions) over downloading a JSON key.
4. When done, remove the role or disable the service account.
