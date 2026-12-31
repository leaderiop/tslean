# `packages/translate/test/fixtures/variant-in-tuple/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/variant-in-tuple/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-166 (KPI TSL-C3) | hand-written (not upstream code): tuples whose members are narrower than the declared tuple's, most of them literals with one variant of a tagged union alone or beside a nil, in each place a value lands, each run in Node by the test and `#guard`ed on the emitted Lean; tuples with a member that has no conversion, for their refusals | delivered (T-P6-166) |
