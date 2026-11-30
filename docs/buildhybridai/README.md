# Mimi AI · #BuildHybridAI 2026 documentation

Working documents for the Google #BuildHybridAI 2026 entry. Goal: prove that Mimi's AI really runs on the device with
Gemini Nano through **Firebase AI Logic hybrid inference**, with Cloud fallback, on the web (Google Chrome) and Android,
and build **Mimi Scan Food**, **What Should I Eat Today?** (nutrition from **USDA FoodData Central**) and a hybrid
**Mimi Scan Receipt**.

- [CONTEST-LOG.md](CONTEST-LOG.md): log of everything built during the contest.
- [android-setup.md](android-setup.md): installing the Android app (section "For judges"), building and releasing it.
- [deploy-demo.md](deploy-demo.md): deploying the demo to `mimi-food-devpost`.
- [food-result-v1.md](food-result-v1.md): the shared Nano/Cloud FoodResult contract, prompts and fallback rules.
- [roadmap-2026-11-22.md](roadmap-2026-11-22.md): the contest roadmap (Stages 0–14).
- [gates.md](gates.md): gates, tests and acceptance criteria; [gate0-survey.md](gate0-survey.md): code survey and risks.
- [brief-summary.md](brief-summary.md) and [handoff-review.md](handoff-review.md): the product handoff and how the build matches it.
- [usda-setup.md](usda-setup.md): enabling USDA FoodData Central.
- [security-checklist-mimi.md](security-checklist-mimi.md) and [security-evidence-food.md](security-evidence-food.md):
  the security baseline and its test evidence.
- [gcp-section17-agent-policy.md](gcp-section17-agent-policy.md): rules for AI agents working with Google Cloud.

## Pre-existing code vs new code

Everything before commit `1716911` (main on 2026-11-19, Mimi build 0028 from an earlier PayPal competition) is
**pre-existing code**. Every change after it is recorded in [CONTEST-LOG.md](CONTEST-LOG.md) and went through its own
pull request, so judges can see exactly what is new:

```bash
git diff 1716911..main --stat
```

## Principles

1. Do not rebuild Mimi; add new modules (`frontend/src/hybrid/`, `frontend/src/food/`, `android/`) and touch old code
   only where the new parts plug in.
2. Do not change existing features unless needed.
3. Never fake Local AI. "ON_DEVICE" is shown only when the SDK's `response.inferenceSource` says so, and the check page
   rejects Chromium's fake Prompt API.
4. The older live demo `mimi-1-5` is never touched; the contest build runs on project `mimi-food-devpost`.
