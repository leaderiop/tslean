---
date: 2026-12-29
task: T-P6-287
---

CCR-EL-632 — T-P6-287 (TSL-C3; EL-COMP-016): an object literal that spreads one of two literals (`{ a: 1, ...(x ? { b: x } : { b: false }) }`) is the record its position demands. The checker makes a union of the two sides, tagged by `b` as `x` is `true` in the first, and the literal was lowered at that union, which the translator does not convert to the record. At a tagged union it is the member of the position's own type, not of the one the checker makes of the sides. Tests: `packages/front/test/conditional-spread-of-literals.test.ts`, `packages/translate/test/conditional-spread-of-literals.test.ts`

## spec/components/016-construct-coverage.md

CCR-EL-632 — T-P6-287: `ObjectLiteralExpression`: the record or the union is the one the position demands where the checker makes a union of the sides.
