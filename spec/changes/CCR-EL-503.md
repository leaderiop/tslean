---
date: 2026-12-28
task: T-P6-488
---

CCR-EL-503 — T-P6-488 (TSL-C3): what names a refused type is refused with it. An instantiation of a generic that was refused after another type had been mapped inside it left that type in the program, naming one that no module declares, and Lean rejected the whole module. The scope check of every extraction holds the rule. Test: `packages/front/test/refused-type-takes-its-users.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-503 — T-P6-488: §5.1 says that each type a program names is declared in it, and what happens to a declaration that names a refused one.
