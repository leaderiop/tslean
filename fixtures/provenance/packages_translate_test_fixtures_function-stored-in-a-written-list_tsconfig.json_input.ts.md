# `packages/translate/test/fixtures/function-stored-in-a-written-list/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/function-stored-in-a-written-list/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-270 (KPI TSL-C3) | hand-written (not upstream code): local functions stored in a list, a map or another local that is written later (`push`, `unshift`, `splice`, `set`, a spread, an assignment; under an `if`, in a loop, in a closure, in a carrying `try`; two locals stored into each other), beside stores into a place that has a type; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-270) |
