# `packages/translate/test/fixtures/instance-nils/**` (`tsconfig.json`, `input.ts`, `only-nils.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/instance-nils/**` (`tsconfig.json`, `input.ts`, `only-nils.ts`, `refused.ts`) | test fixture | T-P6-774, T-P6-773 (KPI TSL-C3) | hand-written (not upstream code): generic functions at a type argument that leaves only `undefined` or `null` of what the constraint allows, or one of two nils, and the same reads without a type parameter. `refused.ts` is refused by name; `only-nils.ts`, and `input.ts` with its neighbours, are compiled by Lean and compared with Node's value | delivered (T-P6-774) |
