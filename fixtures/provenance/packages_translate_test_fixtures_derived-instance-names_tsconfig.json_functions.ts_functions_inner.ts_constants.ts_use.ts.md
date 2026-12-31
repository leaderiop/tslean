# `packages/translate/test/fixtures/derived-instance-names/**` (`tsconfig.json`, `functions.ts`, `functions/inner.ts`, `constants.ts`, `use.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/derived-instance-names/**` (`tsconfig.json`, `functions.ts`, `functions/inner.ts`, `constants.ts`, `use.ts`) | test fixture | T-P6-245 (KPI TSL-C3) | hand-written (not upstream code): functions and constants that have the name of the instance Lean derives beside a type (a record, a union of primitive members, a type with a `$`), names of another shape, and reads from another module and from one inside the namespace, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-245) |
