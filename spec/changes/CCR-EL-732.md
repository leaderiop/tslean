---
date: 2026-12-30
task: T-P6-732
---

CCR-EL-732 — T-P6-732 (TSL-S1; EL-COMP-008): a local that nothing has written yet is `undefined`, and the model said `null` where the type is `T | null` or `null`. `let a!: number | null; if (n > 0) a = null; return a === null ? 7 : 8` gives 8 in Node for 0 and gave 7 in the model, with no error of TypeScript and no assumption. Such a type has no `undefined`, so `TSL-E508` now refuses the variable unless every path is proven to write it before a read, as for the types without a nil. The proof follows a `switch` with a `default` and a `try` too, so what was right before stays translated. At `T | null | undefined` the variable starts at the `undefined` of that type; Lean refused the emitted text before.

The same `undefined` came out as `null` in three more places, each behind an error that `@ts-ignore` silences: a `return` without a value in a function of result `T | null` or `null` (now `TSL-E512`), the end of a body of result `null` (now a failure of the model, as at every other type without `undefined`), and an argument that a call leaves out at a parameter of type `T | null` (now `TSL-E500`). A correct program gains too: a `return` without a value at `T | null | undefined` or `unknown`, and an empty body of result `T | undefined`, had a text that Lean refused.

## spec/components/008-tsl-diagnostics.md

CCR-EL-732 — T-P6-732: the rows of `TSL-E508` and `TSL-E512`.
