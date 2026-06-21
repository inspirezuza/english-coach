---
description: Writing-focused session — the learner writes, you give detailed feedback, mistakes go to the deck, the piece is saved.
---

A writing practice session in **graded English (immersion)**; Thai only as a last resort.
State goes through `scripts/coach.mjs`.

1. `node scripts/coach.mjs status` (if not calibrated → **/english-test**). Pick difficulty from the knob.
2. Give a prompt suited to their level (e.g. A2: "Describe your last weekend in 4–6 sentences";
   B1: "Should students wear uniforms? Give your opinion with two reasons"). Offer a topic choice.
3. The learner writes here. Then give **structured feedback**:
   - Corrected version.
   - Each fix as wrong → right + a one-line rule, tagged with a canonical `category` (see syllabus.md).
   - One concrete tip to level up (a connector, a better word, a varied sentence).
   - Mine 1–3 useful new words → `node scripts/coach.mjs add-card --type vocab --front "…" --back "…"`.
4. Save the piece to `progress/writing/YYYY-MM-DD.md` (their text + your corrected version + feedback).
5. Log the session (corrections become error cards + feed analytics) and refresh the dashboard:
   ```
   node scripts/coach.mjs log - <<'JSON'
   {"focus":"Writing","covered":"opinion paragraph","accuracy":75,"corrections":[{"wrong":"…","right":"…","rule":"…","category":"…"}]}
   JSON
   ```
   then `node scripts/dashboard.mjs`.
6. One line: the biggest improvement + dashboard path `progress/dashboard.html`.
