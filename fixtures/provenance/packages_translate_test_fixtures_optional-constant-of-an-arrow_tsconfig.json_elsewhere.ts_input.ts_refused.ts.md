# `packages/translate/test/fixtures/optional-constant-of-an-arrow/**` (`tsconfig.json`, `elsewhere.ts`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/optional-constant-of-an-arrow/**` (`tsconfig.json`, `elsewhere.ts`, `input.ts`, `refused.ts`) | test fixture | T-P6-353 (KPI TSL-C3) | hand-written (not upstream code): module constants whose initialiser is an arrow or a function expression. `input.ts`: declared at an optional, a nullable and a plain function type, in parentheses and under a cast, one of another module, and results wider than the inferred ones; each export is run in Node by the test and `#guard`ed on the emitted Lean. `refused.ts`: a returned value whose type does not show an optional field of the declared result (TSL-E305) | delivered (T-P6-353) |
