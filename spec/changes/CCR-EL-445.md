---
date: 2026-12-27
task: T-P6-386, T-P6-396
---

CCR-EL-445 — T-P6-386, and CCR-EL-446 — T-P6-396 (TSL-C3; EL-COMP-007 revision 1.61 §6; EL-COMP-015 revision 1.11 §2): a literal, a conditional or a function written as the argument of a built-in takes its type from its position, also where the position has no TSIR type (`T | ConcatArray<T>`, `Iterable<T>`), and is related to the parameter by that type, so `out.push({ n, kids: [] })` is admitted, which was `TSL-E305`; and the values given to `new Map(m)` and `new Map(entries)` are converted to the value type of the map it builds, where a value of another type was `TSL-E205`. Tests: `packages/{front,translate}/test/{empty-list-as-an-argument,map-of-converted-values}.test.ts`

## spec/components/007-ownership-tier1.md

CCR-EL-445 — T-P6-386 (TSL-C3): §6, an argument that is lowered at the type its position demands (`{ n, kids: [] }` at a record) is related to the parameter by that type; a part of it that loses something is refused where it is written

## spec/components/015-jscollections-semantics.md

CCR-EL-446 — T-P6-396 (TSL-C3): `Map.new:copy` and `Map.new:entries` ask for the kind of the keys only (§2). The values land at the value type of the constructed map: the exactness check reads that flow, and the translator converts it or refuses it. They had to be of that type, else `TSL-E205`
