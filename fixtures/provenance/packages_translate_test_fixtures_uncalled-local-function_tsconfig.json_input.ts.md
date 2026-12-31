# `packages/translate/test/fixtures/uncalled-local-function/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/uncalled-local-function/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-169 (KPI TSL-C3) | hand-written (not upstream code): a local function that nothing calls, or that only throws and whose calls do not name its result type, beside local functions whose type a use fixes; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-169) |
