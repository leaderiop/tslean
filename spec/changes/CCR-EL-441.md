---
date: 2026-12-27
task: T-P6-308, T-P6-384
---

CCR-EL-441 — T-P6-308 with T-P6-384 (soundness; TSL-S2; EL-COMP-008 revision 1.137, EL-COMP-016 revision 1.33): a `!` inside an optional chain unwraps its value as one outside a chain does. A nil of the member is a model failure; it was the `undefined` of a chain that is skipped, where Node throws. Chains with no `!` keep their text.

## spec/components/008-tsl-diagnostics.md

CCR-EL-441 — T-P6-308 with T-P6-384 (soundness; TSL-S2; EL-COMP-016 revision 1.33): the `TSL-E512` paragraph states the unwrap of a `!` inside an optional chain. It fails on a nil of the member, as outside a chain, and an absent receiver skips it. `TSL-E500` gains one trigger: a `!` in a chain whose last link the emission cannot find.

## spec/components/016-construct-coverage.md

CCR-EL-441 — T-P6-308 with T-P6-384 (soundness; TSL-S2; EL-COMP-008 revision 1.137): a false `!` inside an optional chain is a model failure. `o?.a[0]!.b` was `undefined` in Lean for `{ a: [] }`, the value of a chain that was skipped, where Node throws. The `NonNullExpression` row and its note say so.
