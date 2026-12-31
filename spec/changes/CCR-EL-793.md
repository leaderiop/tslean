---
date: 2026-12-31
task: T-P6-790
---

CCR-EL-793 — T-P6-790: an object literal that spreads `a && b` was refused, or, where it began the literal, gave Lean that does not compile. It is the spread of a conditional now.

## spec/components/005-tsir-v0.md

CCR-EL-793 — T-P6-790: the spread of `a && b` is that of `a ? b : {}`, since a falsy value has no own properties; where no value of `a` in the model is falsy, it is the spread of `b`.

## spec/components/016-construct-coverage.md

CCR-EL-793 — T-P6-790: the row `ObjectLiteralExpression` says when `...(a && b)` is modelled and when it is TSL-E500.
