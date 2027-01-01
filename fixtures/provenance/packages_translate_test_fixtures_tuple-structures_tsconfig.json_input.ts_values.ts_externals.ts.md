# `packages/translate/test/fixtures/tuple-structures/**` (`tsconfig.json`, `input.ts`, `values.ts`, `externals.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/tuple-structures/**` (`tsconfig.json`, `input.ts`, `values.ts`, `externals.ts`) | test fixture | T-P6-450 (KPI TSL-C3) | hand-written (not upstream code): tuples of a few levels that a low bound of the test makes structures in Lean. `input.ts`: each way in which one is made, taken apart, converted, narrowed and held, as functions of a number, each `#guard`ed on the emitted Lean against the value of Node. `values.ts`: functions that take and give them, asked through the oracle and compared with Node. `externals.ts`: external calls over them, type-checked by Lean | T-P6-450 |
