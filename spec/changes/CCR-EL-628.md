---
date: 2026-12-29
task: T-P6-329
---

CCR-EL-628 — T-P6-329 (TSL-C4; EL-COMP-016): the table of the constructs says what the pipeline does. Its statuses were written by hand, and 52 of its 102 rows have another one now. Most had left out that some forms are refused, and some were wrong: classes, `await`, regular expressions, conditional, mapped and indexed types and `import("x")` types were called refused and are modelled in part or in full, and `bigint` literals and optional tuple members were called modelled and are refused. Now each row has samples, and its status and its new column *Opaque* are those of their outcomes. `packages/front/test/construct-coverage.test.ts` compares the three, and check-step 73-construct-coverage runs it. Every `TSL-E` code that can refuse has a program. `docs/unsupported-features.md` is written from the same samples. No program is accepted or refused that was not before.

## spec/components/016-construct-coverage.md

CCR-EL-628 — T-P6-329: the statuses are measured, `partial` is one of them and the column *Opaque* is new; twelve rows for types and `import` are new; *Refused for good*; the coverage test.

## spec/components/006-jsnum-semantics.md

CCR-EL-628 — T-P6-329: §3.1: `Math.floor(a / b)` is not recognised as one operation, and a quotient that is no integer fails; §6: the front end refuses every bitwise operator; §7: unary `+` and `-` of a string and a boolean are modelled, which functions are opaque externals and not refused, and which operations are accepted and fail in the model.

## spec/components/007-ownership-tier1.md

CCR-EL-628 — T-P6-329: §4: the front end refuses a write through a parameter before the rule is asked; §2, §10 and §11: `TSL-E311` and `TSL-E312` are reserved, and which codes are given in their place.

## spec/components/012-jsstring-semantics.md

CCR-EL-628 — T-P6-329: §13: the translator emits the four case conversions as opaque externals; §14: which calls are opaque externals and not refused.

## spec/decisions/010-loop-lowering.md

CCR-EL-628 — T-P6-329: the amendment that a `for…of` over a tuple is refused `TSL-E500`.

## spec/process/definitions-of-done.md

CCR-EL-628 — T-P6-329: merge-gate 59, the construct coverage.
