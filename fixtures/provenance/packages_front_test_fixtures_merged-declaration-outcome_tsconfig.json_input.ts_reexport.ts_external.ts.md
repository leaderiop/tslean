# `packages/front/test/fixtures/merged-declaration-outcome/**` (`tsconfig.json`, `input.ts`, `reexport.ts`, `external.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/merged-declaration-outcome/**` (`tsconfig.json`, `input.ts`, `reexport.ts`, `external.ts`) | test fixture | T-P6-38 (KPI TSL-S2) | hand-written (not upstream code): declarations TypeScript merges (`var v` twice, interface and enum merging, a function and a class each merged with a namespace or an interface, a namespace twice), two re-exports, two module-level statements on one line, a constant named `reexport` beside its re-exports, and a merged function that alone calls an external. Each id has one outcome row | delivered (T-P6-38) |
