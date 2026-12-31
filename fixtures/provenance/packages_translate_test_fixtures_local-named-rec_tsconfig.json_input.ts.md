# `packages/translate/test/fixtures/local-named-rec/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/local-named-rec/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-276 (KPI TSL-C3) | hand-written (not upstream code): the words that Lean reads as syntax only at some places (`rec`, `assert`, `requires`, `ensures`) as fields, locals, reassigned locals, loop and `catch` variables, parameters, functions and a constant; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-276) |
