# `packages/translate/test/fixtures/omitted-undefined-argument/**` (`tsconfig.json`, `input.ts`, `void-read.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/omitted-undefined-argument/**` (`tsconfig.json`, `input.ts`, `void-read.ts`) | test fixture | T-P6-165, T-P6-199, T-P6-262 (KPI TSL-C3) | hand-written (not upstream code): calls that omit a trailing parameter whose type holds only `undefined` (an optional one: written, an alias, a type argument; or a required `void`), of a module function, a local, a function parameter and an optional one, alone and beside another optional parameter; each run in Node by the test and `#guard`ed on the emitted Lean; and two calls whose `null` or number argument the test cuts from the TSIR, which are refused. `void-read.ts`: the functions that read their `void` parameter, each refused with its callers | delivered (T-P6-165, T-P6-199) |
