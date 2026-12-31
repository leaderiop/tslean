# `packages/translate/test/fixtures/claimed-rest-parameter/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/claimed-rest-parameter/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-255 (KPI TSL-C3) | hand-written (not upstream code): functions that take one list and that a written type predicate, a cast or the type of a constant says take a rest list, or the reverse. `input.ts` calls them with arguments that have a place in the parameters they are declared with, and each function is compared with Node in real Lean; each exported function of `refused.ts` but `kept` calls, names, passes or stores one in the way that is only claimed, also inside a list, a tuple, a map, a record, a tagged union and an `Effect`, and is refused there | delivered (T-P6-255) |
