---
date: 2026-12-30
task: T-P6-336
---

CCR-EL-688 — T-P6-336 (TSL-C3; EL-COMP-005 §6.1): no program that the checker accepts ends the walk of the flows with an internal error, which cost the whole project. A call of a value that is no function, where a type predicate claims one (`isF(x) ? x(1) : 0`), is refused at its function, `TSL-E500`; a write to a field that the variants of a union have at different types (`let u: V = { k: "a", f: 1 }; u.f = n`) is emitted. No change of the format. Tests: `packages/translate/test/call-of-a-claimed-function.test.ts`, `packages/tsir/test/{flows,flows-call-sites}.test.ts`.

## spec/components/005-tsir-v0.md

CCR-EL-688 — T-P6-336: §6.1: the site of an argument of a callee that is no function, and of a write to a field of a union local.
