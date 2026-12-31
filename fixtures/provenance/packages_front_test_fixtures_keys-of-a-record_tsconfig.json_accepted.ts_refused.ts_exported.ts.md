# `packages/front/test/fixtures/keys-of-a-record/**` (`tsconfig.json`, `accepted.ts`, `refused.ts`, `exported.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/keys-of-a-record/**` (`tsconfig.json`, `accepted.ts`, `refused.ts`, `exported.ts`) | test fixture | T-P6-786 (KPI TSL-C3) | hand-written (not upstream code): `Object.keys`, `Object.values` and `Object.hasOwn` of a string-keyed plain object that have a call form, and those that stay refused, each of the refused `hasOwn` with the way on which the object could get a key that is not enumerable, and those of an exported constant, with the entry of the report they rest on | delivered (T-P6-786) |
