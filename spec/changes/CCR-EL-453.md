---
date: 2026-12-27
task: T-P6-298
---

CCR-EL-453 — T-P6-298 (soundness; TSL-S2, TSL-C3; EL-COMP-007 revision 1.59 §6, EL-COMP-008 revision 1.137): records with no tag say which optional field may hold `undefined`. `is(x) ? "e" in x : false`, asked in a function that takes `{ a: S } \| { e: S }`, was `false` in Lean and `true` in Node for `{ a: 0, e: undefined }`, where `is` is a type predicate of `{ a?: S; e?: S \| undefined }`; so was a key of one union at another one. Both are refused `TSL-E305`. An optional field under `exactOptionalPropertyTypes` flows into the union, where it was refused, unless the program claims its key. No TSIR format change. Tests: `packages/front/test/marked-optional-at-open-union.test.ts`, `packages/translate/test/marked-optional-at-open-union.test.ts`.

## spec/components/007-ownership-tier1.md

CCR-EL-453 — T-P6-298 (soundness; TSL-S2, TSL-C3) amends §6 *A key without a value*: which key a flow into records with no tag would lose is decided by the marker of the slot and of the field (`admitsUndefined`, `tsir/0.19`), and a value that a type predicate narrows to such a union is refused where it is read. The marker is believed for a key that nothing in the program claims. A value whose type admits `null` where its place admits `undefined` alone, or the reverse, is refused (*One absence for the other*).

## spec/components/008-tsl-diagnostics.md

CCR-EL-453 — T-P6-298 (soundness; EL-COMP-007 revision 1.59 §6) changes a trigger of `TSL-E305`, no new code: an optional field that excludes `undefined` flows into records with no tag, unless a cast, a type predicate or the parameter of a method claims its key; a value that a type predicate narrows to such a union is refused where it may hold the key with `undefined`.
