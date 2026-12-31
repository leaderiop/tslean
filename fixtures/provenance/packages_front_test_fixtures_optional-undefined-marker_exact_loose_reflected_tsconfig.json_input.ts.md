# `packages/front/test/fixtures/optional-undefined-marker/{exact,loose,reflected}/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/optional-undefined-marker/{exact,loose,reflected}/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-277 (KPI TSL-C3) | hand-written (not upstream code): optional fields whose declared type excludes `undefined` (`e…`) or admits it (`u…`), written in place, through an alias, a generic instance, a mapped type, an intersection, a union's variants and records with no tag; `loose` has `exactOptionalPropertyTypes` off; `reflected` reads by `JSON.stringify` and `Object.keys` a value made at one record and held at another | delivered (T-P6-277) |
