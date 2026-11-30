# Handoff brief summary (2026-11-17)

Sources: "Mimi Food – Lien handoff" and the Food Scan screen design (S01–S07). The original documents are not in
the repository because they contain API registration details.

- Message: **Mimi — One Scan. Smarter Living.** Demo: **One Scan. Know Your Food.**
- Platform: the existing Mimi PWA, testing Local AI first on Chrome for Windows. No rebuild of the app.
  (On 2026-11-22 the team added an Android app that runs the same Mimi web screens, see [roadmap-2026-11-22.md](roadmap-2026-11-22.md).)
- Market: popular dishes in the United States, `en-US` interface.
- MVP: choose the scan type; take or upload a meal photo; AI suggests the dish and ingredients; edit grams; match to
  USDA; kcal, protein, carbs, fat; save to Food History; be transparent about Local vs Cloud. Scan Food never changes
  the home inventory automatically.
- Out of scope: weekly meal plans, weight loss, wearables, automatic inventory deduction, a large recipe library,
  diagnosis, claiming exact weight from a photo, barcode scanning.
- Architecture: PWA → Firebase AI Logic (local/cloud) → USDA proxy backend → calculator → Food History.
  Plan A: image analysis on the device if it can be verified. Plan B: image in the cloud, ingredient normalization on
  the device. Never call a cloud result local; if local does not run, do not label the result Hybrid.
- USDA is a database, not AI. The key stays on the server. The team decided (2026-11-19) to keep the current key for
  the demo; it is stored only in Secret Manager and never in git.
- 5 test dishes (assumed portions): American Breakfast; Grilled Chicken & Rice; Turkey Sandwich; Cheeseburger;
  Salmon & Roasted Vegetables. Suggested for "What Should I Eat Today?": Eggs on Toast, Chicken & Rice with Broccoli,
  Turkey Sandwich, Salmon with Potatoes, Oatmeal with Banana.
- Acceptance AC01–AC07: see [gates.md](gates.md).
- Milestones: 18–19/11 verify local AI; 20–25/11 build; 26–27/11 test and record; 28–29/11 submit.
  Official deadline: https://firebasehybridaihackathon.devpost.com/rules
