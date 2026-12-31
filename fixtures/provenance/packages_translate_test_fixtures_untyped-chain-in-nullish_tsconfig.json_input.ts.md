# `packages/translate/test/fixtures/untyped-chain-in-nullish/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/untyped-chain-in-nullish/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-192 (KPI TSL-C3) | hand-written (not upstream code): optional chains under `??` with an optional right operand (`o?.a ?? p?.a ?? ""`), and a left operand of `\|\|` / `&&` that lands in a union of primitive members (`(n ?? 0) \|\| i`); each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-192) |
