# `packages/translate/test/fixtures/literal-at-a-record/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/literal-at-a-record/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-185 (KPI TSL-C3) | hand-written (not upstream code): object literals at a string-keyed plain object in each place a value lands, alone and inside a record, a list, a tuple, a conditional and a function, beside literals that stay records (below `satisfies` and `as const`, at a type parameter), each run in Node by the test and `#guard`ed on the emitted Lean; for their refusals, record values that are not literals, members with no static key, spreads, and values that may hold an unseen key | delivered (T-P6-185) |
