---
date: 2026-12-28
task: T-P6-539
---

CCR-EL-541 — T-P6-539 (TSL-S2): `require("./a.ts").S.v = 2` writes the state of another file, and nobody saw it. A call of `require` with a name that is no module of Node counts as code that nobody read, for the checker resolves no such name. Tests: `packages/front/test/node-modules-that-run-code.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-541 — T-P6-539: §2.1 says what a call of `require` reaches, and that `declare const require` makes no value.
