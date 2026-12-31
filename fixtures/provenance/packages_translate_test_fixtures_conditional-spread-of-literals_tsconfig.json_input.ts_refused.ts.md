# `packages/translate/test/fixtures/conditional-spread-of-literals/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/conditional-spread-of-literals/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-287 (KPI TSL-C3) | hand-written (not upstream code): object literals that spread one of two literals, at a record, at a tagged union whose tag the side taken gives, and where nothing demands a type; each function of `input.ts` run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds the literals whose tag the program does not fix, and those with a call, a function or an assertion beside the conditional | delivered (T-P6-287) |
