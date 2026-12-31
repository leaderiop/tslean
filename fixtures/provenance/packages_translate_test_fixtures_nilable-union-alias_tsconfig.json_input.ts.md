# `packages/translate/test/fixtures/nilable-union-alias/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nilable-union-alias/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-139 (KPI TSL-C3) | hand-written (not upstream code): aliases of a tagged union with `undefined`, `null` or both, tested for each nil, read through `?.`, narrowed, returned, held in a field and recursive, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-139) |
