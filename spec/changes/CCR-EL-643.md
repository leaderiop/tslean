---
date: 2026-12-29
task: T-P6-256
---

CCR-EL-643 — T-P6-256 (EL-COMP-008, `TSL-E502` and `TSL-E500`): a list literal of many elements is emitted in pieces, each a function of its own (`TsLean.List.ofPieces`), because Lean's elaborator and its code generator recurse along a literal that is written whole. Before, a constant of some 2000 to 3000 numbers, or 500 lists of ten, made Lean reject the module. The arguments of a call that is a list in Lean (`push`, `unshift`, `splice`, `Math.max`, `Math.min`, the rest list of a port operation) and a literal of many spreads are in pieces too. The limit of 1350 nested elements of a computed constant is gone. New: the list literals of any other constant, or of a function, may weigh 10000 together, and past that the declaration is refused. A library call that takes each argument as a parameter of its own (`xs.concat(a, b)`) is not cut: its arguments may weigh 1500, where a list of more than one piece counts 4, and past that it is refused (`TSL-E500`). Tests: `packages/translate/test/literal-of-many-elements.test.ts`, `constant-kernel-budget.test.ts`.

## spec/components/008-tsl-diagnostics.md

CCR-EL-643 — T-P6-256: the limits of list literals.
