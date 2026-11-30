# Enabling USDA FoodData Central for Mimi (test project `mimi-food-devpost`)

The USDA key lives only in Secret Manager. Never paste it into chat, docs, GitHub, the frontend `.env` or a video.

## 1. The key

Use the team's existing USDA key (decision of 2026-11-19: keep the current key for the demo, no new key).
To get another key: https://fdc.nal.usda.gov/api-key-signup.

## 2. Store it in Secret Manager (Cloud Shell)

```bash
PROJECT=mimi-food-devpost
gcloud config set project $PROJECT
# Paste the key when the command waits, then press Enter and Ctrl+D (the key does not appear in shell history).
gcloud secrets create usda-fdc-api-key --replication-policy=automatic --data-file=-
gcloud secrets add-iam-policy-binding usda-fdc-api-key \
  --member "serviceAccount:sa-api@$PROJECT.iam.gserviceaccount.com" \
  --role roles/secretmanager.secretAccessor
```

## 3. Attach it to mimi-api

- First install with `deploy/cloudshell-setup.sh`: the script finds the secret and attaches `USDA_FDC_API_KEY`.
- Already running: `gcloud run services update mimi-api --region asia-southeast1 --update-secrets USDA_FDC_API_KEY=usda-fdc-api-key:latest`

Without the secret the `/api/nutrition/*` routes are off and the rest of Mimi works as before.

## 4. Check (Gate 3)

After signing in to the app:

| Route | Meaning |
|---|---|
| `GET /api/nutrition/search?q=boiled egg&prep=cooked` | Ranked FDC candidates, values per 100 g |
| `GET /api/nutrition/food/{fdcId}` | One food record |
| `POST /api/nutrition/calculate` | `{"servings":1,"lines":[{"name":"egg","grams":100,"fdc_id":...}]}` |

Acceptance: search "egg", "chicken breast", "avocado", "broccoli", "rice"; record fdcId, dataType, raw/cooked and
kcal/protein/carbs/fat per 100 g.

## How it is calculated

- Nutrient codes: Energy kcal 1008 (otherwise Atwater 2047, then 2048; the code used is recorded), Protein 1003,
  Total lipid 1004, Carbohydrate by difference 1005. A wrong unit (kJ, mg) counts as missing; there is no silent
  conversion.
- Total = Σ grams/100 × value per 100 g. If an ingredient has no FDC match or is missing a nutrient, the total is marked
  `incomplete` instead of turning into 0.
- The server reads FDC itself by `fdc_id`; the app cannot send its own nutrition numbers.
- Food details are cached for 7 days per fdcId in the instance's memory; searches always call USDA.
