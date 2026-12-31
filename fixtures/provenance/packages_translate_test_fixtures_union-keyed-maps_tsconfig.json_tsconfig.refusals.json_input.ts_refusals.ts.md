# `packages/translate/test/fixtures/union-keyed-maps/**` (`tsconfig.json`, `tsconfig.refusals.json`, `input.ts`, `refusals.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/union-keyed-maps/**` (`tsconfig.json`, `tsconfig.refusals.json`, `input.ts`, `refusals.ts`) | test fixture | T-P6-186 (KPI TSL-C3) | hand-written (not upstream code): lookups, updates, iteration and constructors of maps keyed by a union of string literals or by a string enum, direct, aliased, inline and in a record field, each run in Node by the test and `#guard`ed on the emitted Lean; and what stays refused beside them | delivered (T-P6-186) |
