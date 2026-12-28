---
date: 2026-12-27
task: T-P6-426
---

CCR-EL-463 — T-P6-426 (TSL-C3; EL-COMP-007 revision 1.66 §6): the operand of a spread is at the place of what it spreads into, a list, the arguments of a call or an object, and a `Map` that is spread gives its entries. `new Map([...m, [k, v]])` and `f(...gs.map((g) => ({ ...g, kids: [] })))` are admitted

## spec/components/007-ownership-tier1.md

CCR-EL-463 — T-P6-426 (TSL-C3): §6, the operand of a spread is demanded at the type of what it spreads into, and what an iterable gives is related element by element, that of a `Set`, a `Map` or a text too; a tuple parameter is related position by position
