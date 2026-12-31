# `packages/translate/test/fixtures/element-of-narrowed-unknown/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/element-of-narrowed-unknown/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-215 (KPI TSL-C3) | hand-written (not upstream code): an element of an `unknown` parameter, local, field, element and tuple member that `Array.isArray` narrowed, tested, returned, bound to a name, read again as a list, and kept by `filter`; the values of an object read in place; each run in Node by the test, with `noUncheckedIndexedAccess` on and off, and `#guard`ed on the emitted Lean; the elements at a place of another type, which have no emission | delivered (T-P6-215) |
