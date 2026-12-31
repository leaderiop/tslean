# `packages/translate/test/fixtures/narrowed-to-some-variants/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/narrowed-to-some-variants/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-164 (KPI TSL-C3) | hand-written (not upstream code): locals, fields, tuple members, array elements and options of a tagged union narrowed to several of its variants, some by a false predicate, and values of the union of those variants landing at the whole union, each run in Node by the test and `#guard`ed on the emitted Lean; narrowings and landings the model does not have, for their refusals | delivered (T-P6-164) |
