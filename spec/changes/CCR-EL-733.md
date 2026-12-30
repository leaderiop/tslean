---
date: 2026-12-30
task: T-P6-742
---

CCR-EL-733 — T-P6-742 (TSL-S1; EL-COMP-007, R-Capture): the generator of `Effect.gen` was not asked what it captures. `let n = 0; const e = Effect.gen(function* () { return n }); n = 5; return e` gives 5 in JavaScript and gave 0 in the model. It is refused `TSL-E302` now, as the same lambda is, and one place makes every function value of the front end.

## spec/components/007-ownership-tier1.md

CCR-EL-733 — T-P6-742: R-Capture for the generator of `Effect.gen`, and when one is consumed in place.
