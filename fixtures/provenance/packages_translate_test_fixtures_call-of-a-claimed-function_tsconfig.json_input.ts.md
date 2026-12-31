# `packages/translate/test/fixtures/call-of-a-claimed-function/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/call-of-a-claimed-function/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-336 (KPI TSL-C3) | hand-written (not upstream code): calls of a value that is no function (a record, a text, a number, a boolean, a list, an `unknown`, an optional one, one of a union of kinds, an element, a module constant, with a spread, without an argument, in a closure) where a type predicate or an assertion claims one, each refused `TSL-E500` at its function; and writes to a field that the variants of a union have at different types, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-336) |
