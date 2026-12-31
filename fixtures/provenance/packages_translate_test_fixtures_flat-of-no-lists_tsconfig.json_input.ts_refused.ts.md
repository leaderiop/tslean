# `packages/translate/test/fixtures/flat-of-no-lists/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/flat-of-no-lists/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-642 (KPI TSL-C3) | hand-written (not upstream code): `flat()` of numbers, texts, literals, records, unions, options, maps, dates and functions, after `?.` and in a constant, beside lists of lists; each run in Node by the test and `#guard`ed on the emitted Lean; and element types that a list may have, which are refused | delivered (T-P6-642) |
