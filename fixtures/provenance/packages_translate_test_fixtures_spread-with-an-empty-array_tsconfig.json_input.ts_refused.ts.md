# `packages/translate/test/fixtures/spread-with-an-empty-array/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/spread-with-an-empty-array/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-263 (KPI TSL-C3) | hand-written (not upstream code): object literals that hold an empty list, with a spread and without one, in each place that gives them a record, and beside a literal that is a plain object; each function of `input.ts` run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds the literals no place types, and those whose keys at run time are not the record's | delivered (T-P6-263) |
