---
date: 2026-12-28
task: T-P6-462
---

CCR-EL-487 — T-P6-462 (TSL-C3; EL-COMP-016 revision 1.34; EL-COMP-008 revision 1.136): an object literal at a tagged union whose conditional spread decides the member is that conditional with one literal in each arm. It stopped the translator (`spreadMerge needs a record type`). What cannot be written so is `TSL-E214` at the literal. Test: `packages/translate/test/literal-at-a-union.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-487 — T-P6-462 adds a trigger to `TSL-E214`, no new code: an object literal at a tagged union whose conditional spreads decide the member, where a source beside them calls a function or one side has a key that its member does not declare. It stopped the translator for the whole program; the other such literals are translated.

## spec/components/016-construct-coverage.md

CCR-EL-487 — T-P6-462: the `ObjectLiteralExpression` row states what a literal is whose conditional spread decides the member of a union.
