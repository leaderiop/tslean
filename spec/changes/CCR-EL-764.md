---
date: 2026-12-31
task: T-P6-764
---

CCR-EL-764 — T-P6-764 (TSL-S1; EL-COMP-013, EL-COMP-014): no caller hands in a list with an empty place, and the report says so. TypeScript takes `[3, , 2]` for a `readonly (number | undefined)[]`. The model has `undefined` there, and Node passes over the place in `every`, `some`, `filter`, `map` and `reduce`: `xs.every((v) => v !== undefined)` was PROVEN `false`, Node answers `true`, and no entry gave the reason. `c:callers` names it now. A declaration that takes an `unknown` rests on that entry too, for this alone; before, it was said that nothing can be wrong there. No verdict changes, and the forms that make such a list inside a program were refused before.

## spec/components/013-tsl-report.md

CCR-EL-764 — T-P6-764: §4 *The caller*, lists with an empty place and the parameters of the type `unknown`.

## spec/components/014-jsarray-semantics.md

CCR-EL-764 — T-P6-764: §1, where such a list can come from.
