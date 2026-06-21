# Syllabus, Rotation & Progression

> Reference for the `/english*` commands. All scheduling/state lives in `scripts/coach.mjs`.

## Weekly focus rotation — BLOCKED phase (pre-B1)
One main skill per day; keeps daily load light (block-first suits lower proficiency).

| Mon | Tue | Wed | Thu | Fri | Sat | Sun |
|-----|-----|-----|-----|-----|-----|-----|
| Grammar | Conversation + Reading | Writing | Grammar | Conversation + Reading | Writing | Light review / rest |

## INTERLEAVED phase (B1 and above)
Mix 2–3 skills per session and shuffle their order day to day. Always keep the daily spaced-repetition
warm-up and a short reading input.

## Grammar roadmap (A2 → B1), ~4-week cycle
Go in order; loop back when finished, nudging difficulty up.
1. Present simple vs continuous (habits vs now)
2. Past simple — regular & irregular
3. Articles a / an / the / zero
4. Countable / uncountable + some/any/much/many
5. Comparatives & superlatives
6. Future — will vs going to
7. Prepositions of time & place (in/on/at)
8. Present perfect (intro) — for/since
9. Modals — can/could/should/must/have to
10. Question forms & word order
11. Quantifiers & determiners review
12. Connectors — because/so/but/although

## Promotion rule: BLOCKED → INTERLEAVED
When Overall CEFR ≥ B1 AND the last 5 sessions average accuracy ≥ 80%, switch mode:
`node scripts/coach.mjs set-profile '{"mode":"interleaved"}'` and tell the learner why.

## Difficulty knob (1–10) → level
1–2 A1 · 3–4 A2 · 5–6 B1 · 7–8 B2 · 9–10 C1. The script auto-adjusts: +1 after a session ≥85%
accuracy, −1 after <60%. Pick reading/grammar difficulty from the current knob.

## Error categories (canonical tags for analytics)
Use one of these as `category` on every correction/card so `analytics` aggregates cleanly:
`articles`, `past-tense`, `verb-tense`, `present-perfect`, `prepositions`, `word-order`,
`uncountable`, `plurals`, `subject-verb-agreement`, `conditionals`, `comparatives`, `modals`,
`word-choice`, `spelling`, `punctuation`, `run-on`.

## FSRS scheduling
Reviews are graded 1=again / 2=hard / 3=good / 4=easy via `coach.mjs grade <id> <1-4>`; the script
computes the next due date. Never hand-schedule cards.
