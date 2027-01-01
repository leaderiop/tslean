# `packages/translate/test/fixtures/unchecked-element-in-a-literal/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/unchecked-element-in-a-literal/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-269 (KPI TSL-C3) | hand-written (not upstream code): with `noUncheckedIndexedAccess` off, index reads inside a literal or a conditional at a place typed `T \| undefined`, of an element that is there or not; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-269) |
