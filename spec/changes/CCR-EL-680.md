---
date: 2026-12-30
task: T-P6-680
---

CCR-EL-680 — T-P6-680 (TSL-S1; EL-COMP-006 §1, EL-COMP-009, EL-COMP-013; ADR-EL-019 amended): a fraction carries its value. `JsNum.frac` holds `±(2 · half + 1) / 2 ^ (scale + 1)`, so two different numbers other than the two zeros are never equal in Lean; `0.1 = 0.2` was PROVEN before. The model still computes with no fraction. A proof that names `.frac` changes (docs/getting-started.md §4). A theorem that compares values that can hold a zero has the boundary `zeros`, until T-P6-683.

## spec/components/006-jsnum-semantics.md

CCR-EL-680 — T-P6-680 (TSL-S1): §1 gives a fraction its value and its one form, and the rows of `/`, unary `-`, `Math.abs` and the decimal rule give the fraction that Node has.

## spec/components/009-drt-encoding.md

CCR-EL-680 — T-P6-680 (TSL-S1): fractions are compared by value, and the digest of a fraction reads its value. The wire form is unchanged.

## spec/components/013-tsl-report.md

CCR-EL-680 — T-P6-680 (TSL-S1): the boundary `zeros`. The blind spot of fraction magnitudes is gone. The list of the values that the model holds as one (`MERGED_VALUES`, T-P6-694) loses two fractions and gains how often a function calls another one, and how often and in which order it reads what it is given.

## spec/decisions/019-binary64-numbers.md

CCR-EL-680 — T-P6-680 (TSL-S1): amendment, the canonical form of a fraction is taken before the trial.
