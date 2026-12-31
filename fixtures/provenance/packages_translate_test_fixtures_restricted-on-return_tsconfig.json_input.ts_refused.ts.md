# `packages/translate/test/fixtures/restricted-on-return/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/restricted-on-return/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-299 (KPI TSL-C3) | hand-written (not upstream code): local builders that `Object.freeze`, `Object.seal` or `Object.preventExtensions` restricts as they are returned, and the places where the call is more than the last use; each admitted function run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-299) |
