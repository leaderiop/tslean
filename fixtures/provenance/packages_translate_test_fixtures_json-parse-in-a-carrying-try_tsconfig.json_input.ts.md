# `packages/translate/test/fixtures/json-parse-in-a-carrying-try/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/json-parse-in-a-carrying-try/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-394 (KPI TSL-C3) | hand-written (not upstream code): `JSON.parse` in a `try` whose handler reads what the block assigned, cast to a number and a record or kept `unknown`, with two locals, a field write, a loop, a nested `try`, a `finally` and an early `return`, beside a `try` that carries nothing; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-394) |
