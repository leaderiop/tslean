# `packages/translate/test/fixtures/field-of-both-sides/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/field-of-both-sides/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-347 (KPI TSL-C3) | hand-written (not upstream code): object literals that set after a first spread a field its value does not declare; the value has that field as an excess key; each function of `input.ts` run in Node by the test at four arguments and `#guard`ed on the emitted Lean. `refused.ts`: some way leaves the field to the first value (`TSL-E305`) | delivered (T-P6-347) |
