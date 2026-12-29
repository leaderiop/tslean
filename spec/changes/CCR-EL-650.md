---
date: 2026-12-30
task: T-P6-648
---

CCR-EL-650 — T-P6-648 (EL-COMP-010 §7): `analyze` confirms a counterexample with an object of a class again where a caller can have the object. It looks for a call of the constructor or of a static method that gives the fields of the model, runs the function in Node on what that call makes, and prints the call (`made`). For a class with public properties only an object literal may stand, and the report says so. Where the constructor sets a field that the model left open, the nearest object that a call makes runs in place of the model's, is judged with its own fields, and counts only if it confirms. Since T-P6-647 every such row was `unconfirmed`. Tests: `packages/cli/test/analyze-class-objects.test.ts`, `packages/drt/test/tsrunner.test.ts`, `packages/smt/test/precision.test.ts`, `packages/front/test/plain-types.test.ts`, `packages/front/test/export-names.test.ts`.

## spec/components/010-smt-analyzer.md

CCR-EL-650 — T-P6-648: §7: how a caller gets an object that is not plain, and the field `made` of a row.
