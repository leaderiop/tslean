# `packages/translate/test/fixtures/variant-in-map/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/variant-in-map/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-176 (KPI TSL-C3) | hand-written (not upstream code): maps and string-keyed plain objects whose values are narrower than the declared map's, most of them built from entries of one variant of a tagged union alone or beside a nil, in each place a value lands, each run in Node by the test and `#guard`ed on the emitted Lean; for their refusals, maps whose values would gain a field or have no conversion, and mutable maps written under two names | delivered (T-P6-176) |
