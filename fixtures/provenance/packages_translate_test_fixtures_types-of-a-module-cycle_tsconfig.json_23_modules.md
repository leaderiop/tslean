# `packages/translate/test/fixtures/types-of-a-module-cycle/**` (`tsconfig.json`, 23 modules)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/types-of-a-module-cycle/**` (`tsconfig.json`, 23 modules) | test fixture | T-P6-413 (KPI TSL-C3) | hand-written (not upstream code): modules that import each other, one side for a recursive type alone, and two that call each other; the exported functions are run in Node by the test and `#guard`ed in Lean | delivered (T-P6-413) |
