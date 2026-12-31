# `packages/translate/test/fixtures/many-conditional-spreads/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/many-conditional-spreads/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-274 (KPI TSL-C3) | hand-written (not upstream code): object literals with 3 to 40 conditional spreads over required and optional fields, with values that may throw and without, nested, with both branches, overwritten later and of a tagged variant, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-274) |
