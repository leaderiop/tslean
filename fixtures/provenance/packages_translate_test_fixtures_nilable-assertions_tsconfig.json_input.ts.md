# `packages/translate/test/fixtures/nilable-assertions/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nilable-assertions/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-132 (KPI TSL-C3) | hand-written (not upstream code): `x!` and `x as T` on a `T \| null \| undefined` parameter, field, tuple member, program call and external call, to the payload, a union arm, a primitive member and a rebuilt record, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-132) |
