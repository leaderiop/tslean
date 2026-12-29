---
date: 2026-12-29
task: T-P6-646
---

CCR-EL-645 — T-P6-646 (TSL-S2; EL-COMP-007 §10): where the program changes a namespace object (`Math`, `JSON`, `Reflect`, `Atomics`, `Intl`, `WebAssembly`) under a key that nobody knows, a member that can be missing from another object is a use of it only if something can inherit from the namespace object.

## spec/components/007-ownership-tier1.md

CCR-EL-645 — T-P6-646 (TSL-S2): §10 says when a member that can be missing counts as a use, and what makes a namespace object one that others can inherit from.
