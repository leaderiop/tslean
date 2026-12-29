---
date: 2026-12-29
task: T-P6-576
---

CCR-EL-576 — T-P6-576 (coverage; TSL-C3; EL-COMP-018 revision 1.23): a cast of a tagged union to some of its variants, or to variants that claim a constant of a wider property, is accepted and checked on the value, as a type predicate with the same claim is: a false claim is a model failure. Both were refused (`TSL-E512`, `TSL-E500`). Tests: `packages/translate/test/contradicting-constants.test.ts`, `packages/translate/test/fixtures/contradicting-constants/casts.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-576 — T-P6-576: `TSL-E512`: a cast without a conversion takes the step of a predicate where there is one.

## spec/components/009-discriminated-unions.md

CCR-EL-576 — T-P6-576: *A union to another*: which casts are checked, and which stay refused.
