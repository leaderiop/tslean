---
date: 2026-12-27
task: T-P6-406
---

CCR-EL-442 — T-P6-406 (TSL-C3; EL-COMP-007 revision 1.55 §6): `object` in the constraint of a type parameter names no property, so no value is refused there: `Object.freeze` of a literal with a list, a `Map` or a `Date` was refused `TSL-E305`. A record shape beside `object` is still asked. Tests: `packages/{front,translate}/test/object-in-a-constraint.test.ts`, `packages/front/test/call-flows.test.ts`.

## spec/components/007-ownership-tier1.md

CCR-EL-442 — T-P6-406 (TSL-C3): §6, a type that names no property (`object`) finds nothing in the constraint of a type parameter, so `Object.freeze({ us })` with a list, a `Map` or a `Date` is admitted; a record shape beside it is still asked, also in a constraint the mapper refuses.
