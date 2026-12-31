# `packages/translate/test/fixtures/open-function-types/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/open-function-types/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-177 (KPI TSL-C3) | hand-written (not upstream code): a local that holds functions whose type nothing fixes (in an array or a tuple, in the result of a function, at a dropped parameter, at the two error types of a carrying `try`, in an operand no text holds), beside locals whose type a use fixes; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-177) |
