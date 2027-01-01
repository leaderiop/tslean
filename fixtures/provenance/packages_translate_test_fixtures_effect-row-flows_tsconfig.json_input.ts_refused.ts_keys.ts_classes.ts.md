# `packages/translate/test/fixtures/effect-row-flows/**` (`tsconfig.json`, `input.ts`, `refused.ts`, `keys.ts`, `classes.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/effect-row-flows/**` (`tsconfig.json`, `input.ts`, `refused.ts`, `keys.ts`, `classes.ts`) | test fixture | T-P6-342 (KPI TSL-C3) | hand-written (not upstream code): values that `Effect.succeed`, `fail`, `sync`, `map`, `flatMap`, `catch` and `catchTag` are given or hand over where the type at the other end is wider (an optional field, a variant of a union, a list, an option), each run in Node and `#guard`ed on the emitted Lean. `refused.ts`: the same where the value may hold a further key, and does in Node. `keys.ts`: the keys of an Effect itself, which are not known. `classes.ts`: an object of a class through the same rows, held at an interface | delivered (T-P6-342) |
