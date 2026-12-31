# `packages/translate/test/fixtures/callback-built-list/**` (`tsconfig.json`, `shared.ts`, `input.ts`, `externals.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/callback-built-list/**` (`tsconfig.json`, `shared.ts`, `input.ts`, `externals.ts`, `refused.ts`) | test fixture | T-P6-344 (KPI TSL-C3) | hand-written (not upstream code): lists and maps that a library call builds of records written in its callback, its receiver or its arguments, at a union of records with no tag, and beside each one the same call with a key that may hold no value; each admitted function run in Node by the test and `#guard`ed on the emitted Lean, the opaque externals defined by the test | delivered (T-P6-344) |
