---
date: 2026-12-29
task: T-P6-647
---

CCR-EL-644 — T-P6-647 (EL-COMP-010 §7): `analyze` runs an input only if each object in it is of a plain type: an interface or an object type with no class in it or among its bases. Before, it wrote the object as a record of the fields that the model gives, so a function was REFUTED with `{n: -Infinity}` for a class whose constructor refuses every `n` below 1. Such a counterexample is `unconfirmed` now, with the reason, and further models are asked for. Tests: `packages/cli/test/analyze-class-objects.test.ts`, `packages/smt/test/precision.test.ts`, `packages/front/test/plain-types.test.ts`.

## spec/components/010-smt-analyzer.md

CCR-EL-644 — T-P6-647: §7: an input that holds an object that is not plain.
