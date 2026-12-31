# `packages/translate/test/fixtures/untagged-presence-test/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/untagged-presence-test/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-178 (KPI TSL-C3) | hand-written (not upstream code), after tempo's `getOffsetFormat` and the tests of its `styleParts`: the `in` operator on records with no tag, the reads it and an assignment narrow, and the value passed on, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-178) |
