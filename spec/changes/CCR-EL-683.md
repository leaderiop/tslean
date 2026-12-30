---
date: 2026-12-30
task: T-P6-683
---

CCR-EL-683 — T-P6-683 (TSL-S1; EL-COMP-006 §2, EL-COMP-009 §2, EL-COMP-010, EL-COMP-013; ADR-EL-008 and ADR-EL-019 amended): -0 is a value of its own, `JsNum.negZero`. Two different numbers are never equal in Lean. The model failure `signOfZero` is gone: `1 / 0` and `1 / -0` have Node's answers. The boundary `zeros` of T-P6-680 is gone. A proof by cases on a number has one case more (docs/getting-started.md §4).

## spec/components/006-jsnum-semantics.md

CCR-EL-683 — T-P6-683 (TSL-S1): §1 and §2 have the value -0, and the tables say when an operation answers it.

## spec/components/009-drt-encoding.md

CCR-EL-683 — T-P6-683 (TSL-S1): the comparator tells -0 from 0, and a case that copies a zero to another position gives it the other zero. The wire form is unchanged. A key is never -0.

## spec/components/010-smt-analyzer.md

CCR-EL-683 — T-P6-683 (TSL-S1): the constructor `jsNegZero`. A division by a zero is exact and no longer a havoc value.

## spec/components/013-tsl-report.md

CCR-EL-683 — T-P6-683 (TSL-S1): the boundary `zeros`, the stop reason `signOfZero` and the blind spot of the sign of zero are gone. The entry on numbers assumes nothing.

## spec/components/011-effect-adapter.md

CCR-EL-683 — T-P6-683 (TSL-S1): `JSON.parse("-0")` is -0.

## spec/components/014-jsarray-semantics.md

CCR-EL-683 — T-P6-683 (TSL-S1): the search compares the two zeros as equal; it folds none.

## spec/components/015-jscollections-semantics.md

CCR-EL-683 — T-P6-683 (TSL-S1): a key -0 comes in as 0, and a value -0 stays.

## spec/decisions/007-jsresult-carrier.md

CCR-EL-683 — T-P6-683 (TSL-S1): the model error `signOfZero` is gone.

## spec/decisions/008-jsnum-checked-safe-integers.md

CCR-EL-683 — T-P6-683 (TSL-S1): amended, -0 no longer folds into 0.

## spec/decisions/019-binary64-numbers.md

CCR-EL-683 — T-P6-683 (TSL-S1): amendment, -0 is a value before the trial.

## spec/behaviors/001-tslean-foundation.md

CCR-EL-683 — T-P6-683 (TSL-S1): the numeric requirement names no failure `signOfZero`.
