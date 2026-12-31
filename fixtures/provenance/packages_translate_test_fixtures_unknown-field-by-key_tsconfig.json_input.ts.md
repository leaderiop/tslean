# `packages/translate/test/fixtures/unknown-field-by-key/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/unknown-field-by-key/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-214 (KPI TSL-C3) | hand-written (not upstream code): fields declared `unknown`, and fields declared at records with no tag, read by a literal or constant key with no nil and through `?.`, after `!== undefined`, `!== null`, `typeof`, `Array.isArray` and `in`, and computed by a constant, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-214) |
