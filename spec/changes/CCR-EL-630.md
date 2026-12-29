---
date: 2026-12-29
task: T-P6-571
---

CCR-EL-630 — T-P6-571 (TSL-S2; EL-COMP-005 §2.1): the entry `a:unwritten.<name>.<n>` of a constant that is handed to a member of a text stays wherever only a type says that the receiver is one. The task asked to drop it where the project never claims an object to be a text. That cannot be looked for: 17 programs without a cast, an `any`, a type predicate, an overload or a declaration do it, the front end records no assumption of them, and each changes the constant in Node. No rule and no output changes. Tests: `packages/front/test/types-that-lie.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-630 — T-P6-571: §2.1: why no look for made-up types can take the entry away.
