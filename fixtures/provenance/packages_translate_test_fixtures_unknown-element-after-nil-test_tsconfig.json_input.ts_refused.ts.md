# `packages/translate/test/fixtures/unknown-element-after-nil-test/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/unknown-element-after-nil-test/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-198 (KPI TSL-C3) | hand-written (not upstream code): an element of `unknown[]`, a tuple member of type `unknown` and a property of an `unknown` object, passed at an `unknown` place, bound to a `const` or given to `Array.isArray` after an earlier test of the same read; each run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds the uses of such a name at the narrowed type, which have no emission | delivered (T-P6-198) |
