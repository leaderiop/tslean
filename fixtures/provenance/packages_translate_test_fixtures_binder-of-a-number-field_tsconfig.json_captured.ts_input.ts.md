# `packages/translate/test/fixtures/binder-of-a-number-field/**` (`tsconfig.json`, `captured.ts`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/binder-of-a-number-field/**` (`tsconfig.json`, `captured.ts`, `input.ts`) | test fixture | T-P6-247 (KPI TSL-C3) | hand-written (not upstream code): records with a field named by a number, or by a text no Lean identifier can hold, read after a test that narrowed it (a nil, an optional field, a chain, `typeof`, a union member, a variant, a predicate, a key of a union of numbers), and locals spelled like the name the emission makes; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-247) |
