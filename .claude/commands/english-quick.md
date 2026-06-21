---
description: ~5-minute review-only session for busy days — keeps the streak and clears due cards.
---

A short session in **graded English**. ~5 minutes. State goes through `scripts/coach.mjs`.

1. `node scripts/coach.mjs status` (if not calibrated, send them to **/english-test**).
2. `node scripts/coach.mjs due --json` → review up to ~6 due cards: ask, learner answers here, grade each
   `node scripts/coach.mjs grade <id> <1-4>`.
3. One short i+1 reading sentence + a quick question; mine any new word with `add-card --type vocab`.
4. Log it and refresh the dashboard:
   ```
   node scripts/coach.mjs log - <<'JSON'
   {"focus":"Quick review","covered":"due cards","accuracy":80,"corrections":[]}
   JSON
   ```
   then `node scripts/dashboard.mjs`.
5. One line: streak + dashboard path `progress/dashboard.html`.
