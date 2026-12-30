---
date: 2026-12-30
task: T-P6-354
---

CCR-EL-692 — T-P6-354 (EL-COMP-009 §7.2, §8.6): each translated recursive function starts with `TsLean.mayNotEnd`. It does nothing in the model (`mayNotEnd_eq`), and Lean's compiler cannot tell its outcome. The compiler takes a `partial_fixpoint` for a function that always ends (Lean issue 16887), and so removed a call of a recursion that never ends: the compiled code answered where the model has no value, and the DRT counted an agreement. It now gives no answer there, and the case is outside the model. The blind spot "a compiled answer where the model has none" leaves the reports. A proof that closed the unfolding equation of a recursive function by `rw` alone needs `rfl` or `simp` after it. Tests: `packages/cli/test/compiled-fixpoint.test.ts`, `packages/translate/test/funs.test.ts`.

## spec/components/009-drt-encoding.md

CCR-EL-692 — T-P6-354: §7.2: the first statement of a recursive function, and what an answer and an agreement say; §8.6: one blind spot less.
