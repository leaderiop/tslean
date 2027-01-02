---
date: 2027-01-02
task: T-P6-844
---

CCR-EL-867 — T-P6-844, a hidden `then` (TSL-S2; EL-COMP-007 §10, EL-COMP-011 §11, EL-COMP-013 §3). `same(o) = o` was proven for `async (o: { readonly n: number }) => o`, and Node gives `{ n: 2 }` for an object whose member `then` hands that on: TypeScript takes the object without a cast, and no entry excluded it. Such a `return` now has a located entry, `a:then.<name>.<n>`, unless the program makes the object and keeps it. The same was proven without a caller, for an object that the program makes: in a program where an async function can give back an object that is not made for that `return`, an object, a class or a dictionary with a member `then` that can be called is refused, `TSL-E407`.

## spec/components/007-ownership-tier1.md

CCR-EL-867 — T-P6-844: §10, *A hidden `then`*: what is refused and what is assumed.

## spec/components/008-tsl-diagnostics.md

CCR-EL-867 — T-P6-844: `TSL-E407`, a member `then` that can be called.

## spec/components/009-drt-encoding.md

CCR-EL-867 — T-P6-844: §8.7, no case hands in a `then` that is a function.

## spec/components/011-effect-adapter.md

CCR-EL-867 — T-P6-844: §11, the table of the refusals: a member `then` that can be called.

## spec/components/013-tsl-report.md

CCR-EL-867 — T-P6-844: §3 and §4, the entry `a:then.<name>.<n>`.
