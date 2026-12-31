# `packages/translate/test/fixtures/nonnull-in-chain/chains/**` (`tsconfig.json`, `input.ts`, `loads.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/nonnull-in-chain/chains/**` (`tsconfig.json`, `input.ts`, `loads.ts`) | test fixture | T-P6-308 (KPI TSL-S2) | hand-written (not upstream code): chains with a `!` on a field, an element, a call, an optional call and a tuple member, in every place a chain can stand, and one with no `!`; `loads.ts` evaluates such chains while the module loads, and Node cannot load it; read by `packages/translate/test/nonnull-in-chain-values.test.ts`, which compares each call in Node and in Lean |
