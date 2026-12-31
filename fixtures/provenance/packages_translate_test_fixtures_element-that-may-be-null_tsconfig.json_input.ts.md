# `packages/translate/test/fixtures/element-that-may-be-null/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/element-that-may-be-null/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-792 (KPI TSL-C3) | hand-written (not upstream code): reads of an element that may be `null` from a list, a `Map` and a string-keyed plain object, at eight element types, compared, narrowed, held by a local, behind an optional chain, in a container of containers, in a generic function and in a module constant, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-792) |
