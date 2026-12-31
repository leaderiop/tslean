# `packages/translate/test/fixtures/negated-option-in-union-test/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/negated-option-in-union-test/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-182 (KPI TSL-C3) | hand-written (not upstream code): conditions over a value of a union of primitive members that holds the truthiness of an option (`(s \|\| i) \|\| !b`, `i ? j : !b`), tested in place, negated, in a loop and read back from a `const`; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-182) |
