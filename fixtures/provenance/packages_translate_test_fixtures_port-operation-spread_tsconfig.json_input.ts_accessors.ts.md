# `packages/translate/test/fixtures/port-operation-spread/**` (`tsconfig.json`, `input.ts`, `accessors.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/port-operation-spread/**` (`tsconfig.json`, `input.ts`, `accessors.ts`) | test fixture | T-P6-249 (KPI TSL-C3) | hand-written (not upstream code): functions that call the operations of one port with a spread argument (alone, after a fixed argument, between two, twice, of a list whose elements are converted, of a Set and of a string), and calls of a static accessor with a rest parameter (`accessors.ts`), each run in Node over a port that records what it is given and `#guard`ed on the emitted Lean | delivered (T-P6-249) |
