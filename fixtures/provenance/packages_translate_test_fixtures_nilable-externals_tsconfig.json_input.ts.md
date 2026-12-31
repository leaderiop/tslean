# `packages/translate/test/fixtures/nilable-externals/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nilable-externals/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-131 (KPI TSL-C3) | hand-written (not upstream code): external calls (`at`, `get`, `includes`, `with`, `toReversed`, `forEach`, `flatMap`) whose receiver, argument, callback or result holds `T \| null \| undefined`, and pairs of calls (`includes`, `flatMap`, `toSorted`) that differ only in their nil, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-131) |
