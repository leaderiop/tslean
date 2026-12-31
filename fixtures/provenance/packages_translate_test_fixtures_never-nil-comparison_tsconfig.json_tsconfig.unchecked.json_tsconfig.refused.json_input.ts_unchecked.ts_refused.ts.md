# `packages/translate/test/fixtures/never-nil-comparison/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `tsconfig.refused.json`, `input.ts`, `unchecked.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/never-nil-comparison/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `tsconfig.refused.json`, `input.ts`, `unchecked.ts`, `refused.ts`) | test fixture | T-P6-183 (KPI TSL-C3) | hand-written (not upstream code): functions, `Date`s and other objects compared with `undefined` and `null` on either side, taken from a parameter, a local, a field, a call that may throw and an element (with `noUncheckedIndexedAccess` on and off), and unary `-` of strings, booleans, enums, numbers and `Date`s, each run in Node by the test and `#guard`ed on the emitted Lean; for its refusals, `-` of a value the model does not convert | delivered (T-P6-183) |
