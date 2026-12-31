# `packages/front/test/fixtures/sealed-builders/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/sealed-builders/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-294 (KPI TSL-S2) | hand-written (not upstream code): writes of an array or a record that `Object.freeze`, `Object.seal` or `Object.preventExtensions` returned, in place, through a local, a conditional, a cast, a map entry and a user function; the same on a `Map`, a `Set` and a `Date`, on a copy and on storage nothing restricted; each export run in Node by the test and compared with what the extraction decides | delivered (T-P6-294) |
