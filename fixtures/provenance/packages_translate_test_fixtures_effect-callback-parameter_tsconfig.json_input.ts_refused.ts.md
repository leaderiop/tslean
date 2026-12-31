# `packages/translate/test/fixtures/effect-callback-parameter/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/effect-callback-parameter/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-258 (KPI TSL-C3) | hand-written (not upstream code): callbacks of `Effect.map`, `flatMap`, `catch` and `catchTag` whose parameter is declared at another type than the value the row hands over (a record of fewer fields, an option, a union, a list, a function, an Effect, a rest parameter), each run in Node and `#guard`ed on the emitted Lean. `refused.ts`: parameters with no conversion, or whose conversion would hide a field of the value | delivered (T-P6-258) |
