---
date: 2026-12-27
task: T-P6-401
---

CCR-EL-444 — T-P6-401 (soundness; TSL-S2; EL-COMP-007 revision 1.64 §6): a type predicate that says that an optional key is absent or has a value, of a value whose own type admits a present `undefined`, or whose type leaves the key out, was believed by a spread, which gave the earlier key in Lean and the value's own in Node. A read of which keys the value has is refused `TSL-E305` there; every other use of the narrowed value stays.

## spec/components/007-ownership-tier1.md

CCR-EL-444 — T-P6-401 (soundness; TSL-S2) adds to §6 *A key claimed absent or valued*: a name that a predicate reads at a type whose optional key excludes `undefined`, where its own type admits it, or that leaves an optional key out, is not exact for a read of which keys it has, also at a declared exact boundary. Lean proved `closed = { n: 0, k: 1 }` of a function that gives `{ n: undefined, k: 1 }` in Node. §6 *Declared exact boundary* says what the annotation assumes of such a key.
