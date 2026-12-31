# `packages/translate/test/fixtures/void-element-reads/**` (`tsconfig.json`, `input.ts`, `externals.ts`, `void.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/void-element-reads/**` (`tsconfig.json`, `input.ts`, `externals.ts`, `void.ts`, `refused.ts`) | test fixture | T-P6-155, T-P6-262 (KPI TSL-C3) | hand-written (not upstream code): the elements read out of an `undefined[]` (an index, `pop`, `shift`, `find`, a destructuring, a generic function bound to `undefined`) and the value of `cb?.()`, compared with `undefined`, each run in Node by the test and `#guard`ed on the emitted Lean; the reads the model takes by name (`at`, `Map#get`); and the unions of `void` that stay refused. `void.ts`: the same reads of a `void[]`, each refused, as a `void` may be any value | delivered (T-P6-155) |
