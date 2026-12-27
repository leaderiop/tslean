---
date: 2026-12-27
task: T-P6-306, T-P6-334
---

CCR-EL-451 — T-P6-306, and CCR-EL-452 — T-P6-334 (TSL-C3; EL-COMP-018 revision 1.18; EL-COMP-007 revision 1.58 §6): `[]` at a union with one list among its kinds (`string \| string[]`) is the empty list of that member, where Lean rejected the module or the literal was `TSL-E512`; and a literal that holds an empty list has the type of its place also as the right side of `&&` and in what a callback gives back: the type parameter that only the callback fixes stands for what the place of the call demands, so `qs.map((q) => ({ ...q, kids: [] }))` at a `readonly F[]` is admitted, which was `TSL-E116`. Tests: `packages/translate/test/empty-list-at-a-union.test.ts`, `packages/{front,translate}/test/empty-list-below-an-operator.test.ts`

## spec/components/007-ownership-tier1.md

CCR-EL-452 — T-P6-334 (TSL-C3): §6, a callback whose result fixes a type parameter of the callee alone is related with that type parameter as what the place of the call demands, where the checker's own inference has no TSIR type
