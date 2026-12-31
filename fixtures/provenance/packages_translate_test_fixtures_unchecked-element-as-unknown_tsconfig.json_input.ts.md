# `packages/translate/test/fixtures/unchecked-element-as-unknown/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/unchecked-element-as-unknown/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-217 (KPI TSL-C3) | hand-written (not upstream code): with `noUncheckedIndexedAccess` off, an element of `unknown[]`, of `(string \| undefined)[]` and of `string[]`, there or not, at each position that takes `undefined`; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-217) |
