# `packages/translate/test/fixtures/named-unknown-list/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/named-unknown-list/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-202 (KPI TSL-C3) | hand-written (not upstream code): a `const` bound to an `unknown` element after a nil test, read as a list after `Array.isArray`; each run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds the names that are no such `const` or no list of `unknown` values, which stay refused | delivered (T-P6-202) |
