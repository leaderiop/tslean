# `packages/translate/test/fixtures/recursive-type-of-another-module/**` (`tsconfig.json`, 13 modules)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/recursive-type-of-another-module/**` (`tsconfig.json`, 13 modules) | test fixture | T-P6-413 (KPI TSL-C3) | hand-written (not upstream code): recursive types of one module used in others by each way of importing them, two types of one name, types that their module refuses, two modules whose types name each other; the exported functions of `input.ts`, `trees.ts` and `formulas.ts` are run in Node by the test and `#guard`ed in Lean | delivered (T-P6-413) |
