# `packages/front/test/fixtures/unchecked-element-in-a-literal/**` (`tsconfig.json`, `tsconfig.checked.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/unchecked-element-in-a-literal/**` (`tsconfig.json`, `tsconfig.checked.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-269 (KPI TSL-C3) | hand-written (not upstream code): with `noUncheckedIndexedAccess` off, index reads inside a literal or a conditional at a place typed `T \| undefined`, lowered as with the flag on, and those where the checker reads its own type of what holds them | delivered (T-P6-269) |
