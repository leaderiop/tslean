# `packages/translate/test/fixtures/optional-list-of-unknown/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `input.ts`, `unchecked.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/optional-list-of-unknown/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `input.ts`, `unchecked.ts`) | test fixture | T-P6-210 (KPI TSL-C3) | hand-written (not upstream code): elements and lengths of lists of `unknown` values, and fields of records that hold one, read through `?.` from values that may be `undefined`, `null` or both, returned, tested, narrowed, bound, nested and computed by a constant (with `noUncheckedIndexedAccess` on and off), each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-210) |
