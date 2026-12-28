---
date: 2026-12-28
task: T-P6-489
---

CCR-EL-489 — T-P6-489 (soundness; TSL-S2; EL-COMP-005 §2.1): what is read under a key nobody knows is handed on by every place that is not known to keep it. A tagged template, the left sides of `||=`, `??=` and `instanceof`, and `a[k].valueOf()` were taken to keep it, and a constant that they let change stayed proven. Test: `packages/front/test/computed-key-of-a-class.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-489 — T-P6-489 (soundness; TSL-S2): §2.1 lists the places that keep a value read under a key nobody knows; every other place hands it on. No change of the format.
