# `packages/cli/test/fixtures/analyze-call-of-another-module/**` (`tsconfig.json`, `src/half.ts`, `src/again.ts`, `src/input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/cli/test/fixtures/analyze-call-of-another-module/**` (`tsconfig.json`, `src/half.ts`, `src/again.ts`, `src/input.ts`) | test fixture | T-P6-700 (KPI TSL-C6) | hand-written (not upstream code): functions that call one of another module, a constant that holds a function and a re-export, and one that calls none; no clock, network or randomness; analysed by `packages/cli/test/analyze-call-of-another-module.test.ts` | delivered (T-P6-700) |
