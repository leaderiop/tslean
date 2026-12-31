# `packages/translate/test/fixtures/built-ins-that-cannot-throw/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/built-ins-that-cannot-throw/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-322 | hand-written (not upstream code, after rows B15 and B16 of the report): updates of owned lists, maps, sets and dates beside a `throw`, inside a `try`, in a callee and in a callback; each function run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-322) |
