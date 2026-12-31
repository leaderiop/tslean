# `packages/translate/test/fixtures/declaration-too-large/**` (`tsconfig.json`, `fields.ts`, `variants.ts`, `nested.ts`, `names.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/declaration-too-large/**` (`tsconfig.json`, `fields.ts`, `variants.ts`, `nested.ts`, `names.ts`, `refused.ts`) | test fixture | T-P6-273 (KPI TSL-C3) | written by a script (not upstream code): a record of 256 fields, a union of 244 variants, a tuple of 300 members (made, read, held in a record, printed as JSON, a module constant), a function of 40 parameters, 240 negations and 120 nested conditionals, each run in Node by the test and `#guard`ed on the emitted Lean with its types and its oracle; and in `refused.ts` one more than Lean takes of each, refused `TSL-E500` at its declaration, beside a function that is not | delivered (T-P6-273) |
