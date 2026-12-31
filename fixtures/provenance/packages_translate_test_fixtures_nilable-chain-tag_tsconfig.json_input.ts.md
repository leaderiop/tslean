# `packages/translate/test/fixtures/nilable-chain-tag/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nilable-chain-tag/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-128 (KPI TSL-C3) | hand-written (not upstream code): the tag of a string-tagged and a boolean-tagged union read through `?.` on `U \| null \| undefined`, as a value and in a test, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-128) |
