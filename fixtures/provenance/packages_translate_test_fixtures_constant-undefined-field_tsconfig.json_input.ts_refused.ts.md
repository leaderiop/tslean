# `packages/translate/test/fixtures/constant-undefined-field/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/constant-undefined-field/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-220 (KPI TSL-C3) | hand-written (not upstream code): module constants whose initialiser reads a record field that is there and holds `undefined` (typed `unknown`, `T \| undefined`, `T \| null \| undefined`, `undefined`, optional, nested, of a union variant), or casts a nil to `unknown`, each run in Node by the test and `#guard`ed on the emitted Lean; for its refusals, reads narrowed by a predicate that is false of `undefined` | delivered (T-P6-220) |
