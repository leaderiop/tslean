# `packages/translate/test/fixtures/nil-record-local/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nil-record-local/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-788 (KPI TSL-C3) | hand-written (not upstream code): string-keyed plain objects of only `undefined` or `null`, in a local, inside a conditional, an array, a `Map` and another such object, and read where they are written, an object of a function that gives `undefined`, and four objects whose type is named, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-788) |
