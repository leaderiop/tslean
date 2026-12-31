# `packages/front/test/fixtures/instance-id-schema/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/instance-id-schema/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-28 (carries T-P0-65; KPI TSL-C5) | hand-written (not upstream code): the T-P0-65 probe `idg<Rule>(r)` plus `idg` at a union, at an array of records and at a string literal holding `#`; every instance id must be a `DeclId` and the program must decode | delivered (T-P6-28) |
