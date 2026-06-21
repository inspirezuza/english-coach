---
name: english-coach
description: Daily English practice and honest level evaluation through the CLI. Use when the user wants to practice or study English, do their daily English session, review vocabulary/grammar, get writing feedback, take a placement test, or check their English level/band (CEFR/IELTS). Triggers on phrases like "practice English", "ฝึกอังกฤษ", "daily English", "check my English level", "English writing feedback".
---

# English Coach

A self-tracking daily English tutor for a Thai learner. Sessions run as a normal CLI chat — the coach
asks, the learner types answers here. Progress is stored as JSON under `progress/` (gitignored) and
managed by `scripts/coach.mjs`. Visual summaries are written to `progress/dashboard.html` as a FILE the
user opens — never rendered inline in Claude.

## How to route
1. Run `node scripts/coach.mjs status` to see state.
2. If **not calibrated** → run the `/english-test` flow (`.claude/commands/english-test.md`).
3. Otherwise pick by what the user asked:
   - "practice / daily / ฝึกอังกฤษ" → `/english` (`.claude/commands/english.md`)
   - "quick / busy / short" → `/english-quick`
   - "writing / เขียน" → `/english-write`
   - "my level / band / eval / ประเมิน" → `/english-eval`
4. Conduct everything in **graded English (immersion)**; Thai only as a last resort.

## Principles
- Light and daily — block one skill/day until B1, then interleave (see `reference/syllabus.md`).
- Evaluate with **no bias** — anchor to CEFR descriptors, quote real errors, round borderline cases
  DOWN, separate reliable level from ceiling (see `reference/bands.md`).
- All state changes go through `scripts/coach.mjs`; refresh `dashboard.html` with `scripts/dashboard.mjs`.
