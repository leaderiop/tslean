# `packages/translate/test/fixtures/object-in-a-constraint/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/object-in-a-constraint/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-406 (KPI TSL-C3) | hand-written (not upstream code): literals with a list, a `Map`, a `Set` or a `Date` in a field, given to `Object.freeze` and to generic functions whose constraint says `object`, and what stays refused beside them; each admitted function run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-406) |
