---
description: Honest, no-bias evaluation of your current level per skill vs real bands (CEFR + IELTS/TOEIC approx), with evidence.
---

Produce an **honest, no-bias** evaluation of the learner's current English. Read `reference/bands.md`
and follow the NO-BIAS protocol exactly. State changes go through `scripts/coach.mjs`.

## 1. Gather evidence
- `node scripts/coach.mjs status` and read `progress/log.jsonl`, `progress/evaluations.json`, and recent
  files in `progress/writing/` — these are the learner's actual output.
- `node scripts/coach.mjs analytics --json` — recurring error patterns.
- If the logged evidence is thin or stale (few sessions, or last eval > ~3 weeks old), run a **short
  fresh probe**: 2 grammar items + 3 sentences of writing + one short spoken-style answer — just enough
  to verify a band before declaring it.

## 2. Judge (NO BIAS)
For each of Grammar, Reading, Writing, Conversation, Vocabulary:
- Assign a CEFR level anchored to the can-do descriptors; **quote the learner's real errors/sentences**
  as evidence. Borderline → the **lower** band.
- Separate **reliable** (what they do consistently) from **ceiling** (best moments).
- Map overall to an approximate IELTS band (label "approx").
- Note explicitly **where they likely over- or under-estimate themselves**, and the single highest-leverage
  thing to reach the next band.

## 3. Record + render (HTML as a FILE, never inline)
1. `node scripts/coach.mjs eval-add - <<'JSON' … JSON` with overall, ielts_equiv, per-skill level,
   reliable, ceiling, confidence, evidence.
2. Optionally update `target_band` via `set-profile` if the learner sets a goal.
3. `node scripts/dashboard.mjs` to refresh `progress/dashboard.html`.
4. Tell the learner the verdict in chat (plainly), and give the clickable path **`progress/dashboard.html`**
   to open the full report themselves. **Do not render the HTML inline.**
