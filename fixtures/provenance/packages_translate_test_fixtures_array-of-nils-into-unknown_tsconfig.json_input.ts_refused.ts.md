# `packages/translate/test/fixtures/array-of-nils-into-unknown/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/array-of-nils-into-unknown/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-112 (KPI TSL-C3) | hand-written (not upstream code): array literals of only `undefined` and `null`, and the empty one, at an `unknown` slot (argument, local, result, field, spread, `?:`), each run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds the lists that stay refused | delivered (T-P6-112) |
