---
date: 2026-12-29
task: T-P6-566
---

CCR-EL-566 — T-P6-566 (process): the regeneration guard, merge gate 31 and INV-EL-017, is check-step 74. Step 77 started `scripts/check-regeneration.mjs`, which started `gen-corpus-lean.mjs --check` and nothing else, the command of step 74 (merge gate 28). A hand-edited corpus file made both red with the same output. Step 77 and that script are gone.

## spec/process/definitions-of-done.md

CCR-EL-566 — T-P6-566: merge gates 28 and 31 are one check-step, 74.
