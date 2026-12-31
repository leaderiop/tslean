# `packages/translate/test/fixtures/undefined-initialised-local/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/undefined-initialised-local/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-156 (KPI TSL-C3) | hand-written (not upstream code): a local declared at `T \| undefined`, `T \| null` or both and initialised with a literal nil, an element, a popped element, a call, a parameter or another local whose type is only the nil, returned, tested, assigned later or carried by a loop; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-156) |
