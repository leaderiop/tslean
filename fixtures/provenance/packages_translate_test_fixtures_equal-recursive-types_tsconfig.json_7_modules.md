# `packages/translate/test/fixtures/equal-recursive-types/**` (`tsconfig.json`, 7 modules)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/equal-recursive-types/**` (`tsconfig.json`, 7 modules) | test fixture | T-P6-458 (KPI TSL-C3) | hand-written (not upstream code): recursive types that three modules declare alike or alike but for one literal, imported in two orders; the exported functions of `m.ts`, `mo.ts` and `om.ts` are run in Node by the test and `#guard`ed in Lean | in progress (T-P6-458) |
