---
date: 2026-12-30
task: T-P6-681
---

CCR-EL-681 — T-P6-681 (EL-COMP-010 §7, EL-COMP-008 `TSL-E261`, EL-COMP-007 §6): the contracts of a constructor, a method, a static method and an accessor are read as those of a function are, over their parameters and `__result`. What a block stands at is found in the syntax tree: a comment between a contract and its function does not matter, and a contract above a class, a field, a member of an object literal or a signature without a body is refused by the name of what stands there. A contract behind code (`{ //@ requires n >= 1`) and one in `/*@ … */` were ignored without a word and are `TSL-E261`. `analyze` makes an object only by a call that the `requires` of the constructor or the static method allows, and no function runs of which a `requires` at any of these places was not read. An unread contract counts for each function of its file unless the syntax tree shows whose it is, and a maker that can run a function with a contract makes no object. This takes back the limit that CCR-EL-667 named. No theorem changes. Tests: `packages/front/test/member-specs.test.ts`, `packages/cli/test/analyze-declared-values.test.ts`.

## spec/components/010-smt-analyzer.md

CCR-EL-681 — T-P6-681: §7: the contracts of members, the calls that they allow, and which functions an unread contract can be meant for.

## spec/components/008-tsl-diagnostics.md

CCR-EL-681 — T-P6-681: `TSL-E261`: how the declaration is found, and the contracts that have not the form of a block.

## spec/components/007-ownership-tier1.md

CCR-EL-681 — T-P6-681: §6: a declared exact boundary of a member.
