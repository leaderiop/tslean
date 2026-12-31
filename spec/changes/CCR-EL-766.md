---
date: 2026-12-31
task: T-P6-766
---

CCR-EL-766 — T-P6-766 (TSL-E2): an optional field that also admits `null` (`k?: T | null`) is lowered, where `TSL-E123` refused it: the option whose `none` is `both`, as a required field of `T | null | undefined` since T-P6-56. The missing key is its `undefined`. `x == null` and `x == undefined` are lowered where the type of `x` has a nil. No key, node or kind of the TSIR is added, and no version: a translator of before writes an absent field of this type as `none`, which Lean does not take, so no wrong value can come of it.

## spec/components/005-tsir-v0.md

CCR-EL-766 — T-P6-766: §3, the `record` and the `option`; the merge of a spread, the explicit `null`.

## spec/components/008-tsl-diagnostics.md

CCR-EL-766 — T-P6-766: `TSL-E123` and `TSL-E200`, what is no longer refused.

## spec/components/009-discriminated-unions.md

CCR-EL-766 — T-P6-766: the row of `T | null | undefined`, which T-P6-56 had left as it was.

## spec/components/016-construct-coverage.md

CCR-EL-766 — T-P6-766: the rows of `BinaryExpression` and `UnionType`.
