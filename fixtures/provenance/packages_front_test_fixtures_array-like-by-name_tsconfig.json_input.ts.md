# `packages/front/test/fixtures/array-like-by-name/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/array-like-by-name/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-355 (KPI TSL-C3) | hand-written (not upstream code): an object with a `length` that `Array.from` reads by index, through a name, a constant, a result, a choice and a spread, accepted; the same where an index may be there that the type does not declare, where one is written later, by a getter or by a prototype, refused; only the front end reads it | delivered (T-P6-355) |
