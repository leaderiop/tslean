# `packages/translate/test/fixtures/keys-of-a-record/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/keys-of-a-record/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-786 (KPI TSL-C3) | hand-written (not upstream code): the three calls over plain objects with array-index names, a key `__proto__`, an inherited name, an own `undefined` and no key, each run in Node by the test and compared with the emitted Lean; objects with more keys than their type that become such an object, for their refusals | delivered (T-P6-786) |
