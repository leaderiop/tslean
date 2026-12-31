# `packages/translate/test/fixtures/library-member-by-key/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/library-member-by-key/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-235 (KPI TSL-C3) | hand-written (not upstream code): the same read of a list, a tuple, a string, a `Set`, a `Map` and a constant of the library written with a dot, with a string key, a constant key and under `?.`, and an element read at the text of its index; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-235) |
