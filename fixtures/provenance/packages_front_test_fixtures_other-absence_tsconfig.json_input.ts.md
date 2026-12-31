# `packages/front/test/fixtures/other-absence/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/other-absence/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-425 (KPI TSL-S2) | hand-written (not upstream code): values that may be `undefined` at a type that admits only `null`, and the reverse, by a cast and by a literal that spreads a value of a type parameter, and the forms that keep their own absence |
