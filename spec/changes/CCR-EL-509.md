---
date: 2026-12-28
task: T-P6-498
---

CCR-EL-509 — T-P6-498 (soundness; TSL-S2; EL-COMP-005 §2.1, the external-contract model of EL-COMP-007 §9): what is trusted of a package function says too that it does not call a user value handed to it with a text. Such a value can be the built-in Function. Test: `packages/front/test/function-through-a-key.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-509 — T-P6-498 (soundness; TSL-S2): in §2.1 a package function is trusted not to call a user value handed to it with a text. No change of the format.
