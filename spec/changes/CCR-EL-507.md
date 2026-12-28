---
date: 2026-12-28
task: T-P6-497
---

CCR-EL-507 — T-P6-497 (soundness; TSL-S2; EL-COMP-005 §2.1): `Reflect.get` and the descriptions of members (`Object.getOwnPropertyDescriptor`, `Object.getOwnPropertyDescriptors`, that of `Reflect`) under a key nobody knows are read as `o[k]` is. The type of the object was believed there. Test: `packages/front/test/function-through-a-key.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-507 — T-P6-497 (soundness; TSL-S2; ADR-EL-005): in §2.1 a read under a key nobody knows is also `Reflect.get(d, k)` and a description of a member; what gives own enumerable members alone is not. No change of the format.
