# `packages/translate/test/fixtures/optional-chain-in-union-test/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/optional-chain-in-union-test/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-187 (KPI TSL-C3) | hand-written (not upstream code): conditions over a value of a union of primitive members that holds an optional chain (`i \|\| !o?.a`, `i ? j : !o?.a`), tested in place, negated, in a loop and read back from a `const`, and a tested `o?.a ?? ""`; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-187) |
