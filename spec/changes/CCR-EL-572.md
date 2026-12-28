---
date: 2026-12-29
task: T-P6-572
---

CCR-EL-572 — T-P6-572 (soundness; TSL-S2; EL-COMP-018 revision 1.20): a value of a tagged union is of another one only if all its constants fit a variant there. The one property that tells the target apart decided, and two unions of one Lean type were one, so `(c as One | Two).code` gave `"2"` where Node gives `"3"`. The model fails there, or the claim is refused. Tests: `packages/translate/test/contradicting-constants.test.ts`, `packages/translate/test/fixtures/unsound-programs/src/t572.ts`

## spec/components/009-discriminated-unions.md

CCR-EL-572 — T-P6-572: *A union to another*: every constant of the value must fit, not only the tag of the target.
