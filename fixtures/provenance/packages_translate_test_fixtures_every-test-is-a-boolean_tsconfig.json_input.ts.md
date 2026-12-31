# `packages/translate/test/fixtures/every-test-is-a-boolean/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/every-test-is-a-boolean/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-399 (KPI TSL-C3) | hand-written (not upstream code): each place where TypeScript tests a value (`if`, `? :`, `!`, loops, a callback, conditional spreads, an `if` whose type only its branches say) against each kind of value (numbers with 0, -0 and NaN, texts, optional, null, unions, objects, lists, literal types), and constants with such tests; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-399) |
