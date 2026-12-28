---
date: 2026-12-28
task: T-P6-438
---

CCR-EL-469 — T-P6-438 (TSL-C3; EL-COMP-016 revision 1.33): where members of an intersection have a field of different types, the record has the narrower type, as in `Trace & { readonly allowed: true }`. Where neither type holds the other, or the narrower field may be absent where the other may not, `TSL-E108` stays. Tests: `packages/{front,translate}/test/intersection-narrows-a-field.test.ts`

## spec/components/016-construct-coverage.md

CCR-EL-469 — T-P6-438: the `IntersectionType` row states which type a field has that the members type differently, and the `ObjectLiteralExpression` row which claims a spread checks.
