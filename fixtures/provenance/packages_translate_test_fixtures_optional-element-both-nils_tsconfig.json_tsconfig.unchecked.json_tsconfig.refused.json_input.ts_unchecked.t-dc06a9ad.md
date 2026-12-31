# `packages/translate/test/fixtures/optional-element-both-nils/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `tsconfig.refused.json`, `input.ts`, `unchecked.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/optional-element-both-nils/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `tsconfig.refused.json`, `input.ts`, `unchecked.ts`, `refused.ts`) | test fixture | T-P6-207 (KPI TSL-C3) | hand-written (not upstream code): elements of arrays and strings and properties of string-keyed plain objects read through `?.` from values that may be `null` and `undefined`, returned, compared, under `??`, bound, narrowed, followed by another link and read by a constant (with `noUncheckedIndexedAccess` on and off), each run in Node by the test and `#guard`ed on the emitted Lean; for its refusals, reads whose own value holds `null` and a member of a tuple | delivered (T-P6-207) |
