# `packages/translate/test/fixtures/nilable-operand-of-or/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nilable-operand-of-or/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-184 (KPI TSL-C3) | hand-written (not upstream code): `\|\|`, `&&` and `??` beside a `T \| null \| undefined` operand on either side, returned, bound and tested, also with a left operand whose type is a falsy literal (`q \|\| 5` with `q: 0 \| null \| undefined`); each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-184) |
