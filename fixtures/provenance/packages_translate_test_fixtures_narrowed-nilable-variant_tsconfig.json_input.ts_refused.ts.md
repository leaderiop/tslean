# `packages/translate/test/fixtures/narrowed-nilable-variant/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/narrowed-nilable-variant/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-140 (KPI TSL-C3) | hand-written (not upstream code): an option of a tagged union (each nil form; a local, a field, a tuple member, an element) read whole or for its tag once narrowed to one variant, each run in Node by the test and `#guard`ed on the emitted Lean, and the intersection narrowing that is refused | delivered (T-P6-140) |
