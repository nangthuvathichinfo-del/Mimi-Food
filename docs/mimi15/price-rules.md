# Mimi price rules

Origin: ADR-004; the items below were decided on 2026-11-02. When a rule changes, record the date and reason in
"Change history" at the end, so later improvements have a basis.

> Pre-existing Mimi feature (online prices), not part of the #BuildHybridAI entry.

## 1. Two kinds of price

1. **Shared prices** come from public online sources (Google search through Gemini, supermarket web pages, partners
   later). Every household in the same country sees them.
2. **Private prices** are the prices on each account's receipts. Only that household sees them.
3. Private prices never enter the shared price table and are never uploaded to mix with other households. An opt-in
   "share prices anonymously" is left for later, after legal review.

## 2. Choosing the price shown for each item

1. Take the cheapest online price in the user's country.
2. No online price, or the online price is higher than what the household paid: show the household's price, marked
   "only your household sees this", with the online price for comparison.
3. No price at all: leave it empty, with "prices arrive the next morning, or tap Update prices".
4. The comparison runs on the user's device.
5. Note: online prices follow the seller's pack size (for example 4x180ml), household prices the purchased unit, so the
   comparison is approximate. Canonical item codes will make it precise later.

## 3. Per country

1. Settings has a **Country** field. If not set, it is guessed from the device time zone (Asia/Singapore → Singapore,
   otherwise Vietnam; the US was added on 03/11).
2. The shared price table is split by country. A household only sees its country's prices.
3. Each country uses its own currency: Vietnam VND, Singapore SGD, US USD.
4. Splitting by city is left for later, once there are enough users.

## 4. Source book per country

1. Each country has a source book: store name, website, **category links** (for example the "Milk" page) and the site's
   **search URL pattern**. Product links are never stored because they change often and have duplicates.
2. Initial book: Vietnam WinMart, Co.opmart, Bach Hoa Xanh, GO!, AEON, Lotte Mart, MM Mega Market. Singapore FairPrice,
   Cold Storage, Sheng Siong, RedMart, Giant.
3. A new site enters the book only after giving valid prices at least twice.
4. A page that gives no price twice in a row (usually because the site renders prices with JavaScript) is marked, and
   that site falls back to Google search.
5. Shopee, Lazada: only official stores (Mall), no individual sellers.
6. Prices from stores outside the book are accepted but must have a source link.

## 5. Looking up efficiently

1. Only look up items currently in plans of households in that country. An item needed by many households is looked up
   once, and earlier.
2. Group items of the same category, at most 5 items per AI question.
3. Categories with a link in the book: give the link to the AI first (Gemini's URL context tool). Search Google only for
   the items still missing.
4. The AI question only contains item names and the country, no user information. The AI may only report prices it saw
   on the page, never guess.

## 6. Nightly job

1. Runs at 2 AM Vietnam time, at most 200 items per night (`PRICE_SYNC_LIMIT`).
2. Items looked up in the last 3 days are skipped. A lookup with no price still writes an empty row so the item rests
   for 3 days.
3. 5 source errors in a row stop that run.
4. Each item keeps at most 5 prices, the cheapest per seller. Unreasonable prices (VN: under 1,000 VND or over 50 million;
   SG: under 0.1 or over 20,000 SGD) and odd links are dropped.
5. Shared price history is kept 30 days per item; Firestore deletes older rows.

## 7. The "Update prices" button

1. Under the "Best price" block in a plan. Only looks up that plan's items, at most 12 per call.
2. Items looked up in the last 24 hours are kept.
3. 3 times per person per day. If nothing needs a lookup, no quota is used.
4. Under the button: the remaining count today and the last update time (stored on the server).

## Change history

- 2026-11-02: decided the two kinds of price, choosing the lower of online and household price, Update prices 3 times a
  day with 24-hour reuse (initially 5 times and 12 hours), 30-day history, per-country scanning, the source book stores
  category links instead of product links, Shopee and Lazada official stores only.
