# `packages/translate/test/fixtures/nilable-chain-calls/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nilable-chain-calls/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-105 (KPI TSL-C3) | hand-written (not upstream code): library and external calls through `?.` on a `T \| null \| undefined` local, field, tuple member and call result, each run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds the chains whose own value keeps both nils | delivered (T-P6-105) |
