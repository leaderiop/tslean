# `packages/translate/test/fixtures/nil-container-local/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nil-container-local/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-163 (KPI TSL-C3) | hand-written (not upstream code): a local declared at a type that holds `T \| undefined`, `T \| null` or both inside an array, a tuple or a function result, or initialised with a conditional, and whose value holds only the nils, beside locals whose type one present value fixes; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-163) |
