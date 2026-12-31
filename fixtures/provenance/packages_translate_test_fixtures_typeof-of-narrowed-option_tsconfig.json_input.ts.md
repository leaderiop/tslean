# `packages/translate/test/fixtures/typeof-of-narrowed-option/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/typeof-of-narrowed-option/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-179 (KPI TSL-C3) | hand-written (not upstream code): `typeof`, `Array.isArray` and `instanceof Date` of a local, a field, a tuple member and an array element that may be absent, of a union of primitive members a written type predicate narrowed to one kind or to the nil, true or false of the value; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-179) |
