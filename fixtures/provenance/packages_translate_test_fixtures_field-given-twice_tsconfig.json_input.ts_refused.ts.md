# `packages/translate/test/fixtures/field-given-twice/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/field-given-twice/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-283 (KPI TSL-C3) | hand-written (not upstream code): object literals whose spread literals give a field again, with a value that may fail, that does not fit the field or that nobody can tell was evaluated, before and after a value spread, in a conditional spread and at a plain object; each function of `input.ts` run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds a value that is replaced, may fail and does not fit, and the key order of a merge | delivered (T-P6-283) |
