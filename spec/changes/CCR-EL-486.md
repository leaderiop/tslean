---
date: 2026-12-28
task: T-P6-461
---

CCR-EL-486 — T-P6-461 (soundness; TSL-S2; EL-COMP-005 §2.1): what is read under a key nobody knows can be Function, which makes code out of a text, so the read counts as any code where its value goes on. A test with `typeof` ends it. Test: `packages/front/test/function-through-a-key.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-486 — T-P6-461 (soundness; TSL-S2; ADR-EL-001): in §2.1 a read under a key nobody knows counts as any code where its value is handed on, whatever is read and whatever its type. `h[a][b](code)()` changed an exported constant whose read stayed proven. No change of the format.
