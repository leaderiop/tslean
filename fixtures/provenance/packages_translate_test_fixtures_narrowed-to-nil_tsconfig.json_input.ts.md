# `packages/translate/test/fixtures/narrowed-to-nil/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/narrowed-to-nil/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-133 (KPI TSL-C3) | hand-written (not upstream code): a parameter, local, constant, field, tuple member, array element and string unit narrowed to `null` or `undefined`, returned, passed to an external and to a program call, stored, tested and joined by `??` (two nils included), and functions whose type predicate is false; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-133) |
