# `packages/translate/test/fixtures/unknown-element-nil-test/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/unknown-element-nil-test/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-175 (KPI TSL-C3) | hand-written (not upstream code): a nil test and a `typeof` of an element of `unknown[]`, of a tuple member of type `unknown` and of a property of an `unknown` object, after an earlier test of the same read; each run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds a comparison and an `instanceof` of such a read, which have no emission | delivered (T-P6-175) |
