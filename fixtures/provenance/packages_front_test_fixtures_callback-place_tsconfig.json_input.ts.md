# `packages/front/test/fixtures/callback-place/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/callback-place/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-334 (KPI TSL-C3) | hand-written (not upstream code): calls that take their type from a callback whose result the checker has no type for, swept with a panic at each read of the checker | delivered (T-P6-334) |
