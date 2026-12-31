# `packages/front/test/fixtures/set-of-nils/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/set-of-nils/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-168 (KPI TSL-C3) | hand-written (not upstream code): functions over a set of `undefined`, of `null`, of an option of a primitive or of `bigint`, directly and through an alias, a record field and a generic function, each run in Node by the test and refused `TSL-E113`; sets of strings, numbers, booleans, string literals and an enum, which are extracted; sets of an option of an object, refused `TSL-E304` only where they are used | delivered (T-P6-168) |
