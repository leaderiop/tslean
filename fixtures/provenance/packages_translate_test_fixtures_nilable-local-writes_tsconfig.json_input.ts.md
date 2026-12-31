# `packages/translate/test/fixtures/nilable-local-writes/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nilable-local-writes/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-127 (KPI TSL-C3) | hand-written (not upstream code): mutating calls through `?.` on owned locals declared `T \| undefined`, `T \| null` or `T \| null \| undefined`, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-127) |
